import { Heart, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { FREE_SHIPPING_THRESHOLD_INR, formatInr } from '../lib/format.ts';

export function CartDrawer() {
  const {
    cartOpen,
    setCartOpen,
    cartItems,
    cartSubtotal,
    updateCartQty,
    removeFromCart,
    toggleWishlist,
    wishlistIds,
    navigate,
    showToast,
  } = useStore();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!cartOpen) return null;

  const freeShippingRemaining = Math.max(0, FREE_SHIPPING_THRESHOLD_INR - cartSubtotal);

  const handleQty = async (id: string, nextQty: number) => {
    setBusyId(id);
    try {
      await updateCartQty(id, nextQty);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update quantity.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveToWishlist = async (itemId: string, productId: string) => {
    setBusyId(itemId);
    try {
      if (!wishlistIds.has(productId)) {
        await toggleWishlist(productId);
      }
      await removeFromCart(itemId);
      showToast('Moved piece to your Wishlist.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to move item.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#171717]/40 backdrop-blur-[1px]"
        onClick={() => setCartOpen(false)}
      />
      <aside className="relative z-10 w-full max-w-md bg-[#FAF6EE] h-full flex flex-col border-l border-[#D8C7B2] shadow-2xl">
        <div className="px-6 py-5 border-b border-[#E9DDCD] flex items-center justify-between">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#171717]">Shopping Bag</h2>
            <p className="text-xs text-[#777777] mt-0.5 tabular-nums">
              {freeShippingRemaining === 0
                ? 'Complimentary express delivery unlocked'
                : `Add ${formatInr(freeShippingRemaining)} more for complimentary delivery`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close shopping bag"
            onClick={() => setCartOpen(false)}
            className="p-2 text-[#777777] hover:text-[#171717] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#E9DDCD]/70">
          {cartItems.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="w-10 h-10 text-[#E9DDCD] mx-auto" />
              <p className="mt-4 font-serif text-xl text-[#171717]">Your bag is currently empty</p>
              <p className="mt-1 text-sm text-[#777777] max-w-xs mx-auto">
                Explore our tailored collections or ask the StyleSense AI Stylist for outfit picks.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/shop');
                }}
                className="mt-6 px-5 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            cartItems.map((item) => (
              <div key={item.id} className="py-4 flex gap-4">
                {item.productImage ? (
                  <img
                    src={item.productImage}
                    alt={item.productName}
                    referrerPolicy="no-referrer"
                    className="w-20 h-24 object-cover bg-[#FAF7F2] border border-[#E9DDCD] rounded-md shrink-0 cursor-pointer"
                    onClick={() => {
                      setCartOpen(false);
                      navigate(`/product/${item.productSlug}`);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate(`/product/${item.productSlug}`);
                    }}
                    className="w-20 h-24 bg-[#FAF7F2] border border-[#E9DDCD] rounded-md shrink-0 flex flex-col items-center justify-center p-1.5 text-center cursor-pointer"
                  >
                    <span
                      className="w-4 h-4 border border-[#9C765A]"
                      style={{ backgroundColor: item.colorHex }}
                    />
                    <span className="mt-1 text-[10px] font-mono text-[#777777] leading-tight line-clamp-2">
                      {item.color}
                    </span>
                  </button>
                )}
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#171717] truncate">
                        {item.productName}
                      </h3>
                      <button
                        type="button"
                        aria-label={`Remove ${item.productName}`}
                        onClick={() => removeFromCart(item.id)}
                        className="text-[#777777] hover:text-rose-800 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-[#777777] mt-0.5">
                      Size {item.size} · {item.color}
                    </p>
                    {item.availableStock < item.quantity && (
                      <p className="text-xs text-rose-800 font-medium mt-1">
                        Only {item.availableStock} left in stock
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="inline-flex items-center border border-[#E9DDCD] rounded-md">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleQty(item.id, item.quantity - 1)}
                        className="px-2.5 py-1 text-[#333333] hover:bg-[#FAF7F2] disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-3 py-1 text-xs font-mono tabular-nums text-[#171717]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busyId === item.id || item.quantity >= item.availableStock}
                        onClick={() => handleQty(item.id, item.quantity + 1)}
                        className="px-2.5 py-1 text-[#333333] hover:bg-[#FAF7F2] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="font-mono tabular-nums text-sm font-semibold text-[#171717]">
                      {formatInr(item.unitPrice * item.quantity)}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleMoveToWishlist(item.id, item.productId)}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] text-[#9C765A] hover:underline w-fit cursor-pointer"
                  >
                    <Heart className="w-3 h-3" />
                    <span>Move to Wishlist</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {cartItems.length > 0 && (
          <div className="p-6 border-t border-[#E9DDCD] bg-[#FAF7F2] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#777777]">Subtotal</span>
              <span className="font-mono tabular-nums font-semibold text-[#171717]">
                {formatInr(cartSubtotal)}
              </span>
            </div>
            <p className="text-xs text-[#777777]">
              Coupons (WELCOME10, STYLE15) & shipping calculated at checkout.
            </p>
            <button
              type="button"
              onClick={() => {
                setCartOpen(false);
                navigate('/checkout');
              }}
              className="w-full py-3 text-xs font-semibold tracking-wide bg-[#171717] text-white hover:bg-[#333333] rounded-md transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
            <button
              type="button"
              onClick={() => {
                setCartOpen(false);
                navigate('/shop');
              }}
              className="w-full py-2 text-xs font-medium text-[#171717] hover:text-[#9C765A] cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
