import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db, hydrateProduct } from './db.ts';
import { recommendSize, SIZE_DISCLAIMER, type SizeRecommendationInput } from './sizeRecommender.ts';
import type {
  ChatStylistResponse,
  OutfitSuggestionItem,
  OutfitSuggestionResult,
  Product,
  SizeRecommendation,
} from '../src/types/store.ts';

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return null;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
let primaryCooldownUntil = 0;

async function callGeminiWithFallback<T>(
  runner: (model: string, useThinking: boolean) => Promise<T>,
  timeoutMs = 15000,
): Promise<T> {
  const withTimeout = (model: string, useThinking: boolean, ms: number) =>
    Promise.race([
      runner(model, useThinking),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Gemini request timed out after ${ms}ms (${model})`)), ms),
      ),
    ]);

  const runFallbackWithRetry = async () => {
    try {
      return await withTimeout(FALLBACK_GEMINI_MODEL, false, timeoutMs);
    } catch (fbErr) {
      const fbMsg = fbErr instanceof Error ? fbErr.message : String(fbErr);
      if (fbMsg.includes('503') || fbMsg.includes('429') || fbMsg.includes('UNAVAILABLE')) {
        await new Promise((res) => setTimeout(res, 650));
        return await withTimeout(FALLBACK_GEMINI_MODEL, false, timeoutMs);
      }
      throw fbErr;
    }
  };

  if (Date.now() < primaryCooldownUntil) {
    return await runFallbackWithRetry();
  }

  try {
    return await withTimeout(PRIMARY_GEMINI_MODEL, true, Math.min(timeoutMs, 8000));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    primaryCooldownUntil = Date.now() + 60_000;
    console.warn(`Primary Gemini model (${PRIMARY_GEMINI_MODEL}) failed, switching to ${FALLBACK_GEMINI_MODEL} for 60s:`, msg);
    return await runFallbackWithRetry();
  }
}

const COMPLEMENTARY_CATEGORIES: Record<string, string[]> = {
  Outerwear: ['Knitwear & Tops', 'Trousers & Denim', 'Footwear & Bags', 'Dresses & Suits'],
  'Knitwear & Tops': ['Trousers & Denim', 'Outerwear', 'Footwear & Bags'],
  'Trousers & Denim': ['Knitwear & Tops', 'Outerwear', 'Footwear & Bags'],
  'Dresses & Suits': ['Outerwear', 'Footwear & Bags', 'Knitwear & Tops'],
  'Footwear & Bags': ['Outerwear', 'Knitwear & Tops', 'Trousers & Denim', 'Dresses & Suits'],
};

function firstInStockSize(product: Product): string {
  const preferredOrder = ['M', 'S', 'L', 'XS', 'XL'];
  for (const sz of preferredOrder) {
    const v = product.variants.find((item) => item.size === sz && item.stock > 0);
    if (v) return v.size;
  }
  const anyInStock = product.variants.find((item) => item.stock > 0);
  return anyInStock ? anyInStock.size : 'M';
}

// ================= 1. AI SMART SIZE RECOMMENDER =================
export async function recommendSizeWithAI(input: SizeRecommendationInput): Promise<SizeRecommendation> {
  const baseline = recommendSize(input);
  if (baseline.needsMoreInfo) {
    return baseline;
  }

  const ai = getGeminiClient();
  if (!ai) {
    return baseline;
  }

  try {
    let product: Product | null = null;
    let targetCategory = input.category || 'Outerwear';

    if (input.productId) {
      const row = db.prepare('SELECT * FROM products WHERE id = ?').get(input.productId);
      if (row) {
        product = hydrateProduct(row);
        targetCategory = product.category;
      }
    }

    const chartRows = db
      .prepare('SELECT * FROM size_charts WHERE category = ? AND COALESCE(is_active, 1) = 1')
      .all(targetCategory);

    if (chartRows.length === 0) {
      return baseline;
    }

    const availableVariants = product
      ? product.variants.map((v) => ({ size: v.size, stock: v.stock }))
      : chartRows.map((c) => ({ size: String(c.size), stock: 5 }));

    const validSizes = new Set(availableVariants.map((v) => v.size));

    const prompt = [
      'Analyze the customer measurements and category size chart to estimate the best clothing size.',
      `Customer measurements: ${JSON.stringify({
        heightCm: input.heightCm,
        weightKg: input.weightKg,
        chestCm: input.chestCm ?? null,
        waistCm: input.waistCm ?? null,
        hipCm: input.hipCm ?? null,
        build: input.build,
        fitPreference: input.fitPreference,
      })}`,
      `Garment context: ${JSON.stringify({
        category: targetCategory,
        fitType: product?.fitType || 'regular',
        productName: product?.name || targetCategory,
        variants: availableVariants,
      })}`,
      `Size chart rows (cm / kg): ${JSON.stringify(chartRows)}`,
      'Never guarantee a perfect fit; frame explanation as a sizing estimate.',
      'Only pick recommendedSize from the available variant sizes above.',
    ].join('\n');

    const response = await callGeminiWithFallback(
      (model, useThinking) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              'Return strict JSON estimating the closest clothing size from the size chart. If info is insufficient, set needsMoreInfo true instead of guessing.',
            responseMimeType: 'application/json',
            ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                recommendedSize: { type: Type.STRING },
                needsMoreInfo: { type: Type.BOOLEAN },
                explanation: { type: Type.STRING },
                confidence: { type: Type.INTEGER },
              },
              required: ['recommendedSize', 'needsMoreInfo', 'explanation'],
            },
          },
        }),
      20000,
    );
    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      recommendedSize?: string;
      needsMoreInfo?: boolean;
      explanation?: string;
      confidence?: number;
    };

    if (parsed.needsMoreInfo) {
      return {
        ...baseline,
        needsMoreInfo: true,
        missingFieldsMessage: parsed.explanation || 'Please add chest or waist measurements for better sizing accuracy.',
        source: 'gemini',
      };
    }

    const aiSize = String(parsed.recommendedSize || '').trim().toUpperCase();
    if (!aiSize || !validSizes.has(aiSize)) {
      return baseline;
    }

    const matchedVariant = product ? product.variants.find((v) => v.size === aiSize) : null;
    const inStock = matchedVariant ? matchedVariant.stock > 0 : baseline.inStock;
    const warnings = [...baseline.warnings];
    if (product && !inStock) {
      const altInStock = product.variants.find((v) => v.stock > 0);
      if (altInStock) {
        warnings.push(`Recommended size ${aiSize} is sold out right now; ${altInStock.size} is the closest in-stock size.`);
      } else {
        warnings.push('All sizes for this garment are currently sold out.');
      }
    }

    return {
      ...baseline,
      recommendedSize: aiSize,
      confidence:
        typeof parsed.confidence === 'number' && parsed.confidence >= 50 && parsed.confidence <= 98
          ? Math.round(parsed.confidence)
          : baseline.confidence,
      aiInsight: parsed.explanation ? String(parsed.explanation).slice(0, 480) : baseline.fitSummary,
      fitSummary: parsed.explanation ? String(parsed.explanation).slice(0, 480) : baseline.fitSummary,
      inStock,
      warnings: Array.from(new Set(warnings)),
      source: 'gemini',
      disclaimer: SIZE_DISCLAIMER,
    };
  } catch (err) {
    console.warn('Gemini size recommender fallback:', err instanceof Error ? err.message : String(err));
    return baseline;
  }
}

// ================= 2. AI OUTFIT SUGGESTIONS (COMPLETE THE LOOK) =================
function buildFallbackOutfit(
  anchor: Product,
  occasion: string,
  candidates: Product[],
): { stylistNote: string; items: OutfitSuggestionItem[] } {
  const occasionTokens = occasion.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const compOrder = COMPLEMENTARY_CATEGORIES[anchor.category] || [];

  const scored = candidates
    .filter((c) => c.id !== anchor.id && c.totalStock > 0 && c.isActive)
    .map((c) => {
      let score = 0;
      const catIdx = compOrder.indexOf(c.category);
      if (catIdx === 0) score += 40;
      else if (catIdx === 1) score += 32;
      else if (catIdx === 2) score += 26;
      else if (c.category !== anchor.category) score += 18;

      if (c.department === anchor.department || c.department === 'Footwear' || c.department === 'Accessories') {
        score += 12;
      }

      for (const tag of c.tags) {
        if (anchor.tags.includes(tag)) score += 10;
        if (occasionTokens.some((tok) => tag.includes(tok) || tok.includes(tag))) score += 16;
      }

      if (c.color !== anchor.color) score += 4;
      return { product: c, score };
    })
    .sort((a, b) => b.score - a.score);

  const picked: OutfitSuggestionItem[] = [];
  const usedCategories = new Set<string>([anchor.category]);

  for (const entry of scored) {
    if (picked.length >= 4) break;
    if (!usedCategories.has(entry.product.category)) {
      usedCategories.add(entry.product.category);
      picked.push({
        product: entry.product,
        roleInOutfit: entry.product.category,
        stylingReason: `Balances the ${anchor.color.toLowerCase()} ${anchor.name.toLowerCase()} for ${occasion.toLowerCase()} with cohesive ${entry.product.fitType} proportions.`,
        defaultSize: firstInStockSize(entry.product),
      });
    }
  }

  for (const entry of scored) {
    if (picked.length >= 3) break;
    if (!picked.some((p) => p.product.id === entry.product.id)) {
      picked.push({
        product: entry.product,
        roleInOutfit: entry.product.category,
        stylingReason: `Adds tonal contrast in ${entry.product.color.toLowerCase()} while matching your ${occasion.toLowerCase()} dress code.`,
        defaultSize: firstInStockSize(entry.product),
      });
    }
  }

  return {
    stylistNote: `Curated around your ${anchor.name} for ${occasion}: balanced proportions, complementary textures, and verified in-stock silhouettes.`,
    items: picked.slice(0, 4),
  };
}

interface RawGeminiOutfitPayload {
  stylistNote?: string;
  selections?: Array<{
    productId?: string;
    roleInOutfit?: string;
    stylingReason?: string;
  }>;
}

export async function generateOutfitSuggestion(
  anchorId: string,
  occasion: string,
  forceRefresh = false,
): Promise<OutfitSuggestionResult> {
  const cleanOccasion = occasion.trim() || 'Office';
  const anchorRow = db.prepare('SELECT * FROM products WHERE id = ?').get(anchorId);
  if (!anchorRow) {
    throw new Error('Selected product was not found.');
  }
  const anchor = hydrateProduct(anchorRow);

  const allRows = db.prepare('SELECT * FROM products WHERE id != ? AND COALESCE(is_active, 1) = 1').all(anchor.id);
  const inStockCandidates: Product[] = [];
  const candidateMap = new Map<string, Product>();

  for (const row of allRows) {
    const hydrated = hydrateProduct(row);
    if (hydrated.totalStock > 0 && hydrated.isActive) {
      inStockCandidates.push(hydrated);
      candidateMap.set(hydrated.id, hydrated);
    }
  }

  if (!forceRefresh) {
    const cached = db
      .prepare('SELECT * FROM outfit_cache WHERE product_id = ? AND occasion = ?')
      .get(anchor.id, cleanOccasion);

    if (cached) {
      try {
        const parsedItems = JSON.parse(String(cached.item_ids)) as Array<{
          productId: string;
          roleInOutfit: string;
          stylingReason: string;
        }>;
        const validItems: OutfitSuggestionItem[] = [];
        for (const item of parsedItems) {
          const liveProduct = candidateMap.get(item.productId);
          if (liveProduct && liveProduct.totalStock > 0) {
            validItems.push({
              product: liveProduct,
              roleInOutfit: item.roleInOutfit || liveProduct.category,
              stylingReason: item.stylingReason || 'Complements the selected piece.',
              defaultSize: firstInStockSize(liveProduct),
            });
          }
        }
        if (validItems.length >= 3) {
          return {
            anchorProductId: anchor.id,
            occasion: cleanOccasion,
            stylistNote: String(cached.stylist_note),
            source: 'cache',
            items: validItems.slice(0, 4),
          };
        }
      } catch {
        // Ignore corrupted cache entry
      }
    }
  }

  const ai = getGeminiClient();
  if (ai && inStockCandidates.length >= 3) {
    try {
      const compactCatalog = inStockCandidates.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        dept: p.department,
        color: p.color,
        priceInr: p.effectivePrice,
        tags: p.tags,
      }));

      const prompt = [
        `You are a luxury fashion stylist for StyleSense.`,
        `Anchor product: ${JSON.stringify({
          id: anchor.id,
          name: anchor.name,
          category: anchor.category,
          dept: anchor.department,
          color: anchor.color,
          fit: anchor.fitType,
        })}`,
        `Target occasion: "${cleanOccasion}".`,
        `Choose 3 or 4 matching in-stock items from the catalog below to complete the outfit. Prefer items matching the anchor's department (or Footwear/Accessories).`,
        `Only use exact "id" values from the catalog below.`,
        `Catalog: ${JSON.stringify(compactCatalog)}`,
      ].join('\n');

      const response = await callGeminiWithFallback(
        (model, useThinking) =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction:
                'Respond strictly with valid JSON matching the requested schema. Recommend 3 to 4 real catalog IDs that form a cohesive outfit.',
              responseMimeType: 'application/json',
              ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  stylistNote: {
                    type: Type.STRING,
                    description: 'A 1-2 sentence editorial styling rationale for the outfit.',
                  },
                  selections: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        productId: { type: Type.STRING },
                        roleInOutfit: { type: Type.STRING },
                        stylingReason: { type: Type.STRING },
                      },
                      required: ['productId', 'roleInOutfit', 'stylingReason'],
                    },
                  },
                },
                required: ['stylistNote', 'selections'],
              },
            },
          }),
        20000,
      );
      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as RawGeminiOutfitPayload;

      const validatedItems: OutfitSuggestionItem[] = [];
      const seenIds = new Set<string>([anchor.id]);

      for (const sel of parsed.selections || []) {
        if (!sel.productId || seenIds.has(sel.productId)) continue;
        const matched = candidateMap.get(sel.productId);
        if (matched && matched.totalStock > 0) {
          seenIds.add(matched.id);
          validatedItems.push({
            product: matched,
            roleInOutfit: String(sel.roleInOutfit || matched.category).slice(0, 60),
            stylingReason: String(sel.stylingReason || 'Pairs cleanly with your selection.').slice(0, 200),
            defaultSize: firstInStockSize(matched),
          });
        }
        if (validatedItems.length >= 4) break;
      }

      if (validatedItems.length < 3) {
        const fallback = buildFallbackOutfit(anchor, cleanOccasion, inStockCandidates);
        for (const fbItem of fallback.items) {
          if (validatedItems.length >= 4) break;
          if (!seenIds.has(fbItem.product.id)) {
            seenIds.add(fbItem.product.id);
            validatedItems.push(fbItem);
          }
        }
      }

      if (validatedItems.length >= 3) {
        const stylistNote =
          parsed.stylistNote && parsed.stylistNote.trim().length > 8
            ? parsed.stylistNote.trim().slice(0, 320)
            : `Tailored ${cleanOccasion.toLowerCase()} pairing anchored by the ${anchor.name}.`;

        saveCache(anchor.id, cleanOccasion, stylistNote, validatedItems, 'gemini');
        return {
          anchorProductId: anchor.id,
          occasion: cleanOccasion,
          stylistNote,
          source: 'gemini',
          items: validatedItems,
        };
      }
    } catch (err) {
      console.warn('Gemini outfit fallback activated:', err instanceof Error ? err.message : String(err));
    }
  }

  const fallback = buildFallbackOutfit(anchor, cleanOccasion, inStockCandidates);
  saveCache(anchor.id, cleanOccasion, fallback.stylistNote, fallback.items, 'fallback');
  return {
    anchorProductId: anchor.id,
    occasion: cleanOccasion,
    stylistNote: fallback.stylistNote,
    source: 'fallback',
    items: fallback.items,
  };
}

