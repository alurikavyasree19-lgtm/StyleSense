import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Ruler, ShoppingBag, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useStore } from '../context/StoreContext.tsx';
import type {
  BuildType,
  FitPreference,
  Product,
  SizeChartRow,
  SizeRecommendation,
} from '../types/store.ts';

interface SizeRecommenderModalProps {
  product: Product;
  onClose: () => void;
  onApplySize: (size: string) => void;
}

export function SizeRecommenderModal({ product, onClose, onApplySize }: SizeRecommenderModalProps) {
  const { user, setUserDirect, addToCart, showToast } = useStore();
  const [heightCm, setHeightCm] = useState<string>(user?.heightCm ? String(user.heightCm) : '172');
  const [weightKg, setWeightKg] = useState<string>(user?.weightKg ? String(user.weightKg) : '66');
  const [chestCm, setChestCm] = useState<string>(user?.chestCm ? String(user.chestCm) : '');
  const [waistCm, setWaistCm] = useState<string>(user?.waistCm ? String(user.waistCm) : '');
  const [hipCm, setHipCm] = useState<string>(user?.hipCm ? String(user.hipCm) : '');
  const [build, setBuild] = useState<BuildType>(user?.build || 'average');
  const [fitPreference, setFitPreference] = useState<FitPreference>(user?.fitPreference || 'regular');
  const [saveToProfile, setSaveToProfile] = useState(Boolean(user));

  const [result, setResult] = useState<SizeRecommendation | null>(null);
  const [chart, setChart] = useState<SizeChartRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSizeCharts(product.category)
      .then((res) => setChart(res.sizeCharts))
      .catch(() => setChart([]));
  }, [product.category]);

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const h = heightCm.trim() ? Number(heightCm) : undefined;
      const w = weightKg.trim() ? Number(weightKg) : undefined;
      const c = chestCm.trim() ? Number(chestCm) : undefined;
      const wa = waistCm.trim() ? Number(waistCm) : undefined;
      const hi = hipCm.trim() ? Number(hipCm) : undefined;

      const res = await api.recommendSize({
        productId: product.id,
        heightCm: h,
        weightKg: w,
        chestCm: c,
        waistCm: wa,
        hipCm: hi,
        build,
        fitPreference,
      });
      setResult(res.recommendation);

      if (user && saveToProfile && h && w && h >= 120 && h <= 235 && w >= 30 && w <= 220) {
        const updated = await api.updateMeasurements({
          heightCm: h,
          weightKg: w,
          chestCm: c,
          waistCm: wa,
          hipCm: hi,
          build,
          fitPreference,
        });
        setUserDirect(updated.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to calculate recommendation.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-[#171717]/50 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-[#E9DDCD] rounded-xl shadow-2xl p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E9DDCD]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
              <Ruler className="w-3.5 h-3.5" />
              <span>AI Size Recommender</span>
            </div>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-[#171717]">
              {product.name}
            </h2>
            <p className="text-xs text-[#777777] mt-0.5">
              Category: {product.category} · Cut: <span className="capitalize">{product.fitType}</span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Close size finder"
            onClick={onClose}
            className="p-2 text-[#777777] hover:text-[#171717] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleCalculate} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Height (cm)</label>
              <input
                type="number"
                required
                min={120}
                max={235}
                step="1"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md font-mono tabular-nums focus:outline-none focus:border-[#171717]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Weight (kg)</label>
              <input
                type="number"
                required
                min={30}
                max={220}
                step="0.5"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md font-mono tabular-nums focus:outline-none focus:border-[#171717]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Body Build</label>
              <select
                value={build}
                onChange={(e) => setBuild(e.target.value as BuildType)}
                className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md bg-white focus:outline-none focus:border-[#171717]"
              >
                <option value="lean">Slim / Lean Frame</option>
                <option value="average">Average / Balanced</option>
                <option value="athletic">Athletic / Broad Shoulders</option>
                <option value="broad">Broad / Relaxed Frame</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Fit Preference</label>
              <select
                value={fitPreference}
                onChange={(e) => setFitPreference(e.target.value as FitPreference)}
                className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md bg-white focus:outline-none focus:border-[#171717]"
              >
                <option value="fitted">Slim / Fitted</option>
                <option value="regular">Regular (Intended Cut)</option>
                <option value="loose">Loose / Oversized</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-medium text-[#777777] mb-1">
                Chest (cm, optional)
              </label>
              <input
                type="number"
                min={60}
                max={160}
                placeholder="e.g. 96"
                value={chestCm}
                onChange={(e) => setChestCm(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#E9DDCD] rounded-md font-mono tabular-nums focus:outline-none focus:border-[#171717]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#777777] mb-1">
                Waist (cm, optional)
              </label>
              <input
                type="number"
                min={50}
                max={150}
                placeholder="e.g. 80"
                value={waistCm}
                onChange={(e) => setWaistCm(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#E9DDCD] rounded-md font-mono tabular-nums focus:outline-none focus:border-[#171717]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#777777] mb-1">
                Hip (cm, optional)
              </label>
              <input
                type="number"
                min={60}
                max={165}
                placeholder="e.g. 98"
                value={hipCm}
                onChange={(e) => setHipCm(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#E9DDCD] rounded-md font-mono tabular-nums focus:outline-none focus:border-[#171717]"
              />
            </div>
          </div>

          {user && (
            <label className="flex items-center gap-2 text-xs text-[#777777] cursor-pointer">
              <input
                type="checkbox"
                checked={saveToProfile}
                onChange={(e) => setSaveToProfile(e.target.checked)}
                className="accent-[#171717]"
              />
              <span>Save these measurements to my StyleSense profile</span>
            </label>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 text-xs font-semibold uppercase tracking-wider bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Analyzing Fit & Grading Chart...' : 'Get AI Size Recommendation'}
          </button>
        </form>

        {error && (
          <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-900">
            {error}
          </div>
        )}

        {result && (
          <div className="mt-6 p-5 bg-[#FAF7F2] border border-[#E9DDCD] rounded-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
                  Your Recommended Size
                </p>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="font-serif text-4xl font-semibold text-[#171717]">
                    {result.recommendedSize}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#777777]">
                    {result.confidence}% match · Fit preference: <span className="capitalize">{fitPreference}</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {result.inStock ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        showToast(`Selected recommended size ${result.recommendedSize}.`, 'success');
                        onApplySize(result.recommendedSize);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Select Size {result.recommendedSize}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await addToCart(product.id, result.recommendedSize, 1);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#9C765A] text-white hover:bg-[#846249] rounded-md cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Add to Bag</span>
                    </button>
                  </>
                ) : result.alternativeSize && result.alternativeInStock ? (
                  <button
                    type="button"
                    onClick={() => onApplySize(result.alternativeSize!)}
                    className="px-4 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer"
                  >
                    Select In-Stock {result.alternativeSize}
                  </button>
                ) : null}
              </div>
            </div>

            {result.missingFieldsMessage && (
              <div className="p-3 bg-white border border-[#E9DDCD] rounded-md text-xs text-[#9C765A]">
                {result.missingFieldsMessage}
              </div>
            )}

            <div>
              <p className="text-[11px] uppercase tracking-wider font-semibold text-[#171717]">
                Why this size?
              </p>
              <p className="mt-1 text-sm text-[#333333] leading-relaxed">{result.fitSummary}</p>
            </div>

            {result.aiInsight && (
              <div className="p-3 bg-white border border-[#E9DDCD] rounded-md flex items-start gap-2.5 text-xs text-[#333333]">
                <Sparkles className="w-4 h-4 text-[#9C765A] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#171717]">AI Fit Note: </span>
                  <span>{result.aiInsight}</span>
                </div>
              </div>
            )}

            {result.warnings.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-md space-y-1">
                {result.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-amber-950">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E9DDCD] text-[11px] text-[#777777]">
              <span>{result.disclaimer}</span>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="text-[#9C765A] font-medium hover:underline cursor-pointer"
              >
                Edit Measurements
              </button>
            </div>
          </div>
        )}

        {chart.length > 0 && (
          <div className="mt-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#171717] mb-2">
              {product.category} Grading Size Chart
            </h3>
            <div className="overflow-x-auto border border-[#E9DDCD] rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F2] border-b border-[#E9DDCD] text-[#777777]">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Size</th>
                    <th className="py-2 px-3 font-semibold">Height (cm)</th>
                    <th className="py-2 px-3 font-semibold">Weight (kg)</th>
                    <th className="py-2 px-3 font-semibold">Chest</th>
                    <th className="py-2 px-3 font-semibold">Waist</th>
                    <th className="py-2 px-3 font-semibold">Hip</th>
                    <th className="py-2 px-3 font-semibold">Length</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9DDCD]/60 font-mono tabular-nums">
                  {chart.map((row) => (
                    <tr
                      key={row.id}
                      className={result?.recommendedSize === row.size ? 'bg-[#E9DDCD]/45 font-semibold' : ''}
                    >
                      <td className="py-2 px-3">{row.size}</td>
                      <td className="py-2 px-3">
                        {row.minHeightCm}–{row.maxHeightCm}
                      </td>
                      <td className="py-2 px-3">
                        {row.minWeightKg}–{row.maxWeightKg}
                      </td>
                      <td className="py-2 px-3">{row.chestCm}</td>
                      <td className="py-2 px-3">{row.waistCm}</td>
                      <td className="py-2 px-3">{row.hipCm}</td>
                      <td className="py-2 px-3">{row.lengthCm}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
