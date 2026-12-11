import { useEffect, useMemo, useState } from 'react';
import { Box, Check, Info, RotateCcw, ShoppingBag, Sliders, Sparkles, Upload, User } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatInr } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ProductVisual } from '../components/ProductVisual.tsx';
import { AtelierFitMirror } from '../components/AtelierFitMirror.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';
import type { BuildType, FitPreference, Product } from '../types/store.ts';

const STUDIO_BACKDROP = '/src/assets/images/bg_atelier_boutique_1796885971425.jpg';

const AVATARS: Array<{
  id: BuildType;
  label: string;
  note: string;
}> = [
  { id: 'lean', label: 'Petite / Slim', note: 'Narrow shoulder and streamlined torso' },
  { id: 'average', label: 'Balanced / Regular', note: 'Standard atelier proportions' },
  { id: 'athletic', label: 'Athletic Frame', note: 'Broader upper back and tapered waist' },
  { id: 'broad', label: 'Broad / Relaxed', note: 'Generous chest and hip balance' },
];

const FIT_MODES: Array<{
  value: number;
  key: FitPreference;
  label: string;
  chestEase: string;
  shoulderNote: string;
  waistNote: string;
  desc: string;
}> = [
  {
    value: 0,
    key: 'fitted',
    label: 'Fitted',
    chestEase: '+3 cm close contour',
    shoulderNote: 'Exact seam lock (-0.5 cm)',
    waistNote: 'Tapered close to torso',
    desc: 'Hugs the shoulder seam and chest line cleanly for a crisp tailored profile.',
  },
  {
    value: 1,
    key: 'regular',
    label: 'Regular',
    chestEase: '+7 cm balanced ease',
    shoulderNote: 'Natural drop (+1.5 cm)',
    waistNote: 'Comfortable straight fall',
    desc: 'Follows natural body contours with breathable room over light knitwear.',
  },
  {
    value: 2,
    key: 'loose',
    label: 'Loose',
    chestEase: '+14 cm relaxed drape',
    shoulderNote: 'Extended drop (+4.5 cm)',
    waistNote: 'Flowing wide silhouette',
    desc: 'Generous shoulder overhang and relaxed body volume designed for effortless layering.',
  },
];

const CAMERA_ANGLES = [
  { id: 'left', label: '3/4 Left', yaw: -16 },
  { id: 'front', label: 'Front View', yaw: 0 },
  { id: 'right', label: '3/4 Right', yaw: 16 },
] as const;