function saveCache(
  productId: string,
  occasion: string,
  stylistNote: string,
  items: OutfitSuggestionItem[],
  source: string,
): void {
  const payload = items.map((i) => ({
    productId: i.product.id,
    roleInOutfit: i.roleInOutfit,
    stylingReason: i.stylingReason,
  }));
  db.prepare(`
    INSERT INTO outfit_cache (id, product_id, occasion, stylist_note, item_ids, source, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(product_id, occasion) DO UPDATE SET
      stylist_note = excluded.stylist_note,
      item_ids = excluded.item_ids,
      source = excluded.source,
      created_at = excluded.created_at
  `).run(
    `oc-${crypto.randomUUID().slice(0, 8)}`,
    productId,
    occasion,
    stylistNote,
    JSON.stringify(payload),
    source,
    new Date().toISOString(),
  );
}

// ================= 3. VISUAL SEARCH =================
export interface VisualSearchResult {
  detectedStyleNote: string;
  source: 'gemini' | 'fallback';
  products: Product[];
}

export async function visualStyleSearch(
  imageDataUrl?: string,
  description?: string,
): Promise<VisualSearchResult> {
  const cleanDesc = (description || '').trim();
  const rows = db.prepare('SELECT * FROM products WHERE COALESCE(is_active, 1) = 1').all();
  const allProducts = rows.map((r) => hydrateProduct(r)).filter((p) => p.totalStock > 0);
  const byId = new Map<string, Product>(allProducts.map((p) => [p.id, p]));

  const fallbackMatch = (): VisualSearchResult => {
    const tokens = cleanDesc.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
    const ranked = allProducts
      .map((p) => {
        let score = p.isFeatured ? 5 : 0;
        const hay = `${p.name} ${p.category} ${p.department} ${p.color} ${p.fitType} ${p.description} ${p.tags.join(' ')}`.toLowerCase();
        for (const tok of tokens) {
          if (hay.includes(tok)) score += 18;
        }
        return { product: p, score };
      })
      .sort((a, b) => b.score - a.score || b.product.ratingAvg - a.product.ratingAvg)
      .slice(0, 6)
      .map((x) => x.product);

    return {
      detectedStyleNote: cleanDesc
        ? `Matched in-stock catalog pieces for "${cleanDesc}" across silhouette, tone, and fabric.`
        : 'Curated signature in-stock pieces matching contemporary minimalist tailoring.',
      source: 'fallback',
      products: ranked,
    };
  };

  const ai = getGeminiClient();
  if (!ai || allProducts.length === 0) {
    return fallbackMatch();
  }

  try {
    const compactCatalog = allProducts.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      department: p.department,
      color: p.color,
      fit: p.fitType,
      tags: p.tags,
      price: p.effectivePrice,
    }));

    const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];

    if (imageDataUrl) {
      const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s);
      if (match) {
        parts.push({
          inlineData: {
            mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
            data: match[2].replace(/\s+/g, ''),
          },
        });
      }
    }

    parts.push({
      text: [
        'Analyze the uploaded fashion reference (and/or style description) and select 3 to 6 matching in-stock items from the catalog.',
        cleanDesc ? `User description: "${cleanDesc}"` : 'Focus on silhouette, color palette, fabric weight, and occasion from the image.',
        `Only choose exact "id" values from this catalog: ${JSON.stringify(compactCatalog)}`,
      ].join('\n'),
    });

    const response = await callGeminiWithFallback(
      (model, useThinking) =>
        ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            systemInstruction:
              'You are a visual fashion discovery engine. Return strict JSON with detectedStyleNote and 3 to 6 valid productIds from the catalog.',
            responseMimeType: 'application/json',
            ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedStyleNote: { type: Type.STRING },
                productIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['detectedStyleNote', 'productIds'],
            },
          },
        }),
      20000,
    );
    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      detectedStyleNote?: string;
      productIds?: string[];
    };

    const matched: Product[] = [];
    const seen = new Set<string>();
    for (const id of parsed.productIds || []) {
      if (id && !seen.has(id) && byId.has(id)) {
        seen.add(id);
        matched.push(byId.get(id)!);
      }
      if (matched.length >= 6) break;
    }

    if (matched.length > 0) {
      return {
        detectedStyleNote:
          parsed.detectedStyleNote?.trim().slice(0, 260) ||
          'Matched catalog pieces based on detected silhouette and palette.',
        source: 'gemini',
        products: matched,
      };
    }
  } catch (err) {
    console.warn('Visual search fallback activated:', err instanceof Error ? err.message : String(err));
  }

  return fallbackMatch();
}

