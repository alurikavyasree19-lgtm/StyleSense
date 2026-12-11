import { useState } from 'react';
import { Eye, Heart } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatInr } from '../lib/format.ts';
import type { Product } from '../types/store.ts';
import { ProductVisual } from './ProductVisual.tsx';
import { QuickViewModal } from './QuickViewModal.tsx';

export function ProductCard({ product }: { product: Product }) {
  const { navigate, wishlistIds, toggleWishlist } = useStore();
  const [quickViewOpen, setQuickViewOpen] = useState(false);

  const isSoldOut = product.totalStock === 0;
  const lowStock = !isSoldOut && product.totalStock <= 4;
  const saved = wishlistIds.has(product.id);
  const availableSizes = product.variants.filter((v) => v.stock > 0).map((v) => v.size);

  return (
    <>
      <article
        onClick={() => navigate(`/product/${product.slug}`)}
        className="atelier-3d-card group cursor-pointer flex flex-col bg-[#FAF6EE]/92 backdrop-blur-sm border border-[#D8C7B2] rounded-xl overflow-hidden hover:border-[#9C765A]"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EAE0D0]">
          <ProductVisual
            src={product.images[0]}
            alt={product.name}
            silhouette={product.silhouette}
            colorHex={product.colorHex}
            colorName={product.color}
            className="w-full h-full group-hover:scale-[1.03]"
          />

          {(isSoldOut || product.discountPercent > 0 || lowStock) && (
            <div className="absolute top-3 left-3 bg-[#FAF6EE]/95 px-2.5 py-1 text-[11px] font-medium tracking-wide text-[#171717] border border-[#D8C7B2] rounded">
              {isSoldOut
                ? 'Out of Stock'
                : product.discountPercent > 0
                  ? `${product.discountPercent}% Off`
                  : 'Low Stock'}
            </div>
          )}

          <div className="absolute top-3 right-3 flex items-center gap-1.5">
            <button
              type="button"
              aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'}
              onClick={(e) => {
                e.stopPropagation();
                toggleWishlist(product.id);
              }}
              className="p-2 bg-[#FAF6EE]/95 border border-[#D8C7B2] rounded-full text-[#171717] hover:border-[#9C765A] transition-colors cursor-pointer"
            >
              <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-[#9C765A] text-[#9C765A]' : ''}`} />
            </button>
            <button
              type="button"
              aria-label={`Quick view ${product.name}`}
              onClick={(e) => {
                e.stopPropagation();
                setQuickViewOpen(true);
              }}
              className="p-2 bg-[#FAF6EE]/95 border border-[#D8C7B2] rounded-full text-[#171717] hover:border-[#9C765A] transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-4 flex flex-col flex-1 justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#8F684C] font-semibold">
              {product.department} · {product.category}
            </div>
            <h3 className="mt-1 text-base font-semibold text-[#171717] leading-snug line-clamp-1">
              {product.name}
            </h3>
            <div className="mt-1 text-xs text-[#6B625A] flex items-center gap-1.5">
              <span>{product.color}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{product.fitType}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{product.ratingAvg.toFixed(1)} ★</span>
            </div>
            {availableSizes.length > 0 && (
              <div className="mt-1.5 text-[11px] text-[#6B625A] font-mono truncate">
                Sizes: {availableSizes.join(', ')}
              </div>
            )}
          </div>

          <div className="pt-2.5 border-t border-[#D8C7B2]/80 flex items-center justify-between">
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-[15px] font-semibold text-[#171717]">
                {formatInr(product.effectivePrice)}
              </span>
              {product.discountPercent > 0 && (
                <span className="text-xs text-[#6B625A] line-through">
                  {formatInr(product.price)}
                </span>
              )}
            </div>
            <span className="text-xs font-semibold text-[#8F684C] group-hover:underline">
              Explore
            </span>
          </div>
        </div>
      </article>

      {quickViewOpen && (
        <QuickViewModal product={product} onClose={() => setQuickViewOpen(false)} />
      )}
    </>
  );
}