export function StylePreviewPage({ initialProductId }: { initialProductId?: string }) {
  const { user, addToCart, navigate, showToast } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialProductId || '');
  const [avatarBuild, setAvatarBuild] = useState<BuildType>(user?.build || 'average');
  const [fitSlider, setFitSlider] = useState<number>(() => {
    if (user?.fitPreference === 'fitted') return 0;
    if (user?.fitPreference === 'loose') return 2;
    return 1;
  });
  const [viewMode, setViewMode] = useState<'tailored' | 'schematic'>('tailored');
  const [cameraYaw, setCameraYaw] = useState<number>(0);
  const [pointerTilt, setPointerTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [recommendedSize, setRecommendedSize] = useState<string>('M');
  const [aiFitNote, setAiFitNote] = useState<string>('');
  const [aiConfidence, setAiConfidence] = useState<number | null>(null);
  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [customPhoto, setCustomPhoto] = useState<string | null>(null);
  const [photoOverlayOpacity, setPhotoOverlayOpacity] = useState<number>(0.78);
  const [photoOverlayOffsetY, setPhotoOverlayOffsetY] = useState<number>(0);
  const [photoOverlayScale, setPhotoOverlayScale] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast('Please select a photo under 4 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setCustomPhoto(String(reader.result));
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    api
      .listProducts({ limit: 100 })
      .then((res) => {
        setProducts(res.products);
        const found =
          (initialProductId && res.products.find((p) => p.id === initialProductId)) ||
          res.products[0];
        if (found) setSelectedId(found.id);
      })
      .catch((err) => {
        setProducts([]);
        setLoadError(err instanceof Error ? err.message : 'Unable to load garments for preview.');
      })
      .finally(() => setLoading(false));
  }, [initialProductId, reloadKey]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedId) || products[0] || null,
    [products, selectedId],
  );

  const activeAvatar = AVATARS.find((a) => a.id === avatarBuild) || AVATARS[1];
  const activeFit = FIT_MODES[fitSlider] || FIT_MODES[1];

  useEffect(() => {
    if (!selectedProduct) return;
    const h = user?.heightCm || 173;
    const w =
      user?.weightKg ||
      (avatarBuild === 'lean' ? 56 : avatarBuild === 'average' ? 68 : avatarBuild === 'athletic' ? 76 : 88);

    api
      .recommendSize({
        productId: selectedProduct.id,
        heightCm: h,
        weightKg: w,
        build: avatarBuild,
        fitPreference: activeFit.key,
      })
      .then((res) => {
        setRecommendedSize(res.recommendation.recommendedSize);
        setAiFitNote(res.recommendation.aiInsight || res.recommendation.fitSummary || '');
        setAiConfidence(res.recommendation.confidence || null);
        const inStock = selectedProduct.variants.find(
          (v) => v.size === res.recommendation.recommendedSize && v.stock > 0,
        );
        const fallback = selectedProduct.variants.find((v) => v.stock > 0);
        setSelectedSize(inStock ? inStock.size : fallback ? fallback.size : 'M');
      })
      .catch(() => undefined);
  }, [selectedProduct, avatarBuild, activeFit.key, user?.heightCm, user?.weightKg]);

  const handleAdd = async () => {
    if (!selectedProduct) return;
    try {
      await addToCart(selectedProduct.id, selectedSize, 1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add item.', 'error');
    }
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width - 0.5;
    const yRatio = (e.clientY - rect.top) / rect.height - 0.5;
    setPointerTilt({
      rx: Number((-yRatio * 10).toFixed(2)),
      ry: Number((xRatio * 12).toFixed(2)),
    });
  };

  if (loading) {
    return (
      <main className="w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-[520px] bg-[#FAF6EE]/80 backdrop-blur-md animate-pulse border border-[#D8C7B2] rounded-2xl" />
      </main>
    );
  }

  return (
    <main className="relative min-h-screen pb-24">
      {/* Studio Header Banner with Boutique Architectural Background */}
      <section className="atelier-hero-bg border-b border-[#CBB69D]">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="mt-1 p-2 bg-[#1C1917] rounded-xl border border-[#9C765A]/60 shadow-md">
              <BrandLogo size={24} light />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#8F684C] font-semibold">
                StyleSense 3D Virtual Studio
              </p>
              <h1 className="mt-0.5 font-serif text-3xl sm:text-4xl font-semibold text-[#171717]">
                Interactive 3D Style Preview &amp; Drape Mirror
              </h1>
              <p className="mt-1 text-sm text-[#524941] max-w-2xl">
                Switch body-type frames, rotate 3D camera angles, and slide between Fitted, Regular, and Loose drape to see shoulder ease and silhouette reshape live.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center p-1 bg-[#FAF6EE]/90 backdrop-blur-md border border-[#CBB69D] rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('tailored')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'tailored'
                  ? 'bg-[#1C1917] text-[#FAF6EE]'
                  : 'text-[#524941] hover:text-[#171717]'
              }`}
            >
              3D Tailored Drape
            </button>
            <button
              type="button"
              onClick={() => setViewMode('schematic')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'schematic'
                  ? 'bg-[#1C1917] text-[#FAF6EE]'
                  : 'text-[#524941] hover:text-[#171717]'
              }`}
            >
              Clean Cut Outline
            </button>
          </div>
        </div>
      </section>

      <div className="w-full px-4 sm:px-6 lg:px-8 py-8">
        <div className="p-3.5 bg-[#FAF6EE]/90 backdrop-blur-md border border-[#D8C7B2] rounded-xl flex items-start gap-2.5 text-xs text-[#292420] shadow-sm">
          <Info className="w-4 h-4 text-[#8F684C] shrink-0 mt-0.5" />
          <span>
            <strong>Live Garment Tailoring:</strong> Unlike flat cutouts, the 3D Atelier Dress-Form re-tailors each garment directly onto your selected body frame and fit ease, while showing the full studio photograph side-by-side for fabric reference.
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Controls Column */}
          <div className="lg:col-span-5 bg-[#FAF6EE]/92 backdrop-blur-md border border-[#D8C7B2] rounded-2xl p-6 space-y-6 shadow-md">
            <div className="flex items-center justify-between pb-3 border-b border-[#D8C7B2]/80">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#171717]">
                <BrandLogo size={18} />
                <span>Atelier Fitting Controls</span>
              </div>
              <span className="text-[11px] font-mono text-[#8F684C]">Live Fit Sync</span>
            </div>

            <div>
              <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#171717] mb-3">
                <User className="w-3.5 h-3.5 text-[#9C765A]" />
                <span>1. Select Body-Type Avatar</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {AVATARS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarBuild(av.id)}
                    className={`p-3 text-left border rounded-xl transition-all duration-200 cursor-pointer ${
                      avatarBuild === av.id
                        ? 'bg-[#1C1917] text-[#FAF6EE] border-[#1C1917] shadow-md'
                        : 'bg-[#FAF6EE] text-[#292420] border-[#D8C7B2] hover:border-[#8F684C]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{av.label}</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        avatarBuild === av.id ? 'text-[#D8C7B2]' : 'text-[#6B625A]'
                      }`}
                    >
                      {av.note}
                    </div>
                  </button>
                ))}
              </div>

              <div className="mt-3 pt-3 border-t border-[#D8C7B2]/60 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D8C7B2] rounded-md bg-[#EAE0D0]/70 hover:border-[#8F684C] cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#8F684C]" />
                    <span>{customPhoto ? 'Change Photo' : 'Upload Your Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {customPhoto && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomPhoto(null);
                        setPhotoOverlayOffsetY(0);
                        setPhotoOverlayScale(1);
                      }}
                      className="text-xs text-[#6B625A] hover:text-[#8F684C] underline cursor-pointer"
                    >
                      Reset to Atelier Form
                    </button>
                  )}
                </div>

                {customPhoto && (
                  <div className="p-3 bg-[#EFE6D8]/80 border border-[#D8C7B2] rounded-xl space-y-2 text-[11px]">
                    <div className="font-semibold text-[#171717]">Align Garment Overlay on Photo</div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#524941] w-20 shrink-0">Opacity</span>
                      <input
                        type="range"
                        min={0.35}
                        max={0.95}
                        step={0.05}
                        value={photoOverlayOpacity}
                        onChange={(e) => setPhotoOverlayOpacity(Number(e.target.value))}
                        className="flex-1 accent-[#1C1917]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#524941] w-20 shrink-0">Vertical Pos</span>
                      <input
                        type="range"
                        min={-50}
                        max={50}
                        step={2}
                        value={photoOverlayOffsetY}
                        onChange={(e) => setPhotoOverlayOffsetY(Number(e.target.value))}
                        className="flex-1 accent-[#1C1917]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#524941] w-20 shrink-0">Scale</span>
                      <input
                        type="range"
                        min={0.75}
                        max={1.3}
                        step={0.03}
                        value={photoOverlayScale}
                        onChange={(e) => setPhotoOverlayScale(Number(e.target.value))}
                        className="flex-1 accent-[#1C1917]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#171717] mb-2">
                2. Select Garment ({products.length} Pieces)
              </label>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#D8C7B2] rounded-md bg-[#F3ECE1] text-[#171717] focus:outline-none focus:border-[#171717]"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.department} · {formatInr(p.effectivePrice)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="fit-slider"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#171717]"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#9C765A]" />
                  <span>3. Fit Preview Slider</span>
                </label>
                <span className="text-xs font-semibold text-[#8F684C]">{activeFit.label}</span>
              </div>
              <input
                id="fit-slider"
                type="range"
                min={0}
                max={2}
                step={1}
                value={fitSlider}
                onChange={(e) => setFitSlider(Number(e.target.value))}
                className="w-full accent-[#1C1917] cursor-pointer"
              />
              <div className="grid grid-cols-3 gap-2 mt-2">
                {FIT_MODES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setFitSlider(m.value)}
                    className={`py-1.5 text-xs font-semibold border rounded-md transition-colors cursor-pointer ${
                      fitSlider === m.value
                        ? 'bg-[#8F684C] text-[#FAF6EE] border-[#8F684C]'
                        : 'bg-[#EAE0D0]/70 text-[#292420] border-[#D8C7B2] hover:border-[#8F684C]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-[#6B625A]">{activeFit.desc}</p>
            </div>

            {selectedProduct && (
              <div className="pt-5 border-t border-[#D8C7B2] space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#6B625A]">Recommended Size for {activeAvatar.label}:</span>
                  <span className="font-mono font-semibold text-[#171717] bg-[#EAE0D0] px-2.5 py-1 border border-[#CBB69D] rounded shrink-0">
                    Size {recommendedSize}
                  </span>
                </div>

                {aiFitNote && (
                  <div className="p-3 bg-[#EFE6D8]/75 border border-[#D8C7B2] rounded-lg text-[11px] text-[#3D352E] leading-relaxed flex items-start gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[#8F684C] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[#171717]">
                        AI Fit Estimate{aiConfidence ? ` (${aiConfidence}% match)` : ''}:
                      </span>{' '}
                      {aiFitNote}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <select
                    aria-label="Select size for try-on product"
                    value={selectedSize}
                    onChange={(e) => setSelectedSize(e.target.value)}
                    className="px-3 py-2.5 text-xs font-mono border border-[#D8C7B2] rounded-md bg-[#F3ECE1]"
                  >
                    {selectedProduct.variants.map((v) => (
                      <option key={v.id} value={v.size} disabled={v.stock === 0}>
                        {v.size} ({v.stock > 0 ? `${v.stock} left` : 'Out of stock'})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={selectedProduct.totalStock === 0}
                    onClick={handleAdd}
                    className="flex-1 py-2.5 px-4 text-xs font-semibold bg-[#1C1917] text-[#FAF6EE] hover:bg-[#342E2A] rounded-md disabled:bg-[#D8C7B2] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-[#D1A983]" />
                    <span>Add Size {selectedSize} · {formatInr(selectedProduct.effectivePrice)}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/product/${selectedProduct.slug}`)}
                  className="w-full text-center text-xs font-semibold text-[#8F684C] hover:underline cursor-pointer"
                >
                  Open full product page &amp; Complete the Look →
                </button>
              </div>
            )}
          </div>

          {/* Interactive 3D Stage + Comparison Strip */}
          <div className="lg:col-span-7 bg-[#FAF6EE]/92 backdrop-blur-md border border-[#D8C7B2] rounded-2xl p-6 sm:p-8 space-y-6 shadow-md">
            {loading && !selectedProduct ? (
              <div className="h-[420px] flex items-center justify-center text-sm text-[#6B625A]">
                Loading Atelier Fit Mirror &amp; garments...
              </div>
            ) : loadError && !selectedProduct ? (
              <div className="h-[360px] flex flex-col items-center justify-center text-center gap-3 px-6">
                <p className="text-sm font-medium text-[#7F1D1D]">{loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="px-4 py-2 text-xs font-semibold bg-[#1C1917] text-[#FAF6EE] hover:bg-[#342E2A] rounded-md cursor-pointer"
                >
                  Retry Loading Garments
                </button>
              </div>
            ) : null}
            {selectedProduct && (
              <>
                {/* 3D Angle Control Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#D8C7B2]/80">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#171717]">
                    <Box className="w-4 h-4 text-[#8F684C]" />
                    <span>3D Perspective Fitting Stage</span>
                    <span className="hidden sm:inline-flex items-center gap-1 ml-1 px-2 py-0.5 bg-[#1C1917] text-[#FAF6EE] rounded text-[10px] tracking-wider uppercase">
                      <BrandLogo size={11} light />
                      <span>3D</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CAMERA_ANGLES.map((ang) => (
                      <button
                        key={ang.id}
                        type="button"
                        onClick={() => setCameraYaw(ang.yaw)}
                        className={`px-3 py-1.5 text-[11px] font-semibold border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          cameraYaw === ang.yaw
                            ? 'bg-[#1C1917] text-[#FAF6EE] border-[#1C1917]'
                            : 'bg-[#EAE0D0]/70 text-[#292420] border-[#D8C7B2] hover:border-[#8F684C]'
                        }`}
                      >
                        {ang.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      title="Reset 3D view"
                      onClick={() => {
                        setCameraYaw(0);
                        setPointerTilt({ rx: 0, ry: 0 });
                      }}
                      className="p-1.5 border border-[#D8C7B2] rounded-md text-[#6B625A] hover:text-[#171717] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="w-full grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  {/* Sculpted 3D Atelier Fitting Mirror */}
                  <div className="md:col-span-7">
                    <AtelierFitMirror
                      product={selectedProduct}
                      avatarBuild={avatarBuild}
                      avatarLabel={activeAvatar.label}
                      fitKey={activeFit.key}
                      fitLabel={activeFit.label}
                      chestEase={activeFit.chestEase}
                      shoulderNote={activeFit.shoulderNote}
                      recommendedSize={recommendedSize}
                      cameraYaw={cameraYaw}
                      pointerTilt={pointerTilt}
                      backdropUrl={STUDIO_BACKDROP}
                      viewMode={viewMode}
                      customPhoto={customPhoto}
                      photoOverlayOpacity={photoOverlayOpacity}
                      photoOverlayOffsetY={photoOverlayOffsetY}
                      photoOverlayScale={photoOverlayScale}
                      onMouseMove={handleStageMouseMove}
                      onMouseLeave={() => setPointerTilt({ rx: 0, ry: 0 })}
                    />
                  </div>

                  {/* Selected Studio Reference & Active Fit Breakdown */}
                  <div className="md:col-span-5 space-y-4">
                    <div className="border border-[#D8C7B2] rounded-xl p-3.5 bg-[#EFE6D8]">
                      <div className="text-[10px] uppercase tracking-widest text-[#6B625A] font-semibold mb-2">
                        Studio Fabric Reference
                      </div>
                      <ProductVisual
                        src={selectedProduct.images[0]}
                        alt={selectedProduct.name}
                        silhouette={selectedProduct.silhouette}
                        colorHex={selectedProduct.colorHex}
                        colorName={selectedProduct.color}
                        className="w-full aspect-[4/3] bg-[#FAF6EE] border border-[#D8C7B2] rounded-lg"
                      />
                      <div className="mt-3">
                        <div className="text-[11px] uppercase tracking-wider text-[#8F684C] font-semibold">
                          {selectedProduct.department} · {selectedProduct.category}
                        </div>
                        <div className="text-sm font-semibold text-[#171717] mt-0.5 leading-snug">
                          {selectedProduct.name}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#6B625A]">
                          <span>
                            Cut: <strong className="capitalize text-[#171717]">{selectedProduct.fitType}</strong>
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-[#171717]">
                            {formatInr(selectedProduct.effectivePrice)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="border border-[#D8C7B2] rounded-xl p-4 bg-[#FAF6EE] space-y-2.5 text-xs">
                      <div className="font-semibold text-[#171717] pb-1 border-b border-[#D8C7B2]/60">
                        Active Fit Breakdown
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-[#6B625A] shrink-0">Chest Ease</span>
                        <span className="font-mono text-[#171717] text-right">{activeFit.chestEase}</span>
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-[#6B625A] shrink-0">Shoulders</span>
                        <span className="font-mono text-[#171717] text-right">{activeFit.shoulderNote}</span>
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-[#6B625A] shrink-0">Waist Profile</span>
                        <span className="text-[#171717] font-medium text-right">{activeFit.waistNote}</span>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 pt-1 border-t border-[#D8C7B2]/50">
                        <span className="text-[#6B625A] shrink-0">Garment Tone</span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#171717]">
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-full border border-[#8F684C]"
                            style={{ backgroundColor: selectedProduct.colorHex }}
                          />
                          {selectedProduct.color}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3-Fit Comparison Strip */}
                <div className="pt-4 border-t border-[#D8C7B2]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#6B625A] mb-3">
                    Compare All Three Fit Profiles (Click to Preview)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {FIT_MODES.map((mode) => {
                      const active = fitSlider === mode.value;
                      return (
                        <button
                          key={mode.key}
                          type="button"
                          onClick={() => setFitSlider(mode.value)}
                          className={`p-3.5 text-left border rounded-xl transition-all duration-200 cursor-pointer ${
                            active
                              ? 'border-[#1C1917] bg-[#EFE6D8] shadow-sm'
                              : 'border-[#D8C7B2] bg-[#FAF6EE] hover:border-[#8F684C]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#171717]">{mode.label} Fit</span>
                            {active && <Check className="w-3.5 h-3.5 text-[#8F684C] shrink-0" />}
                          </div>
                          <div className="mt-1 text-[11px] font-mono text-[#8F684C]">
                            {mode.chestEase}
                          </div>
                          <p className="mt-1 text-[11px] text-[#6B625A] leading-snug">
                            {mode.shoulderNote} · {mode.waistNote}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