// ================= 4. AI FASHION CHATBOT =================
export async function chatWithStylist(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; text: string }> = [],
): Promise<ChatStylistResponse> {
  const cleanMsg = message.trim();
  const rows = db.prepare('SELECT * FROM products WHERE COALESCE(is_active, 1) = 1').all();
  const inStockProducts = rows.map((r) => hydrateProduct(r)).filter((p) => p.totalStock > 0);
  const byId = new Map<string, Product>(inStockProducts.map((p) => [p.id, p]));

  const fallbackChat = (): ChatStylistResponse => {
    const lower = cleanMsg.toLowerCase();
    const underMatch = lower.match(/under\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*)/i);
    const budgetCap = underMatch ? Number(underMatch[1].replace(/,/g, '')) : Number.POSITIVE_INFINITY;
    const wantsGirls = /\bgirl|daughter|frock/i.test(lower);
    const wantsWomen = !wantsGirls && /\bwom[ae]n|ladies|dress|skirt|bridal|palazzo|blouse\b/i.test(lower);
    const wantsMen = /\bm[ae]n\b|gent|bandhgala|formal suit/i.test(lower) && !wantsWomen && !wantsGirls;
    const wantsKids = !wantsGirls && /\bkid|child|junior|boy/i.test(lower);

    const tokens = lower.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
    const ranked = inStockProducts
      .filter((p) => p.effectivePrice <= budgetCap)
      .filter((p) => {
        if (wantsGirls) return p.department === 'Girls' || p.department === 'Kids' || p.department === 'Footwear';
        if (wantsWomen) return p.department === 'Women' || p.department === 'Accessories' || p.department === 'Footwear';
        if (wantsMen) return p.department === 'Men' || p.department === 'Accessories' || p.department === 'Footwear';
        if (wantsKids) return p.department === 'Kids' || p.department === 'Girls' || p.department === 'Footwear';
        return true;
      })
      .map((p) => {
        let score = p.isFeatured ? 4 : 0;
        const hay = `${p.name} ${p.category} ${p.department} ${p.color} ${p.description} ${p.tags.join(' ')}`.toLowerCase();
        for (const tok of tokens) {
          if (hay.includes(tok)) score += 15;
          if (tok === 'shoes' || tok === 'footwear' || tok === 'boots' || tok === 'sneakers') {
            if (p.department === 'Footwear' || p.silhouette === 'boots') score += 25;
          }
          if (tok === 'party' || tok === 'birthday') {
            if (p.tags.includes('birthday party') || p.tags.includes('evening')) score += 22;
          }
          if (tok === 'office' || tok === 'work' || tok === 'interview') {
            if (p.tags.includes('office') || p.tags.includes('tailored')) score += 22;
          }
          if (tok === 'wedding' || tok === 'festival') {
            if (p.tags.includes('wedding') || p.tags.includes('festival')) score += 22;
          }
          if (tok === 'casual' || tok === 'college') {
            if (p.tags.includes('casual outing') || p.tags.includes('college')) score += 22;
          }
        }
        return { product: p, score };
      })
      .sort((a, b) => b.score - a.score || a.product.effectivePrice - b.product.effectivePrice)
      .slice(0, 3)
      .map((x) => x.product);

    const picks = ranked.length > 0 ? ranked : inStockProducts.slice(0, 3);
    const reply =
      Number.isFinite(budgetCap) && budgetCap < Number.POSITIVE_INFINITY
        ? `Here are in-stock StyleSense pieces priced under ₹${budgetCap.toLocaleString('en-IN')} tailored to your request:`
        : 'Based on our live StyleSense catalog, these versatile pieces pair cleanly for your occasion:';

    return { reply, source: 'fallback', products: picks };
  };

  const ai = getGeminiClient();
  if (!ai || inStockProducts.length === 0) {
    return fallbackChat();
  }

  try {
    const compactCatalog = inStockProducts.map((p) => ({
      id: p.id,
      name: p.name,
      dept: p.department,
      cat: p.category,
      color: p.color,
      priceInr: p.effectivePrice,
      tags: p.tags,
    }));

    const recentHistory = history
      .slice(-4)
      .map((h) => `${h.role === 'user' ? 'Customer' : 'Stylist'}: ${h.text.slice(0, 250)}`)
      .join('\n');

    const prompt = [
      'You are StyleSense AI Stylist, a helpful fashion advisor for a contemporary luxury clothing store. Prices are in ₹.',
      recentHistory ? `Recent conversation:\n${recentHistory}` : '',
      `Customer question: "${cleanMsg}"`,
      'Answer concisely in 2-3 practical styling sentences and pick up to 4 exact in-stock catalog productIds matching department, occasion, and budget.',
      `Catalog: ${JSON.stringify(compactCatalog)}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const response = await callGeminiWithFallback(
      (model, useThinking) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              'Respond strictly in valid JSON with "reply" (styling advice) and "productIds" (array of 0 to 4 valid IDs strictly from the supplied catalog).',
            responseMimeType: 'application/json',
            ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: { type: Type.STRING },
                productIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['reply', 'productIds'],
            },
          },
        }),
      20000,
    );
    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      reply?: string;
      productIds?: string[];
    };

    const verifiedProducts: Product[] = [];
    const seen = new Set<string>();
    for (const id of parsed.productIds || []) {
      if (id && !seen.has(id) && byId.has(id)) {
        seen.add(id);
        verifiedProducts.push(byId.get(id)!);
      }
      if (verifiedProducts.length >= 4) break;
    }

    const replyText =
      typeof parsed.reply === 'string' && parsed.reply.trim().length > 0
        ? parsed.reply.trim().slice(0, 800)
        : 'Here are curated pieces from the StyleSense catalog tailored to your look.';

    return {
      reply: replyText,
      source: 'gemini',
      products: verifiedProducts,
    };
  } catch (err) {
    console.warn('Gemini chat fallback activated:', err instanceof Error ? err.message : String(err));
    return fallbackChat();
  }
}
