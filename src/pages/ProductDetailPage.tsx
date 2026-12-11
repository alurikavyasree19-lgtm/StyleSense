import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Heart, Minus, Plus, Ruler, Shirt, Sparkles, Star, Truck } from 'lucide-react';
import { api } from '../lib/api.ts';
import { FREE_SHIPPING_THRESHOLD_INR, formatInr } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';
import { GarmentSchematic, ProductVisual } from '../components/ProductVisual.tsx';
import { SizeRecommenderModal } from '../components/SizeRecommenderModal.tsx';
import type { OutfitSuggestionResult, Product, Review } from '../types/store.ts';

const OCCASIONS = [
  'Office',
  'Birthday Party',
  'Wedding',
  'Interview',
  'Casual Outing',
  'College',
  'Festival',
  'Date Night',
  'Travel',
];

export function ProductDetailPage({ idOrSlug }: { idOrSlug: string }) {
  const { navigate, addToCart, addBatchToCart, user, wishlistIds, toggleWishlist, showToast } =
    useStore();
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [galleryTab, setGalleryTab] = useState<'photo' | 'schematic'>('photo');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);

  const [sizeModalOpen, setSizeModalOpen] = useState(false);
  const [recommendedBadge, setRecommendedBadge] = useState<string | null>(null);

  const [occasion, setOccasion] = useState('Office');
  const [outfit, setOutfit] = useState<OutfitSuggestionResult | null>(null);
  const [outfitLoading, setOutfitLoading] = useState(false);
  const [outfitError, setOutfitError] = useState<string | null>(null);
  const [outfitSizes, setOutfitSizes] = useState<Record<string, string>>({});
  const [addingAll, setAddingAll] = useState(false);

  const [revRating, setRevRating] = useState(5);
  const [revFit, setRevFit] = useState<'runs_small' | 'true_to_size' | 'runs_large'>('true_to_size');
  const [revComment, setRevComment] = useState('');
  const [revBusy, setRevBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setOutfit(null);
    setRecommendedBadge(null);
    setQuantity(1);
    api
      .getProduct(idOrSlug)
      .then(async (res) => {
        setProduct(res.product);
        const firstAvailable = res.product.variants.find((v) => v.stock > 0) || res.product.variants[0];
        setSelectedSize(firstAvailable ? firstAvailable.size : 'M');
        const revRes = await api.getReviews(res.product.id).catch(() => ({ reviews: [] }));
        setReviews(revRes.reviews);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Product not found.'))
      .finally(() => setLoading(false));
  }, [idOrSlug]);

  const handleFetchOutfit = async (refresh = false) => {
    if (!product) return;
    setOutfitLoading(true);
    setOutfitError(null);
    try {
      const res = await api.suggestOutfit(product.id, occasion, refresh);
      setOutfit(res.outfit);
      const initialSizes: Record<string, string> = {};
      res.outfit.items.forEach((item) => {
        initialSizes[item.product.id] = item.defaultSize;
      });
      setOutfitSizes(initialSizes);
    } catch (err) {
      setOutfitError(err instanceof Error ? err.message : 'Could not generate outfit suggestion.');
    } finally {
      setOutfitLoading(false);
    }
  };

  const handleAddSingle = async (goCheckout = false) => {
    if (!product || !selectedSize) return;
    setAdding(true);
    try {
      await addToCart(product.id, selectedSize, quantity, !goCheckout);
      if (goCheckout && user) {
        navigate('/checkout');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add item.', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleAddAllOutfit = async () => {
    if (!outfit) return;
    setAddingAll(true);
    try {
      const entries = outfit.items.map((item) => ({
        productId: item.product.id,
        size: outfitSizes[item.product.id] || item.defaultSize,
        quantity: 1,
      }));
      await addBatchToCart(entries);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add outfit items.', 'error');
    } finally {
      setAddingAll(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    if (!user) {
      showToast('Please sign in to submit a review.', 'error');
      navigate('/login');
      return;
    }
    setRevBusy(true);
    try {
      const res = await api.postReview(product.id, {
        rating: revRating,
        fitFeedback: revFit,
        comment: revComment,
      });
      setReviews((prev) => [res.review, ...prev]);
      setRevComment('');
      showToast('Thank you! Your review has been published.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit review.', 'error');
    } finally {
      setRevBusy(false);
    }
  };

  if (loading) {
    return (
      <main className="w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-96 bg-[#FAF7F2] animate-pulse border border-[#E9DDCD] rounded-xl" />
      </main>
    );
  }

  if (error || !product) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold text-[#171717]">Piece Unavailable</h1>
        <p className="mt-2 text-sm text-[#777777]">{error || 'This product could not be located.'}</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-5 py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer"
        >
          Back to Catalog
        </button>
      </main>
    );
  }

  const activeVariant = product.variants.find((v) => v.size === selectedSize);
  const selectedOutOfStock = !activeVariant || activeVariant.stock === 0;
  const maxQty = activeVariant ? Math.min(10, activeVariant.stock) : 1;
  const isWishlisted = wishlistIds.has(product.id);

  return (
    <main className="w-full px-4 sm:px-6 lg:px-8 py-8">
      <button
        type="button"
        onClick={() => navigate('/shop')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#777777] hover:text-[#171717] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Catalog</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Gallery */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
          <div className="aspect-[4/3] w-full border border-[#E9DDCD] rounded-xl bg-[#FAF7F2] overflow-hidden">
            {galleryTab === 'photo' ? (
              <ProductVisual
                src={product.images[0]}
                alt={product.name}
                silhouette={product.silhouette}
                colorHex={product.colorHex}
                colorName={product.color}
                className="w-full h-full"
              />
            ) : (
              <GarmentSchematic
                silhouette={product.silhouette}
                colorHex={product.colorHex}
                colorName={product.color}
                className="w-full h-full"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 max-w-xs">
            <button
              type="button"
              onClick={() => setGalleryTab('photo')}
              className={`px-3 py-2 text-xs font-medium border rounded-md cursor-pointer ${
                galleryTab === 'photo'
                  ? 'border-[#171717] bg-[#171717] text-white'
                  : 'border-[#E9DDCD] bg-white text-[#333333]'
              }`}
            >
              Studio View
            </button>
            <button
              type="button"
              onClick={() => setGalleryTab('schematic')}
              className={`px-3 py-2 text-xs font-medium border rounded-md cursor-pointer ${
                galleryTab === 'schematic'
                  ? 'border-[#171717] bg-[#171717] text-white'
                  : 'border-[#E9DDCD] bg-white text-[#333333]'
              }`}
            >
              Atelier Cut Spec
            </button>
          </div>
        </div>

        {/* Purchase Details */}
        <div className="lg:col-span-5 bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
              {product.department} · {product.brand} · {product.category}
            </span>
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 border rounded-md cursor-pointer ${
                isWishlisted
                  ? 'border-[#9C765A] bg-[#FAF7F2] text-[#9C765A]'
                  : 'border-[#E9DDCD] text-[#777777] hover:text-[#171717]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-[#9C765A]' : ''}`} />
              <span>{isWishlisted ? 'Saved' : 'Wishlist'}</span>
            </button>
          </div>

          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#171717] leading-tight">
            {product.name}
          </h1>

          <div className="mt-3 flex items-center justify-between">
            <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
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
            <div className="text-xs text-[#777777] tabular-nums">
              {product.ratingAvg.toFixed(1)} ★ ({product.reviewCount} reviews)
            </div>
          </div>

          <p className="mt-4 text-sm text-[#333333] leading-relaxed">{product.description}</p>

          <div className="mt-5 pt-4 border-t border-[#E9DDCD]/70 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#777777]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-3 border border-[#E9DDCD] rounded-xs"
                style={{ backgroundColor: product.colorHex }}
              />
              Color: <strong className="text-[#171717]">{product.color}</strong>
            </span>
            <span>
              Fit: <strong className="text-[#171717] capitalize">{product.fitType}</strong>
            </span>
            <span>Tags: {product.tags.join(' · ')}</span>
          </div>

          {/* Size Selection + Find My Size */}
          <div className="mt-6 pt-5 border-t border-[#E9DDCD]/70">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
                Select Size
              </span>
              <button
                type="button"
                onClick={() => setSizeModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9C765A] hover:underline cursor-pointer"
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>Find My Size (AI)</span>
              </button>
            </div>

            {recommendedBadge && (
              <div className="mt-2 px-3 py-2 bg-[#FAF7F2] border border-[#E9DDCD] rounded-md text-xs text-[#171717] flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#9C765A] shrink-0" />
                <span>
                  Recommended for your profile: <strong>Size {recommendedBadge}</strong>
                </span>
              </div>
            )}

            <div className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2">
              {product.variants.map((v) => {
                const isSelected = selectedSize === v.size;
                const soldOut = v.stock === 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedSize(v.size);
                      setQuantity(1);
                    }}
                    className={`py-2.5 text-xs font-semibold border rounded-md transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#171717] text-white border-[#171717]'
                        : soldOut
                          ? 'bg-[#FAF7F2] text-[#777777]/60 border-[#E9DDCD] line-through'
                          : 'bg-white text-[#171717] border-[#E9DDCD] hover:border-[#9C765A]'
                    }`}
                  >
                    {v.size}
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex items-center justify-between text-xs font-mono tabular-nums text-[#777777]">
              <span>
                {activeVariant
                  ? activeVariant.stock === 0
                    ? `Size ${activeVariant.size} is currently out of stock.`
                    : activeVariant.stock <= 2
                      ? `Only ${activeVariant.stock} left (${activeVariant.sku})`
                      : `${activeVariant.stock} in stock · SKU ${activeVariant.sku}`
                  : 'Select a size'}
              </span>
            </div>

            {/* Quantity Stepper */}
            {!selectedOutOfStock && (
              <div className="mt-4 flex items-center gap-3">
                <span className="text-xs font-medium text-[#333333]">Quantity</span>
                <div className="inline-flex items-center border border-[#E9DDCD] rounded-md">
                  <button
                    type="button"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="px-3 py-1.5 text-[#333333] hover:bg-[#FAF7F2] disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-4 py-1.5 text-xs font-mono tabular-nums font-semibold text-[#171717]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={quantity >= maxQty}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="px-3 py-1.5 text-[#333333] hover:bg-[#FAF7F2] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="mt-6 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={selectedOutOfStock || adding}
                  onClick={() => handleAddSingle(false)}
                  className="py-3 px-4 text-xs font-semibold uppercase tracking-wider bg-[#171717] text-white hover:bg-[#333333] rounded-md disabled:bg-[#E9DDCD] disabled:text-[#777777] transition-colors cursor-pointer"
                >
                  {selectedOutOfStock
                    ? 'Out of Stock'
                    : adding
                      ? 'Adding...'
                      : `Add to Bag · ${formatInr(product.effectivePrice * quantity)}`}
                </button>
                <button
                  type="button"
                  disabled={selectedOutOfStock || adding}
                  onClick={() => handleAddSingle(true)}
                  className="py-3 px-4 text-xs font-semibold uppercase tracking-wider bg-[#9C765A] text-white hover:bg-[#846249] rounded-md disabled:opacity-40 transition-colors cursor-pointer"
                >
                  Buy Now
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/style-preview/${product.id}`)}
                className="w-full py-2.5 text-xs font-semibold border border-[#E9DDCD] rounded-md text-[#171717] hover:border-[#9C765A] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Shirt className="w-4 h-4 text-[#9C765A]" />
                <span>Preview on Avatar in Style Preview</span>
              </button>
            </div>

            <div className="mt-5 p-3 bg-[#FAF7F2] border border-[#E9DDCD] rounded-md flex items-center gap-2.5 text-xs text-[#777777]">
              <Truck className="w-4 h-4 text-[#9C765A] shrink-0" />
              <span>
                Free delivery across India on orders above{' '}
                <strong className="text-[#171717]">{formatInr(FREE_SHIPPING_THRESHOLD_INR)}</strong> ·
                7-day easy size exchange.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Complete the Look (AI Outfit Suggestions) */}
      <section className="mt-14 bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E9DDCD]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Complete the Look</span>
            </div>
            <h2 className="mt-1 font-serif text-3xl font-semibold text-[#171717]">
              Matching In-Stock Outfit Curated by Occasion
            </h2>
            <p className="mt-1 text-sm text-[#777777]">
              Select your occasion to pair this item with 3–4 matching in-stock pieces from the store.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select styling occasion"
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              className="px-3.5 py-2.5 text-xs font-medium border border-[#E9DDCD] rounded-md bg-white focus:outline-none focus:border-[#171717]"
            >
              {OCCASIONS.map((occ) => (
                <option key={occ} value={occ}>
                  {occ}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={outfitLoading}
              onClick={() => handleFetchOutfit(Boolean(outfit))}
              className="px-5 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md disabled:opacity-50 cursor-pointer"
            >
              {outfitLoading ? 'Styling Outfit...' : outfit ? 'Refresh Outfit' : 'Suggest Outfit'}
            </button>
          </div>
        </div>

        {outfitError && (
          <div className="mt-6 p-4 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-900">
            {outfitError}
          </div>
        )}

        {!outfit && !outfitLoading && (
          <div className="py-10 text-center text-sm text-[#777777]">
            Choose an occasion above (e.g. Office, Wedding, Birthday Party, Festival) and click{' '}
            <strong className="text-[#171717]">Suggest Outfit</strong>.
          </div>
        )}

        {outfitLoading && (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-64 bg-[#FAF7F2] animate-pulse border border-[#E9DDCD] rounded-xl" />
            ))}
          </div>
        )}

        {outfit && !outfitLoading && (
          <div className="mt-6">
            <div className="p-4 bg-[#FAF7F2] border border-[#E9DDCD] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-sm text-[#333333] leading-relaxed">{outfit.stylistNote}</p>
              <button
                type="button"
                disabled={addingAll}
                onClick={handleAddAllOutfit}
                className="px-5 py-2.5 text-xs font-semibold bg-[#9C765A] text-white hover:bg-[#846249] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                {addingAll ? 'Adding...' : `Add All ${outfit.items.length} to Cart`}
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {outfit.items.map((item) => {
                const inStockSizes = item.product.variants.filter((v) => v.stock > 0);
                return (
                  <div
                    key={item.product.id}
                    className="border border-[#E9DDCD] rounded-xl overflow-hidden bg-white flex flex-col justify-between"
                  >
                    <div>
                      <div
                        className="aspect-[4/3] bg-[#FAF7F2] cursor-pointer"
                        onClick={() => navigate(`/product/${item.product.slug}`)}
                      >
                        <ProductVisual
                          src={item.product.images[0]}
                          alt={item.product.name}
                          silhouette={item.product.silhouette}
                          colorHex={item.product.colorHex}
                          colorName={item.product.color}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="p-4">
                        <div className="text-[11px] uppercase tracking-wider text-[#9C765A] font-semibold">
                          {item.roleInOutfit}
                        </div>
                        <h3
                          onClick={() => navigate(`/product/${item.product.slug}`)}
                          className="mt-1 text-sm font-semibold text-[#171717] hover:underline cursor-pointer"
                        >
                          {item.product.name}
                        </h3>
                        <p className="mt-1.5 text-xs text-[#777777] leading-relaxed">
                          {item.stylingReason}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-2 border-t border-[#E9DDCD]/60 flex items-center justify-between gap-2">
                      <span className="font-mono tabular-nums text-sm font-semibold text-[#171717]">
                        {formatInr(item.product.effectivePrice)}
                      </span>
                      <select
                        aria-label={`Size for ${item.product.name}`}
                        value={outfitSizes[item.product.id] || item.defaultSize}
                        onChange={(e) =>
                          setOutfitSizes((prev) => ({ ...prev, [item.product.id]: e.target.value }))
                        }
                        className="px-2 py-1 text-xs border border-[#E9DDCD] rounded bg-white font-mono"
                      >
                        {inStockSizes.map((v) => (
                          <option key={v.id} value={v.size}>
                            {v.size} ({v.stock})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Customer Reviews */}
      <section className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8">
          <h2 className="font-serif text-2xl font-semibold text-[#171717]">
            Customer Reviews & Fit Notes
          </h2>
          {reviews.length === 0 ? (
            <p className="mt-4 text-sm text-[#777777]">
              No reviews yet. Be the first to share your fit feedback.
            </p>
          ) : (
            <div className="mt-6 divide-y divide-[#E9DDCD]/60">
              {reviews.map((rev) => (
                <div key={rev.id} className="py-4">
                  <div className="flex items-center justify-between text-xs text-[#777777]">
                    <span className="font-semibold text-[#171717]">{rev.userName}</span>
                    <span>
                      {rev.fitFeedback.replace(/_/g, ' ')} ·{' '}
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-0.5 text-[#9C765A]">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${
                          i < rev.rating ? 'fill-[#9C765A] text-[#9C765A]' : 'text-[#E9DDCD]'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-sm text-[#333333] leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8">
          <h3 className="font-serif text-2xl font-semibold text-[#171717]">Write a Review</h3>
          <form onSubmit={handleReviewSubmit} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Rating</label>
              <select
                value={revRating}
                onChange={(e) => setRevRating(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md bg-white"
              >
                <option value={5}>5 Stars — Exceptional</option>
                <option value={4}>4 Stars — Very Good</option>
                <option value={3}>3 Stars — Average</option>
                <option value={2}>2 Stars — Below Expectations</option>
                <option value={1}>1 Star — Poor</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">How did it fit?</label>
              <select
                value={revFit}
                onChange={(e) =>
                  setRevFit(e.target.value as 'runs_small' | 'true_to_size' | 'runs_large')
                }
                className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md bg-white"
              >
                <option value="runs_small">Runs Small</option>
                <option value="true_to_size">True to Size</option>
                <option value="runs_large">Runs Large</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Comment</label>
              <textarea
                rows={3}
                required
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="Share notes on fabric, drape, and sizing..."
                className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md focus:outline-none focus:border-[#171717]"
              />
            </div>
            <button
              type="submit"
              disabled={revBusy}
              className="w-full py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer"
            >
              {revBusy ? 'Publishing...' : 'Publish Review'}
            </button>
          </form>
        </div>
      </section>

      {sizeModalOpen && (
        <SizeRecommenderModal
          product={product}
          onClose={() => setSizeModalOpen(false)}
          onApplySize={(size) => {
            setSelectedSize(size);
            setRecommendedBadge(size);
            setSizeModalOpen(false);
          }}
        />
      )}
    </main>
  );
}
