import { db, hydrateProduct } from './db.ts';
import type { BuildType, FitPreference, SizeChartRow, SizeRecommendation } from '../src/types/store.ts';

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export const SIZE_DISCLAIMER =
  'Size recommendations are estimates based on your body measurements and the active garment grading chart; actual fit may vary by fabric drape and cut.';

export interface SizeRecommendationInput {
  productId?: string;
  category?: string;
  heightCm?: number;
  weightKg?: number;
  chestCm?: number;
  waistCm?: number;
  hipCm?: number;
  build: BuildType;
  fitPreference: FitPreference;
}

export function recommendSize(input: SizeRecommendationInput): SizeRecommendation {
  const warnings: string[] = [];

  if (
    input.heightCm === undefined ||
    input.weightKg === undefined ||
    !Number.isFinite(input.heightCm) ||
    !Number.isFinite(input.weightKg)
  ) {
    return {
      recommendedSize: 'M',
      confidence: 0,
      fitSummary: 'Additional body measurements are needed before estimating your size.',
      source: 'grading',
      needsMoreInfo: true,
      missingFieldsMessage: 'Please enter both height (cm) and weight (kg) to compute an accurate recommendation.',
      alternativeSize: null,
      inStock: false,
      alternativeInStock: false,
      warnings: ['Missing height or weight measurements.'],
      disclaimer: SIZE_DISCLAIMER,
      chartRow: null,
    };
  }

  let height = input.heightCm;
  let weight = input.weightKg;

  if (height < 120 || height > 235) {
    warnings.push(
      `Entered height (${height} cm) sits outside standard chart bounds (120–235 cm); estimate is clamped to nearest atelier proportion.`,
    );
    height = Math.max(120, Math.min(235, height));
  }

  if (weight < 30 || weight > 220) {
    warnings.push(
      `Entered weight (${weight} kg) sits outside standard chart bounds (30–220 kg); estimate is clamped to nearest atelier proportion.`,
    );
    weight = Math.max(30, Math.min(220, weight));
  }

  const bmi = weight / Math.pow(height / 100, 2);
  if (bmi < 15 || bmi > 39) {
    warnings.push(
      'Height-to-weight ratio falls outside typical grading bands; adding chest or waist measurements will improve precision.',
    );
  }

  let product = null;
  let targetCategory = input.category || 'Outerwear';

  if (input.productId) {
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(input.productId);
    if (row) {
      product = hydrateProduct(row);
      targetCategory = product.category;
    }
  }

  const chartRowsRaw = db
    .prepare('SELECT * FROM size_charts WHERE category = ? AND COALESCE(is_active, 1) = 1')
    .all(targetCategory);

  const chartRows: SizeChartRow[] = chartRowsRaw
    .map((r) => ({
      id: String(r.id),
      category: String(r.category),
      size: String(r.size),
      minHeightCm: Number(r.min_height_cm),
      maxHeightCm: Number(r.max_height_cm),
      minWeightKg: Number(r.min_weight_kg),
      maxWeightKg: Number(r.max_weight_kg),
      chestCm: Number(r.chest_cm),
      waistCm: Number(r.waist_cm),
      hipCm: Number(r.hip_cm ?? 94),
      lengthCm: Number(r.length_cm ?? 72),
      fitNotes: String(r.fit_notes),
      isActive: r.is_active === undefined ? true : Number(r.is_active) === 1,
    }))
    .sort((a, b) => SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size));

  if (chartRows.length === 0) {
    return {
      recommendedSize: 'M',
      confidence: 70,
      fitSummary: 'Standard atelier fit selected because no active category chart rows were found.',
      source: 'grading',
      alternativeSize: 'L',
      inStock: true,
      alternativeInStock: true,
      warnings,
      disclaimer: SIZE_DISCLAIMER,
      chartRow: null,
    };
  }

  let bestIndex = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;

  const hasChest = Number.isFinite(input.chestCm) && (input.chestCm || 0) > 50;
  const hasWaist = Number.isFinite(input.waistCm) && (input.waistCm || 0) > 40;
  const hasHip = Number.isFinite(input.hipCm) && (input.hipCm || 0) > 50;

  chartRows.forEach((row, idx) => {
    const midH = (row.minHeightCm + row.maxHeightCm) / 2;
    const midW = (row.minWeightKg + row.maxWeightKg) / 2;
    const hDiff = Math.abs(height - midH) / 7;
    const wDiff = Math.abs(weight - midW) / 6;

    let penalty = wDiff * 1.4 + hDiff * 0.85;
    if (hasChest) {
      penalty += (Math.abs((input.chestCm as number) - row.chestCm) / 4) * 1.3;
    }
    if (hasWaist) {
      penalty += (Math.abs((input.waistCm as number) - row.waistCm) / 4) * 1.3;
    }
    if (hasHip) {
      penalty += (Math.abs((input.hipCm as number) - row.hipCm) / 4) * 0.9;
    }

    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestIndex = idx;
    }
  });

  let shift = 0;
  if (input.build === 'broad' || input.build === 'athletic') shift += 0.4;
  if (input.build === 'lean') shift -= 0.25;

  if (input.fitPreference === 'loose') shift += 0.6;
  if (input.fitPreference === 'fitted') shift -= 0.6;

  if (product) {
    if (product.fitType === 'oversized' && input.fitPreference === 'fitted') shift -= 0.5;
    if (product.fitType === 'slim' && input.fitPreference === 'loose') shift += 0.5;
  }

  const adjustedIdx = Math.max(0, Math.min(chartRows.length - 1, Math.round(bestIndex + shift)));
  const finalRow = chartRows[adjustedIdx];

  if (product && product.variants.length === 1) {
    const onlyVar = product.variants[0];
    return {
      recommendedSize: onlyVar.size,
      confidence: 95,
      fitSummary: `This piece is crafted in a proportioned ${onlyVar.size} atelier silhouette tailored to fit across frames.`,
      source: 'grading',
      alternativeSize: null,
      inStock: onlyVar.stock > 0,
      alternativeInStock: false,
      warnings,
      disclaimer: SIZE_DISCLAIMER,
      chartRow: chartRows.find((r) => r.size === onlyVar.size) || finalRow,
    };
  }

  const altIdx =
    shift >= 0
      ? Math.min(chartRows.length - 1, adjustedIdx + 1)
      : Math.max(0, adjustedIdx - 1);
  const altRow =
    altIdx !== adjustedIdx
      ? chartRows[altIdx]
      : chartRows[adjustedIdx === 0 ? 1 : adjustedIdx - 1] || null;

  let inStock = true;
  let alternativeInStock = true;

  if (product) {
    const primaryVar = product.variants.find((v) => v.size === finalRow.size);
    inStock = primaryVar ? primaryVar.stock > 0 : false;
    if (altRow) {
      const altVar = product.variants.find((v) => v.size === altRow.size);
      alternativeInStock = altVar ? altVar.stock > 0 : false;
    }
    if (!inStock) {
      const nearestInStock = product.variants.find((v) => v.stock > 0);
      if (nearestInStock) {
        warnings.push(
          `Size ${finalRow.size} is currently sold out for this item. Size ${nearestInStock.size} is the closest in-stock option.`,
        );
      } else {
        warnings.push('All sizes for this item are currently out of stock.');
      }
    }
  }

  const confidence = Math.max(72, Math.min(97, Math.round(95 - bestPenalty * 5)));
  const garmentCutNote = product ? ` for this ${product.fitType}-cut piece` : '';
  const extraDims = [
    hasChest ? `chest ${input.chestCm} cm` : null,
    hasWaist ? `waist ${input.waistCm} cm` : null,
    hasHip ? `hip ${input.hipCm} cm` : null,
  ]
    .filter(Boolean)
    .join(', ');
  const fitSummary = `Based on your ${Math.round(height)} cm / ${Math.round(weight)} kg frame${
    extraDims ? ` (${extraDims})` : ''
  }, ${input.build} build, and ${input.fitPreference} preference, Size ${finalRow.size} aligns closest with the ${targetCategory} grading chart${garmentCutNote}.`;

  return {
    recommendedSize: finalRow.size,
    confidence,
    fitSummary,
    source: 'grading',
    alternativeSize: altRow ? altRow.size : null,
    inStock,
    alternativeInStock,
    warnings,
    disclaimer: SIZE_DISCLAIMER,
    chartRow: finalRow,
  };
}
