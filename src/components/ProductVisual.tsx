import { useState } from 'react';
import type { SilhouetteType } from '../types/store.ts';

interface GarmentSchematicProps {
  silhouette: SilhouetteType;
  colorHex: string;
  colorName: string;
  alt?: string;
  fitScale?: number;
  compact?: boolean;
  transparentBg?: boolean;
  className?: string;
}

function getGarmentVariant(silhouette: SilhouetteType, alt = ''): string {
  const lower = alt.toLowerCase();
  if (silhouette === 'coat') {
    if (lower.includes('trench')) return 'trench';
    if (lower.includes('wrap')) return 'wrapcoat';
    return 'overcoat';
  }
  if (silhouette === 'blazer') {
    if (lower.includes('overshirt')) return 'overshirt';
    if (lower.includes('cropped') || lower.includes('box')) return 'boxjacket';
    return 'blazer';
  }
  if (silhouette === 'sweater') {
    if (lower.includes('turtleneck') || lower.includes('mock')) return 'turtleneck';
    return 'crewneck';
  }
  if (silhouette === 'shirt') {
    if (lower.includes('tee')) return 'tee';
    if (lower.includes('blouse')) return 'blouse';
    if (lower.includes('mandarin')) return 'mandarin';
    return 'shirt';
  }
  if (silhouette === 'trousers') {
    if (lower.includes('skirt')) return 'skirt';
    if (lower.includes('lounge') || lower.includes('drawstring')) return 'lounge';
    return 'trousers';
  }
  if (silhouette === 'jeans') return 'jeans';
  if (silhouette === 'dress') {
    if (lower.includes('shirt dress')) return 'shirtdress';
    if (lower.includes('asymmetric')) return 'asymmetric';
    return 'dress';
  }
  if (silhouette === 'suit') return 'suit';
  if (silhouette === 'boots') {
    if (lower.includes('sneaker') || lower.includes('court')) return 'sneaker';
    if (lower.includes('derby')) return 'derby';
    if (lower.includes('loafer')) return 'loafer';
    return 'boots';
  }
  if (silhouette === 'bag') {
    if (lower.includes('crescent') || lower.includes('saddle')) return 'saddlebag';
    return 'bag';
  }
  return silhouette;
}

