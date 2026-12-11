import type { BuildType, FitPreference, Product, SilhouetteType } from '../types/store.ts';

export interface AtelierFitMirrorProps {
  product: Product;
  avatarBuild: BuildType;
  avatarLabel: string;
  fitKey: FitPreference;
  fitLabel: string;
  chestEase: string;
  shoulderNote: string;
  recommendedSize: string;
  cameraYaw: number;
  pointerTilt: { rx: number; ry: number };
  backdropUrl: string;
  viewMode: 'tailored' | 'schematic';
  customPhoto: string | null;
  photoOverlayOpacity: number;
  photoOverlayOffsetY: number;
  photoOverlayScale: number;
  onMouseMove: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseLeave: () => void;
}

interface BodyGeometry {
  cx: number;
  sw: number; // shoulder width
  cw: number; // chest width
  ww: number; // waist width
  hw: number; // hip width
  armThickness: number;
  headR: number;
  torsoTop: number;
  waistY: number;
  hipY: number;
  legEndY: number;
  isJunior: boolean;
  isFeminine: boolean;
}

function getBodyGeometry(avatarBuild: BuildType, department: string): BodyGeometry {
  const isJunior = department === 'Kids' || department === 'Girls';
  const isFeminine = department === 'Women' || department === 'Girls';

  const baseByBuild: Record<BuildType, { sw: number; cw: number; ww: number; hw: number; arm: number }> = {
    lean: { sw: 86, cw: 78, ww: 56, hw: 70, arm: 11 },
    average: { sw: 98, cw: 88, ww: 68, hw: 82, arm: 13 },
    athletic: { sw: 112, cw: 98, ww: 72, hw: 84, arm: 15 },
    broad: { sw: 118, cw: 108, ww: 90, hw: 98, arm: 16 },
  };

  const b = baseByBuild[avatarBuild] || baseByBuild.average;
  const scale = isJunior ? 0.84 : 1;
  const sw = Math.round(b.sw * scale * (isFeminine ? 0.94 : 1.03));
  const cw = Math.round(b.cw * scale * (isFeminine ? 0.95 : 1.02));
  const ww = Math.round(b.ww * scale * (isFeminine ? 0.88 : 1.04));
  const hw = Math.round(b.hw * scale * (isFeminine ? 1.08 : 0.96));

  return {
    cx: 180,
    sw,
    cw,
    ww,
    hw,
    armThickness: Math.round(b.arm * scale),
    headR: isJunior ? 19 : 21,
    torsoTop: isJunior ? 118 : 104,
    waistY: isJunior ? 214 : 204,
    hipY: isJunior ? 260 : 254,
    legEndY: isJunior ? 392 : 406,
    isJunior,
    isFeminine,
  };
}

function resolveGarmentCut(silhouette: SilhouetteType, name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('skirt')) return 'skirt';
  if (lower.includes('kurta')) return 'kurta';
  if (lower.includes('blazer') && lower.includes('short')) return 'blazershorts';
  if (lower.includes('palazzo')) return 'shirtpalazzo';
  if (lower.includes('bandhgala')) return 'bandhgala';
  if (lower.includes('trench')) return 'trench';
  if (lower.includes('wrap coat') || lower.includes('overcoat') || lower.includes('corduroy') || lower.includes('jacket')) {
    return silhouette === 'blazer' ? 'blazer' : 'coat';
  }
  if (lower.includes('hoodie')) return 'hoodie';
  if (lower.includes('cardigan') || lower.includes('sweater') || lower.includes('turtleneck') || lower.includes('merino')) {
    return lower.includes('turtleneck') ? 'turtleneck' : 'sweater';
  }
  if (lower.includes('tee')) return 'tee';
  if (lower.includes('blouse') || lower.includes('shirt')) return 'shirt';
  return silhouette;
}

function shadeHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return hex;
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function AtelierFitMirror({
  product,
  avatarBuild,
  avatarLabel,
  fitKey,
  fitLabel,
  chestEase,
  shoulderNote,
  recommendedSize,
  cameraYaw,
  pointerTilt,
  backdropUrl,
  viewMode,
  customPhoto,
  photoOverlayOpacity,
  photoOverlayOffsetY,
  photoOverlayScale,
  onMouseMove,
  onMouseLeave,
}: AtelierFitMirrorProps) {
  const body = getBodyGeometry(avatarBuild, product.department);
  const { cx, sw, cw, ww, hw, armThickness, headR, torsoTop, waistY, hipY, legEndY } = body;

  const easePx = fitKey === 'fitted' ? 3 : fitKey === 'regular' ? 9 : 17;
  const sleeveEase = fitKey === 'fitted' ? 2 : fitKey === 'regular' ? 5 : 10;
  const dropShoulderPx = fitKey === 'fitted' ? 1 : fitKey === 'regular' ? 5 : 11;

  const cut = resolveGarmentCut(product.silhouette, product.name);
  const baseColor = product.colorHex || '#1C1917';
  const isLightFabric =
    ['#FFFFFF', '#F8FAFC', '#F1F5F9', '#FAF7F2', '#E2E8F0', '#CBD5E1'].includes(baseColor.toUpperCase());
  const garmentStroke = isLightFabric ? '#524941' : '#171717';
  const detailLine = isLightFabric ? 'rgba(41,36,32,0.38)' : 'rgba(250,246,238,0.44)';
  const lightSide = shadeHex(baseColor, isLightFabric ? -8 : 26);
  const darkSide = shadeHex(baseColor, isLightFabric ? -28 : -22);

  const gradId = `garment-grad-${product.id}`;
  const bodyGradId = `dressform-grad-${product.id}`;
  const weaveId = `weave-pat-${product.id}`;

  // Anatomical torso coordinates
  const shL = cx - sw / 2;
  const shR = cx + sw / 2;
  const chL = cx - cw / 2;
  const chR = cx + cw / 2;
  const waL = cx - ww / 2;
  const waR = cx + ww / 2;
  const hiL = cx - hw / 2;
  const hiR = cx + hw / 2;

  // Tailored garment coordinates expanded by easePx
  const gShL = shL - dropShoulderPx;
  const gShR = shR + dropShoulderPx;
  const gChL = chL - easePx;
  const gChR = chR + easePx;
  const gWaL = waL - easePx * 0.95;
  const gWaR = waR + easePx * 0.95;
  const gHiL = hiL - easePx * 1.05;
  const gHiR = hiR + easePx * 1.05;

  const shoulderY = torsoTop + 6;
  const neckTopY = torsoTop - 16;
  const headCy = neckTopY - headR - 4;
  const wristY = hipY + 12;

  const garmentOpacity = customPhoto
    ? photoOverlayOpacity
    : viewMode === 'schematic'
      ? 0.96
      : 0.93;

  const isLowerBodyOnly = cut === 'trousers' || cut === 'jeans' || cut === 'skirt';
  const isFootwearOrBag = cut === 'boots' || cut === 'bag';

  return (
    <div
      className="atelier-perspective w-full"
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
    >
      <div
        className="relative atelier-preview-stage-bg border border-[#CBB69D] rounded-2xl aspect-[4/5] flex items-center justify-center overflow-hidden shadow-xl transition-transform duration-300 ease-out"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${pointerTilt.rx}deg) rotateY(${cameraYaw + pointerTilt.ry}deg)`,
        }}
      >
        {/* Boutique Room Background */}
        <img
          src={backdropUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-50 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#FAF6EE]/65 via-transparent to-[#1C1917]/38 pointer-events-none"
        />

        {/* Top Measurement Bar */}
        <div
          className="absolute top-3 left-3 right-3 z-30 flex items-center justify-between gap-2 text-[11px] bg-[#FAF6EE]/92 backdrop-blur-sm border border-[#CBB69D] rounded-md px-3 py-1.5 shadow-sm"
          style={{ transform: 'translateZ(26px)' }}
        >
          <span className="font-semibold text-[#171717] truncate">{chestEase}</span>
          <span className="text-[#524941] font-mono shrink-0">{shoulderNote}</span>
        </div>

        {/* Custom Uploaded Photo Layer */}
        {customPhoto && (
          <img
            src={customPhoto}
            alt="Your uploaded portrait"
            className="absolute inset-0 z-10 w-full h-full object-cover"
          />
        )}

        {/* 3D Sculpted Dress-Form + Tailored Garment Layer */}
        <svg
          viewBox="0 0 360 460"
          className="relative z-20 w-full h-full max-w-[360px] pointer-events-none select-none"
          style={{
            transform: customPhoto
              ? `translateZ(38px) translateY(${photoOverlayOffsetY}px) scale(${photoOverlayScale})`
              : 'translateZ(22px)',
            transition: 'transform 220ms ease-out',
          }}
          aria-label={`${product.name} ${fitLabel} fit preview on ${avatarLabel} frame`}
        >
          <defs>
            <linearGradient id={bodyGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#D9C3A8" />
              <stop offset="35%" stopColor="#EFE3D3" />
              <stop offset="70%" stopColor="#E6D5BF" />
              <stop offset="100%" stopColor="#CBB092" />
            </linearGradient>

            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={lightSide} />
              <stop offset="55%" stopColor={baseColor} />
              <stop offset="100%" stopColor={darkSide} />
            </linearGradient>

            <pattern id={weaveId} width="6" height="6" patternUnits="userSpaceOnUse">
              <path d="M 0 3 L 6 3 M 3 0 L 3 6" stroke={detailLine} strokeWidth="0.45" opacity="0.35" />
            </pattern>

            <filter id="atelier-mirror-shadow" x="-15%" y="-10%" width="130%" height="125%">
              <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#1C1917" floodOpacity="0.18" />
            </filter>
          </defs>

          {/* Floor Stand Shadow */}
          {!customPhoto && (
            <g opacity="0.85">
              <ellipse cx={cx} cy="422" rx="68" ry="10" fill="#1C1917" opacity="0.16" />
              <rect x={cx - 2.5} y={hipY + 12} width="5" height={422 - (hipY + 12)} fill="#8F684C" opacity="0.28" />
            </g>
          )}

          {/* Sculpted Anatomical Atelier Figure (hidden when customPhoto is active) */}
          {!customPhoto && (
            <g filter="url(#atelier-mirror-shadow)">
              {/* Sculpted Head & Neck */}
              <circle
                cx={cx}
                cy={headCy}
                r={headR}
                fill={`url(#${bodyGradId})`}
                stroke="#8F684C"
                strokeWidth="1.2"
              />
              <path
                d={`M ${cx - 8} ${headCy + headR - 2} L ${cx - 10} ${torsoTop + 2} Q ${cx} ${torsoTop + 8} ${cx + 10} ${torsoTop + 2} L ${cx + 8} ${headCy + headR - 2} Z`}
                fill={`url(#${bodyGradId})`}
                stroke="#8F684C"
                strokeWidth="1.1"
              />

              {/* Left & Right Arms */}
              <path
                d={`M ${shL + 2} ${shoulderY} C ${shL - 12} ${shoulderY + 10}, ${shL - 18} ${waistY - 12}, ${shL - 19} ${wristY} L ${shL - 19 + armThickness} ${wristY + 3} C ${shL - 10 + armThickness} ${waistY - 8}, ${shL + 2} ${torsoTop + 34}, ${shL + 9} ${torsoTop + 24} Z`}
                fill={`url(#${bodyGradId})`}
                stroke="#8F684C"
                strokeWidth="1.1"
              />
              <path
                d={`M ${shR - 2} ${shoulderY} C ${shR + 12} ${shoulderY + 10}, ${shR + 18} ${waistY - 12}, ${shR + 19} ${wristY} L ${shR + 19 - armThickness} ${wristY + 3} C ${shR + 10 - armThickness} ${waistY - 8}, ${shR - 2} ${torsoTop + 34}, ${shR - 9} ${torsoTop + 24} Z`}
                fill={`url(#${bodyGradId})`}
                stroke="#8F684C"
                strokeWidth="1.1"
              />

              {/* Sculpted Legs */}
              <path
                d={`M ${hiL + 4} ${hipY - 4} L ${cx - 4} ${hipY + 8} L ${cx - 12} ${legEndY} Q ${cx - 22} ${legEndY + 6} ${cx - 30} ${legEndY} L ${hiL + 6} ${hipY + 42} Z`}
                fill={`url(#${bodyGradId})`}
                stroke="#8F684C"
                strokeWidth="1.1"
              />
              <path
                d={`M ${cx + 4} ${hipY + 8} L ${hiR - 4} ${hipY - 4} L ${hiR - 6} ${hipY + 42} L ${cx + 30} ${legEndY} Q ${cx + 22} ${legEndY + 6} ${cx + 12} ${legEndY} Z`}
                fill={`url(#${bodyGradId})`}
                stroke="#8F684C"
                strokeWidth="1.1"
              />

              {/* Sculpted Torso */}
              <path
                d={`M ${cx - 10} ${torsoTop}
                    Q ${shL + 10} ${torsoTop + 2} ${shL} ${shoulderY + 4}
                    C ${chL - 4} ${torsoTop + 42}, ${waL + 2} ${waistY - 22}, ${waL} ${waistY}
                    C ${waL - 2} ${waistY + 18}, ${hiL} ${hipY - 16}, ${hiL + 2} ${hipY}
                    Q ${cx} ${hipY + 12} ${hiR - 2} ${hipY}
                    C ${hiR} ${hipY - 16}, ${waR + 2} ${waistY + 18}, ${waR} ${waistY}
                    C ${waR - 2} ${waistY - 22}, ${chR + 4} ${torsoTop + 42}, ${shR} ${shoulderY + 4}
                    Q ${shR - 10} ${torsoTop + 2} ${cx + 10} ${torsoTop} Z`}
                fill={`url(#${bodyGradId})`}
                stroke="#8F684C"
                strokeWidth="1.3"
              />
              {/* Tailor Center Seam & Bust/Shoulder Line */}
              <line x1={cx} y1={torsoTop + 8} x2={cx} y2={hipY + 4} stroke="#8F684C" strokeWidth="0.7" strokeDasharray="3 3" opacity="0.55" />
              <line x1={chL + 6} y1={torsoTop + 40} x2={chR - 6} y2={torsoTop + 40} stroke="#8F684C" strokeWidth="0.6" opacity="0.35" />

              {/* Neutral Atelier Base Top when previewing lower-body-only garments (skirts/trousers/jeans) */}
              {isLowerBodyOnly && (
                <path
                  d={`M ${cx - 11} ${torsoTop + 2} L ${shL + 1} ${shoulderY + 4} L ${shL - 12} ${torsoTop + 48} L ${shL + 4} ${torsoTop + 52} L ${chL} ${torsoTop + 46} L ${waL + 1} ${waistY + 4} L ${waR - 1} ${waistY + 4} L ${chR} ${torsoTop + 46} L ${shR - 4} ${torsoTop + 52} L ${shR + 12} ${torsoTop + 48} L ${shR - 1} ${shoulderY + 4} L ${cx + 11} ${torsoTop + 2} Z`}
                  fill="#FAF6EE"
                  stroke="#9C765A"
                  strokeWidth="1.1"
                />
              )}

              {/* Neutral Atelier Base Outfit when previewing footwear or bags */}
              {isFootwearOrBag && (
                <g opacity="0.88">
                  <path
                    d={`M ${cx - 11} ${torsoTop + 2} L ${shL} ${shoulderY + 4} L ${shL - 14} ${wristY - 12} L ${shL - 1} ${wristY - 10} L ${chL} ${torsoTop + 48} L ${waL} ${waistY + 4} L ${waR} ${waistY + 4} L ${chR} ${torsoTop + 48} L ${shR + 1} ${wristY - 10} L ${shR + 14} ${wristY - 12} L ${shR} ${shoulderY + 4} L ${cx + 11} ${torsoTop + 2} Z`}
                    fill="#F3ECE1"
                    stroke="#A6937D"
                    strokeWidth="1"
                  />
                  <path
                    d={`M ${waL - 1} ${waistY + 4} L ${waR + 1} ${waistY + 4} L ${hiR + 2} ${hipY} L ${cx + 32} ${legEndY - 12} L ${cx + 11} ${legEndY - 12} L ${cx} ${hipY + 18} L ${cx - 11} ${legEndY - 12} L ${cx - 32} ${legEndY - 12} L ${hiL - 2} ${hipY} Z`}
                    fill="#E5D9C7"
                    stroke="#A6937D"
                    strokeWidth="1"
                  />
                </g>
              )}
            </g>
          )}

          {/* ==================== TAILORED GARMENT OVERLAY ==================== */}
          <g
            opacity={garmentOpacity}
            filter="url(#atelier-mirror-shadow)"
            className="transition-all duration-300"
          >
            {/* COATS / TRENCH / BLAZERS / BANDHGALA / JACKETS */}
            {(cut === 'coat' || cut === 'trench' || cut === 'blazer' || cut === 'blazershorts' || cut === 'bandhgala') && (() => {
              const hemY = cut === 'coat' || cut === 'trench' ? legEndY - 46 : cut === 'blazer' || cut === 'blazershorts' ? hipY + 14 : hipY + 26;
              const flare = cut === 'trench' || cut === 'coat' ? 14 : 5;
              return (
                <g>
                  <path
                    d={`M ${cx - 14} ${torsoTop - 2}
                        L ${gShL} ${shoulderY + 2}
                        L ${gShL - 20 - sleeveEase} ${wristY + 4}
                        L ${gShL - 5} ${wristY + 8}
                        L ${gChL + 6} ${torsoTop + 56}
                        L ${gWaL} ${waistY}
                        L ${gHiL - flare} ${hemY}
                        L ${gHiR + flare} ${hemY}
                        L ${gWaR} ${waistY}
                        L ${gChR - 6} ${torsoTop + 56}
                        L ${gShR + 5} ${wristY + 8}
                        L ${gShR + 20 + sleeveEase} ${wristY + 4}
                        L ${gShR} ${shoulderY + 2}
                        L ${cx + 14} ${torsoTop - 2}
                        Q ${cx} ${torsoTop + 10} ${cx - 14} ${torsoTop - 2} Z`}
                    fill={`url(#${gradId})`}
                    stroke={garmentStroke}
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  {viewMode === 'tailored' && (
                    <path
                      d={`M ${cx - 14} ${torsoTop - 2} L ${gShL} ${shoulderY + 2} L ${gShL - 20 - sleeveEase} ${wristY + 4} L ${gShL - 5} ${wristY + 8} L ${gChL + 6} ${torsoTop + 56} L ${gWaL} ${waistY} L ${gHiL - flare} ${hemY} L ${gHiR + flare} ${hemY} L ${gWaR} ${waistY} L ${gChR - 6} ${torsoTop + 56} L ${gShR + 5} ${wristY + 8} L ${gShR + 20 + sleeveEase} ${wristY + 4} L ${gShR} ${shoulderY + 2} L ${cx + 14} ${torsoTop - 2} Z`}
                      fill={`url(#${weaveId})`}
                    />
                  )}
                  {/* Lapels / Mandarin Collar */}
                  {cut === 'bandhgala' ? (
                    <rect x={cx - 15} y={torsoTop - 8} width="30" height="9" rx="2" fill={baseColor} stroke={garmentStroke} strokeWidth="1.2" />
                  ) : (
                    <>
                      <path d={`M ${cx - 14} ${torsoTop} L ${cx} ${torsoTop + 54} L ${cx + 14} ${torsoTop}`} fill="none" stroke={detailLine} strokeWidth="1.5" />
                      <path d={`M ${cx - 14} ${torsoTop} L ${cx - 24} ${torsoTop + 32} L ${cx - 8} ${torsoTop + 40}`} fill="none" stroke={detailLine} strokeWidth="1.2" />
                      <path d={`M ${cx + 14} ${torsoTop} L ${cx + 24} ${torsoTop + 32} L ${cx + 8} ${torsoTop + 40}`} fill="none" stroke={detailLine} strokeWidth="1.2" />
                    </>
                  )}
                  <line x1={cx} y1={cut === 'bandhgala' ? torsoTop + 2 : torsoTop + 54} x2={cx} y2={hemY} stroke={detailLine} strokeWidth="1.2" />
                  {/* Trench Belt or Patch Pockets */}
                  {cut === 'trench' ? (
                    <rect x={gWaL - 1} y={waistY - 5} width={gWaR - gWaL + 2} height="8" rx="1.5" fill={darkSide} stroke={detailLine} strokeWidth="1.1" />
                  ) : (
                    <>
                      <rect x={gChL + 10} y={torsoTop + 56} width="16" height="18" rx="1.5" fill="none" stroke={detailLine} strokeWidth="1.1" />
                      <rect x={gChR - 26} y={torsoTop + 56} width="16" height="18" rx="1.5" fill="none" stroke={detailLine} strokeWidth="1.1" />
                    </>
                  )}
                  {/* Shorts pairing for Blazer & Shorts */}
                  {cut === 'blazershorts' && (
                    <path
                      d={`M ${gHiL + 2} ${hemY} L ${gHiR - 2} ${hemY} L ${gHiR + 4} ${hipY + 64} L ${cx + 8} ${hipY + 64} L ${cx} ${hipY + 24} L ${cx - 8} ${hipY + 64} L ${gHiL - 4} ${hipY + 64} Z`}
                      fill={lightSide}
                      stroke={garmentStroke}
                      strokeWidth="1.4"
                    />
                  )}
                </g>
              );
            })()}

            {/* KNITWEAR / SHIRTS / KURTAS / HOODIES / TEES */}
            {(cut === 'sweater' || cut === 'turtleneck' || cut === 'hoodie' || cut === 'shirt' || cut === 'kurta' || cut === 'tee' || cut === 'shirtpalazzo') && (() => {
              const hemY = cut === 'kurta' ? hipY + 46 : hipY + 6;
              const isShortSleeve = cut === 'tee';
              return (
                <g>
                  <path
                    d={
                      isShortSleeve
                        ? `M ${cx - 14} ${torsoTop}
                           L ${gShL} ${shoulderY + 3}
                           L ${gShL - 18 - sleeveEase} ${torsoTop + 50}
                           L ${gShL - 2} ${torsoTop + 58}
                           L ${gChL + 2} ${torsoTop + 44}
                           L ${gWaL} ${waistY}
                           L ${gHiL} ${hemY}
                           L ${gHiR} ${hemY}
                           L ${gWaR} ${waistY}
                           L ${gChR - 2} ${torsoTop + 44}
                           L ${gShR + 2} ${torsoTop + 58}
                           L ${gShR + 18 + sleeveEase} ${torsoTop + 50}
                           L ${gShR} ${shoulderY + 3}
                           L ${cx + 14} ${torsoTop}
                           Q ${cx} ${torsoTop + 18} ${cx - 14} ${torsoTop} Z`
                        : `M ${cx - 14} ${torsoTop}
                           L ${gShL} ${shoulderY + 3}
                           L ${gShL - 20 - sleeveEase} ${wristY}
                           L ${gShL - 5} ${wristY + 4}
                           L ${gChL + 4} ${torsoTop + 52}
                           L ${gWaL} ${waistY}
                           L ${gHiL} ${hemY}
                           L ${gHiR} ${hemY}
                           L ${gWaR} ${waistY}
                           L ${gChR - 4} ${torsoTop + 52}
                           L ${gShR + 5} ${wristY + 4}
                           L ${gShR + 20 + sleeveEase} ${wristY}
                           L ${gShR} ${shoulderY + 3}
                           L ${cx + 14} ${torsoTop}
                           Q ${cx} ${torsoTop + 14} ${cx - 14} ${torsoTop} Z`
                    }
                    fill={`url(#${gradId})`}
                    stroke={garmentStroke}
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                  {cut === 'turtleneck' && (
                    <rect x={cx - 14} y={torsoTop - 16} width="28" height="18" rx="3" fill={baseColor} stroke={garmentStroke} strokeWidth="1.3" />
                  )}
                  {cut === 'hoodie' && (
                    <>
                      <path d={`M ${cx - 18} ${torsoTop + 2} Q ${cx} ${torsoTop - 20} ${cx + 18} ${torsoTop + 2}`} fill="none" stroke={garmentStroke} strokeWidth="1.6" />
                      <line x1={cx - 6} y1={torsoTop + 12} x2={cx - 8} y2={torsoTop + 42} stroke={detailLine} strokeWidth="1.4" />
                      <line x1={cx + 6} y1={torsoTop + 12} x2={cx + 8} y2={torsoTop + 42} stroke={detailLine} strokeWidth="1.4" />
                    </>
                  )}
                  {(cut === 'shirt' || cut === 'kurta' || cut === 'shirtpalazzo') && (
                    <>
                      <path d={`M ${cx - 14} ${torsoTop} L ${cx} ${torsoTop + 18} L ${cx + 14} ${torsoTop}`} fill="none" stroke={detailLine} strokeWidth="1.3" />
                      <line x1={cx} y1={torsoTop + 16} x2={cx} y2={cut === 'kurta' ? torsoTop + 82 : hemY} stroke={detailLine} strokeWidth="1.1" />
                    </>
                  )}
                  {cut === 'shirtpalazzo' && (
                    <path
                      d={`M ${gWaL} ${waistY + 2} L ${gWaR} ${waistY + 2} L ${cx + 52 + easePx * 0.4} ${legEndY - 8} L ${cx + 10} ${legEndY - 8} L ${cx} ${hipY + 18} L ${cx - 10} ${legEndY - 8} L ${cx - 52 - easePx * 0.4} ${legEndY - 8} Z`}
                      fill="#4A3B32"
                      stroke="#171717"
                      strokeWidth="1.4"
                    />
                  )}
                </g>
              );
            })()}

            {/* SUITS (Two-Piece Tailored Suit) */}
            {cut === 'suit' && (
              <g>
                {/* Tailored Suit Trousers */}
                <path
                  d={`M ${gWaL + 2} ${waistY + 8} L ${gWaR - 2} ${waistY + 8} L ${gHiR} ${hipY + 8} L ${cx + 38 + easePx * 0.35} ${legEndY - 10} L ${cx + 11} ${legEndY - 10} L ${cx} ${hipY + 22} L ${cx - 11} ${legEndY - 10} L ${cx - 38 - easePx * 0.35} ${legEndY - 10} L ${gHiL} ${hipY + 8} Z`}
                  fill={darkSide}
                  stroke={garmentStroke}
                  strokeWidth="1.4"
                />
                {/* Tailored Jacket */}
                <path
                  d={`M ${cx - 14} ${torsoTop - 2} L ${gShL} ${shoulderY + 2} L ${gShL - 20 - sleeveEase} ${wristY + 4} L ${gShL - 5} ${wristY + 8} L ${gChL + 6} ${torsoTop + 56} L ${gWaL} ${waistY} L ${gHiL} ${hipY + 10} L ${gHiR} ${hipY + 10} L ${gWaR} ${waistY} L ${gChR - 6} ${torsoTop + 56} L ${gShR + 5} ${wristY + 8} L ${gShR + 20 + sleeveEase} ${wristY + 4} L ${gShR} ${shoulderY + 2} L ${cx + 14} ${torsoTop - 2} Z`}
                  fill={`url(#${gradId})`}
                  stroke={garmentStroke}
                  strokeWidth="1.5"
                />
                <path d={`M ${cx - 14} ${torsoTop} L ${cx} ${torsoTop + 52} L ${cx + 14} ${torsoTop}`} fill="none" stroke={detailLine} strokeWidth="1.5" />
                <line x1={cx} y1={torsoTop + 52} x2={cx} y2={hipY + 10} stroke={detailLine} strokeWidth="1.2" />
              </g>
            )}

            {/* DRESSES */}
            {cut === 'dress' && (
              <g>
                <path
                  d={`M ${cx - 15} ${torsoTop + 2}
                      L ${gShL + 2} ${shoulderY + 4}
                      L ${gShL - 12 - sleeveEase * 0.5} ${torsoTop + 62}
                      L ${gChL} ${torsoTop + 48}
                      L ${gWaL} ${waistY}
                      C ${gWaL - 10} ${hipY + 20}, ${cx - 56 - easePx * 0.6} ${legEndY - 62}, ${cx - 58 - easePx * 0.6} ${legEndY - 46}
                      Q ${cx} ${legEndY - 38} ${cx + 58 + easePx * 0.6} ${legEndY - 46}
                      C ${cx + 56 + easePx * 0.6} ${legEndY - 62}, ${gWaR + 10} ${hipY + 20}, ${gWaR} ${waistY}
                      L ${gChR} ${torsoTop + 48}
                      L ${gShR + 12 + sleeveEase * 0.5} ${torsoTop + 62}
                      L ${gShR - 2} ${shoulderY + 4}
                      L ${cx + 15} ${torsoTop + 2}
                      Q ${cx} ${torsoTop + 20} ${cx - 15} ${torsoTop + 2} Z`}
                  fill={`url(#${gradId})`}
                  stroke={garmentStroke}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path d={`M ${gWaL} ${waistY} Q ${cx} ${waistY + 6} ${gWaR} ${waistY}`} fill="none" stroke={detailLine} strokeWidth="1.6" />
                <path d={`M ${cx - 22} ${waistY + 12} L ${cx - 34} ${legEndY - 52} M ${cx + 22} ${waistY + 12} L ${cx + 34} ${legEndY - 52}`} fill="none" stroke={detailLine} strokeWidth="1" opacity="0.7" />
              </g>
            )}

            {/* SKIRTS */}
            {cut === 'skirt' && (
              <g>
                <path
                  d={`M ${gWaL} ${waistY}
                      L ${gWaR} ${waistY}
                      C ${gHiR + 10} ${hipY + 14}, ${cx + 56 + easePx * 0.6} ${legEndY - 62}, ${cx + 58 + easePx * 0.6} ${legEndY - 48}
                      Q ${cx} ${legEndY - 40} ${cx - 58 - easePx * 0.6} ${legEndY - 48}
                      C ${cx - 56 - easePx * 0.6} ${legEndY - 62}, ${gHiL - 10} ${hipY + 14}, ${gWaL} ${waistY} Z`}
                  fill={`url(#${gradId})`}
                  stroke={garmentStroke}
                  strokeWidth="1.5"
                />
                <path d={`M ${gWaL} ${waistY + 10} Q ${cx} ${waistY + 14} ${gWaR} ${waistY + 10}`} fill="none" stroke={detailLine} strokeWidth="1.3" />
                {[-32, -16, 0, 16, 32].map((dx) => (
                  <line
                    key={dx}
                    x1={cx + dx * 0.65}
                    y1={waistY + 12}
                    x2={cx + dx * 1.25}
                    y2={legEndY - 48}
                    stroke={detailLine}
                    strokeWidth="0.9"
                    opacity="0.72"
                  />
                ))}
              </g>
            )}

            {/* TROUSERS & DENIM */}
            {(cut === 'trousers' || cut === 'jeans') && (
              <g>
                <path
                  d={`M ${gWaL} ${waistY}
                      L ${gWaR} ${waistY}
                      L ${gHiR + 2} ${hipY}
                      L ${cx + 38 + easePx * 0.45} ${legEndY - 10}
                      L ${cx + 10} ${legEndY - 10}
                      L ${cx} ${hipY + 20}
                      L ${cx - 10} ${legEndY - 10}
                      L ${cx - 38 - easePx * 0.45} ${legEndY - 10}
                      L ${gHiL - 2} ${hipY} Z`}
                  fill={`url(#${gradId})`}
                  stroke={garmentStroke}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <line x1={gWaL + 2} y1={waistY + 11} x2={gWaR - 2} y2={waistY + 11} stroke={detailLine} strokeWidth="1.3" />
                <line x1={cx - 18} y1={waistY + 14} x2={cx - 24} y2={legEndY - 18} stroke={detailLine} strokeWidth="1" opacity="0.65" />
                <line x1={cx + 18} y1={waistY + 14} x2={cx + 24} y2={legEndY - 18} stroke={detailLine} strokeWidth="1" opacity="0.65" />
              </g>
            )}

            {/* FOOTWEAR */}
            {cut === 'boots' && (
              <g>
                <path
                  d={`M ${cx - 32} ${legEndY - 26} L ${cx - 12} ${legEndY - 26} L ${cx - 10} ${legEndY + 6} L ${cx - 42} ${legEndY + 6} Q ${cx - 44} ${legEndY - 6} ${cx - 32} ${legEndY - 26} Z`}
                  fill={`url(#${gradId})`}
                  stroke={garmentStroke}
                  strokeWidth="1.5"
                />
                <path
                  d={`M ${cx + 12} ${legEndY - 26} L ${cx + 32} ${legEndY - 26} Q ${cx + 44} ${legEndY - 6} ${cx + 42} ${legEndY + 6} L ${cx + 10} ${legEndY + 6} Z`}
                  fill={`url(#${gradId})`}
                  stroke={garmentStroke}
                  strokeWidth="1.5"
                />
              </g>
            )}

            {/* ACCESSORIES / BAGS */}
            {cut === 'bag' && (
              <g>
                <path
                  d={`M ${shL + 10} ${torsoTop + 8} Q ${cx + 6} ${waistY - 4} ${hiR + 10} ${hipY - 4}`}
                  fill="none"
                  stroke={garmentStroke}
                  strokeWidth="2.8"
                />
                <rect
                  x={hiR - 6}
                  y={hipY - 6}
                  width="46"
                  height="48"
                  rx="6"
                  fill={`url(#${gradId})`}
                  stroke={garmentStroke}
                  strokeWidth="1.5"
                />
                <line x1={hiR - 6} y1={hipY + 12} x2={hiR + 40} y2={hipY + 12} stroke={detailLine} strokeWidth="1.3" />
              </g>
            )}
          </g>

          {/* Animated Tailor Fit Ease Vector Lines & Callout Badge */}
          {!isFootwearOrBag && !isLowerBodyOnly && (
            <g className="animate-atelier-halo" style={{ transformOrigin: `${cx}px ${waistY}px` }}>
              {/* Animated Garment Ease Perimeter */}
              <path
                d={`M ${gShL - 4} ${shoulderY - 2}
                    L ${gChL - 4} ${torsoTop + 52}
                    L ${gWaL - 4} ${waistY}
                    L ${gHiL - 4} ${hipY + 8}
                    L ${gHiR + 4} ${hipY + 8}
                    L ${gWaR + 4} ${waistY}
                    L ${gChR + 4} ${torsoTop + 52}
                    L ${gShR + 4} ${shoulderY - 2}`}
                fill="none"
                stroke="#9C765A"
                strokeWidth="1.4"
                strokeDasharray="4 4"
                opacity="0.85"
              />
              {/* Shoulder Drop Arrow */}
              <line x1={shR} y1={shoulderY - 12} x2={gShR} y2={shoulderY - 12} stroke="#1C1917" strokeWidth="1.3" />
              <circle cx={shR} cy={shoulderY - 12} r="2.2" fill="#9C765A" />
              <circle cx={gShR} cy={shoulderY - 12} r="2.2" fill="#1C1917" />
            </g>
          )}
        </svg>

        {/* Bottom Summary Bar */}
        <div
          className="absolute bottom-3 left-3 right-3 z-30 bg-[#FAF6EE]/92 backdrop-blur-sm border border-[#CBB69D] rounded-md px-3 py-2 flex items-center justify-between gap-3 text-xs shadow-sm"
          style={{ transform: 'translateZ(26px)' }}
        >
          <span className="font-medium text-[#171717] truncate">
            {avatarLabel} · {fitLabel} Drape
          </span>
          <span className="font-mono tabular-nums text-[#8F684C] font-semibold shrink-0">
            Est. Size {recommendedSize}
          </span>
        </div>
      </div>
    </div>
  );
}
