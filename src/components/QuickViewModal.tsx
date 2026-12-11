import { useState } from 'react';
import { Eye, Heart, ShoppingBag, Star, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatInr } from '../lib/format.ts';
import type { Product } from '../types/store.ts';
import { ProductVisual } from './ProductVisual.tsx';

interface QuickViewModalProps {
  product: Product;
  onClose: () => void;
}

export function QuickViewModal({ product, onClose }: QuickViewModalProps) {
  const { addToCart, navigate, wishlistIds, toggleWishlist, showToast } = useStore();
  const firstInStock = product.variants.find((v) => v.stock > 0)?.size || product.variants[0]?.size || 'M';
  const [selectedSize, setSelectedSize] = useState(firstInStock);
  const [busy, setBusy] = useState(false);

  const selectedVariant = product.variants.find((v) => v.size === selectedSize);
  const selectedStock = selectedVariant?.stock ?? 0;
  const saved = wishlistIds.has(product.id);

  const handleAdd = async () => {
    if (selectedStock === 0) return;
    setBusy(true);
    try {
      await addToCart(product.id, selectedSize, 1);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add item.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-[#171717]/50 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-3xl bg-white border border-[#E9DDCD] rounded-xl shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
        <button
          type="button"
          aria-label="Close quick view"
          onClick={onClose}
          className="absolute top-3 right-3 z-20 p-2 bg-white/90 border border-[#E9DDCD] rounded-full text-[#333333] hover:text-[#171717] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="aspect-[4/5] bg-[#FAF7F2]">
          <ProductVisual
            src={product.images[0]}
            alt={product.name}
            silhouette={product.silhouette}
            colorHex={product.colorHex}
            colorName={product.color}
            className="w-full h-full"
          />
        </div>

        <div className="p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#9C765A] font-medium">
              {product.department} · {product.brand} · {product.category}
            </div>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-[#171717] leading-tight">
              {product.name}
            </h2>
            <div className="mt-2 flex items-center gap-3 text-xs text-[#777777]">
              <span className="inline-flex items-center gap-1 text-[#171717] font-medium tabular-nums">
                <Star className="w-3.5 h-3.5 fill-[#9C765A] text-[#9C765A]" />
                {product.ratingAvg.toFixed(1)} ({product.reviewCount})
              </span>
              <span>·</span>
              <span className="capitalize">{product.fitType} fit</span>
              <span>·</span>
              <span>{product.color}</span>
            </div>

            <div className="mt-4 flex items-baseline gap-2.5 font-mono tabular-nums">
              <span className="text-2xl font-semibold text-[#171717]">
                {formatInr(product.effectivePrice)}
              </span>
              {product.discountPercent > 0 && (
                <>
                  <span className="text-sm text-[#777777] line-through">
                    {formatInr(product.price)}
                  </span>
                  <span className="text-xs font-semibold text-[#9C765A]">
                    Save {product.discountPercent}%
                  </span>
                </>
              )}
            </div>

            <p className="mt-3 text-xs text-[#777777] leading-relaxed line-clamp-3">
              {product.description}
            </p>

            <div className="mt-5">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-[#171717]">Select Size</span>
                <span className="text-[#777777] tabular-nums">
                  {selectedStock > 0 ? `${selectedStock} available` : 'Out of stock'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const active = selectedSize === v.size;
                  const out = v.stock === 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={out}
                      onClick={() => setSelectedSize(v.size)}
                      className={`min-w-[44px] px-3 py-2 text-xs font-mono border rounded-md transition-colors ${
                        out
                          ? 'border-[#E9DDCD] text-[#777777]/50 bg-[#FAF7F2] line-through cursor-not-allowed'
                          : active
                            ? 'border-[#171717] bg-[#171717] text-white cursor-pointer'
                            : 'border-[#E9DDCD] text-[#171717] hover:border-[#9C765A] cursor-pointer'
                      }`}
                    >
                      {v.size}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[#E9DDCD]">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy || selectedStock === 0}
                onClick={handleAdd}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md disabled:opacity-40 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>{selectedStock === 0 ? 'Out of Stock' : busy ? 'Adding...' : 'Add to Bag'}</span>
              </button>
              <button
                type="button"
                aria-label="Toggle wishlist"
                onClick={() => toggleWishlist(product.id)}
                className={`px-3 py-2.5 border rounded-md transition-colors cursor-pointer ${
                  saved
                    ? 'border-[#9C765A] bg-[#FAF7F2] text-[#9C765A]'
                    : 'border-[#E9DDCD] text-[#333333] hover:border-[#171717]'
                }`}
              >
                <Heart className={`w-4 h-4 ${saved ? 'fill-[#9C765A]' : ''}`} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/product/${product.slug}`);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[#171717] hover:text-[#9C765A] cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View Full Details, Size Finder & AI Outfit Look</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