export function GarmentSchematic({
  silhouette,
  colorHex,
  colorName,
  alt = '',
  fitScale = 1,
  compact = false,
  transparentBg = false,
  className = '',
}: GarmentSchematicProps) {
  const isLight =
    colorHex === '#FFFFFF' ||
    colorHex === '#F8FAFC' ||
    colorHex === '#F1F5F9' ||
    colorHex === '#E2E8F0' ||
    colorHex === '#CBD5E1';
  const stroke = isLight ? '#475569' : '#1E293B';
  const detailStroke = isLight ? '#94A3B8' : 'rgba(255,255,255,0.42)';
  const fill = colorHex;
  const variant = getGarmentVariant(silhouette, alt);

  return (
    <div
      className={`relative flex flex-col items-center justify-center select-none ${
        transparentBg ? 'bg-transparent' : 'bg-gradient-to-b from-[#F8F6F2] to-[#ECE8E1]'
      } ${compact ? 'p-1' : 'p-4'} ${className}`}
    >
      <svg
        viewBox="0 0 220 240"
        className={`w-full h-full transition-transform duration-200 ${
          compact ? '' : 'max-w-[210px] max-h-[210px]'
        }`}
        style={{ transform: `scaleX(${fitScale})` }}
        aria-label={alt || `${silhouette} atelier plate in ${colorName}`}
      >
        <defs>
          <filter id="atelier-shadow" x="-10%" y="-10%" width="120%" height="125%">
            <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#0F172A" floodOpacity="0.12" />
          </filter>
        </defs>

        <g filter="url(#atelier-shadow)">
          {(variant === 'trench' || variant === 'wrapcoat' || variant === 'overcoat') && (
            <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
              <path d="M72 30 L148 30 L178 64 L192 154 L168 158 L156 88 L158 212 L62 212 L64 88 L52 158 L28 154 L42 64 Z" />
              <path d="M88 30 L110 74 L132 30" fill="none" stroke={detailStroke} strokeWidth="1.5" />
              <path d="M88 30 L74 58 L98 66" fill="none" stroke={detailStroke} strokeWidth="1.2" />
              <path d="M132 30 L146 58 L122 66" fill="none" stroke={detailStroke} strokeWidth="1.2" />
              <line x1="110" y1="74" x2="110" y2="212" stroke={detailStroke} strokeWidth="1.2" />
              {(variant === 'trench' || variant === 'wrapcoat') && (
                <>
                  <rect x="63" y="114" width="94" height="8" rx="1.5" fill={fill} stroke={detailStroke} strokeWidth="1.3" />
                  <path d="M104 122 L96 154 M116 122 L124 150" stroke={detailStroke} strokeWidth="2.4" strokeLinecap="round" />
                </>
              )}
              {variant === 'trench' && (
                <>
                  <circle cx="96" cy="84" r="2.2" fill={detailStroke} stroke="none" />
                  <circle cx="124" cy="84" r="2.2" fill={detailStroke} stroke="none" />
                  <circle cx="96" cy="100" r="2.2" fill={detailStroke} stroke="none" />
                  <circle cx="124" cy="100" r="2.2" fill={detailStroke} stroke="none" />
                </>
              )}
            </g>
          )}

          {(variant === 'blazer' || variant === 'boxjacket' || variant === 'overshirt') && (
            <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
              <path
                d={
                  variant === 'boxjacket'
                    ? 'M72 42 L148 42 L176 70 L188 142 L166 146 L154 88 L154 166 L66 166 L66 88 L54 146 L32 142 L44 70 Z'
                    : 'M72 34 L148 34 L176 66 L190 150 L166 154 L154 88 L154 190 L66 190 L66 88 L54 154 L30 150 L44 66 Z'
                }
              />
              {variant === 'overshirt' ? (
                <>
                  <path d="M88 34 L110 52 L132 34" fill="none" stroke={detailStroke} strokeWidth="1.4" />
                  <line x1="110" y1="52" x2="110" y2="190" stroke={detailStroke} strokeWidth="1.2" />
                  <rect x="76" y="78" width="24" height="26" fill="none" stroke={detailStroke} strokeWidth="1.2" />
                  <rect x="120" y="78" width="24" height="26" fill="none" stroke={detailStroke} strokeWidth="1.2" />
                </>
              ) : (
                <>
                  <path d="M90 34 L110 82 L130 34" fill="none" stroke={detailStroke} strokeWidth="1.5" />
                  <line x1="110" y1="82" x2="110" y2={variant === 'boxjacket' ? 166 : 190} stroke={detailStroke} strokeWidth="1.2" />
                  <line x1="124" y1="68" x2="142" y2="68" stroke={detailStroke} strokeWidth="1.4" />
                </>
              )}
            </g>
          )}

          {(variant === 'turtleneck' || variant === 'crewneck') && (
            <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
              <path d="M76 42 L144 42 L178 70 L190 150 L166 154 L154 88 L154 192 L66 192 L66 88 L54 154 L30 150 L42 70 Z" />
              {variant === 'turtleneck' ? (
                <rect x="92" y="24" width="36" height="20" rx="2" fill={fill} stroke={stroke} strokeWidth="1.6" />
              ) : (
                <path d="M88 42 Q110 60 132 42" fill="none" stroke={detailStroke} strokeWidth="1.8" />
              )}
              <line x1="66" y1="180" x2="154" y2="180" stroke={detailStroke} strokeWidth="1.4" />
              <line x1="80" y1="42" x2="66" y2="88" stroke={detailStroke} strokeWidth="1" strokeDasharray="3 2" />
              <line x1="140" y1="42" x2="154" y2="88" stroke={detailStroke} strokeWidth="1" strokeDasharray="3 2" />
            </g>
          )}

          {(variant === 'shirt' || variant === 'blouse' || variant === 'mandarin' || variant === 'tee') && (
            <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
              {variant === 'tee' ? (
                <>
                  <path d="M74 42 L146 42 L186 78 L166 102 L152 88 L152 192 L68 192 L68 88 L54 102 L34 78 Z" />
                  <path d="M88 42 Q110 58 132 42" fill="none" stroke={detailStroke} strokeWidth="1.8" />
                </>
              ) : (
                <>
                  <path d="M76 38 L144 38 L178 68 L190 150 L166 154 L154 88 L154 192 L66 192 L66 88 L54 154 L30 150 L42 68 Z" />
                  {variant === 'mandarin' ? (
                    <rect x="93" y="30" width="34" height="10" rx="2" fill={fill} stroke={stroke} strokeWidth="1.4" />
                  ) : (
                    <path d="M88 38 L110 58 L132 38" fill="none" stroke={detailStroke} strokeWidth="1.5" />
                  )}
                  <line x1="110" y1="54" x2="110" y2="192" stroke={detailStroke} strokeWidth="1.2" />
                  <circle cx="110" cy="74" r="1.8" fill={detailStroke} stroke="none" />
                  <circle cx="110" cy="98" r="1.8" fill={detailStroke} stroke="none" />
                  <circle cx="110" cy="122" r="1.8" fill={detailStroke} stroke="none" />
                </>
              )}
            </g>
          )}

          {(variant === 'trousers' || variant === 'lounge' || variant === 'jeans') && (
            <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
              <path d="M72 36 L148 36 L158 208 L122 208 L110 102 L98 208 L62 208 Z" />
              <line x1="72" y1="50" x2="148" y2="50" stroke={detailStroke} strokeWidth="1.5" />
              {variant === 'lounge' ? (
                <path d="M104 46 Q100 66 96 76 M116 46 Q120 66 124 76" fill="none" stroke={detailStroke} strokeWidth="1.5" />
              ) : variant === 'jeans' ? (
                <>
                  <path d="M74 52 Q84 72 96 72" fill="none" stroke={detailStroke} strokeWidth="1.2" />
                  <path d="M146 52 Q136 72 124 72" fill="none" stroke={detailStroke} strokeWidth="1.2" />
                  <line x1="63" y1="192" x2="99" y2="192" stroke={detailStroke} strokeWidth="1.5" />
                  <line x1="121" y1="192" x2="157" y2="192" stroke={detailStroke} strokeWidth="1.5" />
                </>
              ) : (
                <>
                  <line x1="90" y1="52" x2="82" y2="194" stroke={detailStroke} strokeWidth="1.1" />
                  <line x1="130" y1="52" x2="138" y2="194" stroke={detailStroke} strokeWidth="1.1" />
                </>
              )}
            </g>
          )}

          {variant === 'skirt' && (
            <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
              <path d="M78 36 L142 36 L166 208 L54 208 Z" />
              <line x1="78" y1="48" x2="142" y2="48" stroke={detailStroke} strokeWidth="1.5" />
              <path d="M96 50 L88 204 M124 50 L132 204" fill="none" stroke={detailStroke} strokeWidth="1" />
            </g>
          )}

          {(variant === 'dress' || variant === 'shirtdress' || variant === 'asymmetric') && (
            <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
              <path
                d={
                  variant === 'asymmetric'
                    ? 'M82 40 L142 52 L152 98 L166 210 L54 210 L76 96 Z'
                    : 'M84 34 L136 34 L160 66 L172 138 L152 142 L142 84 L138 106 L166 210 L54 210 L82 106 L78 84 L68 142 L48 138 L60 66 Z'
                }
              />
              {variant === 'shirtdress' && (
                <line x1="110" y1="44" x2="110" y2="210" stroke={detailStroke} strokeWidth="1.2" />
              )}
              <line x1="78" y1="106" x2="142" y2="106" stroke={detailStroke} strokeWidth="1.6" />
            </g>
          )}

          {variant === 'suit' && (
            <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
              <path d="M74 26 L146 26 L174 56 L184 128 L162 132 L152 74 L152 142 L68 142 L68 74 L58 132 L36 128 L46 56 Z" />
              <path d="M92 26 L110 72 L128 26" fill="none" stroke={detailStroke} strokeWidth="1.4" />
              <path d="M72 146 L148 146 L154 214 L120 214 L110 166 L100 214 L66 214 Z" />
            </g>
          )}

          {(variant === 'boots' || variant === 'derby' || variant === 'loafer' || variant === 'sneaker') && (
            <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
              {variant === 'boots' ? (
                <>
                  <path d="M62 56 L112 56 L114 146 L164 164 Q176 170 172 184 L56 184 Z" />
                  <rect x="74" y="76" width="22" height="44" rx="8" fill={stroke} stroke="none" opacity="0.45" />
                </>
              ) : variant === 'sneaker' ? (
                <>
                  <path d="M44 128 L88 122 L116 146 L178 160 Q188 166 184 182 L42 182 Z" />
                  <rect x="42" y="172" width="142" height="12" rx="3" fill={isLight ? '#E2E8F0' : '#FFFFFF'} stroke={stroke} strokeWidth="1.4" />
                  <path d="M96 132 L126 148" stroke={detailStroke} strokeWidth="2.2" strokeDasharray="3 3" />
                </>
              ) : (
                <>
                  <path d="M46 132 L92 124 L118 148 L174 162 Q186 168 182 184 L44 184 Z" />
                  {variant === 'loafer' ? (
                    <rect x="92" y="138" width="28" height="10" rx="2" fill={detailStroke} stroke="none" />
                  ) : (
                    <path d="M96 134 L128 152" stroke={detailStroke} strokeWidth="2.2" strokeDasharray="3 3" />
                  )}
                </>
              )}
              <line x1="46" y1="176" x2="180" y2="176" stroke={detailStroke} strokeWidth="1.8" />
            </g>
          )}

          {(variant === 'bag' || variant === 'saddlebag') && (
            <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
              {variant === 'saddlebag' ? (
                <>
                  <path d="M58 106 C58 34 162 34 162 106" fill="none" stroke={stroke} strokeWidth="3.2" />
                  <path d="M46 106 L174 106 C174 176 144 198 110 198 C76 198 46 176 46 106 Z" />
                  <path d="M52 126 Q110 154 168 126" fill="none" stroke={detailStroke} strokeWidth="1.5" />
                </>
              ) : (
                <>
                  <path d="M84 86 C84 44 136 44 136 86" fill="none" stroke={stroke} strokeWidth="3.2" />
                  <polygon points="56,86 164,86 172,192 48,192" />
                  <rect x="103" y="86" width="14" height="32" rx="2" fill={stroke} stroke={detailStroke} strokeWidth="1.2" />
                </>
              )}
            </g>
          )}
        </g>
      </svg>

      {!compact && (
        <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-600 font-mono">
          <span
            className="inline-block w-2.5 h-2.5 border border-slate-400"
            style={{ backgroundColor: colorHex }}
          />
          <span>{colorName} · Atelier Plate</span>
        </div>
      )}
    </div>
  );
}

interface ProductVisualProps {
  src?: string;
  alt: string;
  silhouette: SilhouetteType;
  colorHex: string;
  colorName: string;
  compact?: boolean;
  className?: string;
}

export function ProductVisual({
  src,
  alt,
  silhouette,
  colorHex,
  colorName,
  compact = false,
  className = '',
}: ProductVisualProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <GarmentSchematic
        silhouette={silhouette}
        colorHex={colorHex}
        colorName={colorName}
        alt={alt}
        compact={compact}
        className={className}
      />
    );
  }

  return (
    <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300"
      />
      {!compact && (
        <span
          title={`Color: ${colorName}`}
          className="absolute bottom-3 right-3 w-3.5 h-3.5 border border-white/80 shadow-sm"
          style={{ backgroundColor: colorHex }}
        />
      )}
    </div>
  );
}
