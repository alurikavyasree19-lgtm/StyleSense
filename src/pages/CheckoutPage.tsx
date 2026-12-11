import { useEffect, useState } from 'react';
import { AlertCircle, Banknote, CheckCircle2, CreditCard, ShoppingBag, Tag } from 'lucide-react';
import { api } from '../lib/api.ts';
import { FREE_SHIPPING_THRESHOLD_INR, formatInr, STANDARD_SHIPPING_FEE_INR } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';
import type { CouponRecord, Order, PaymentMethod } from '../types/store.ts';

export function CheckoutPage() {
  const { user, cartItems, cartSubtotal, refreshCart, navigate, showToast } = useStore();

  const [shippingName, setShippingName] = useState(user?.name || '');
  const [shippingPhone, setShippingPhone] = useState(user?.phone || '+91 98765 43210');
  const [shippingEmail, setShippingEmail] = useState(user?.email || '');
  const [shippingAddress, setShippingAddress] = useState(user?.address || '42 Indiranagar 100 Feet Rd');
  const [shippingCity, setShippingCity] = useState(user?.city || 'Bengaluru');
  const [shippingState, setShippingState] = useState(user?.state || 'Karnataka');
  const [shippingPostal, setShippingPostal] = useState(user?.postalCode || '560038');

  const [codEnabled, setCodEnabled] = useState(true);
  const [freeThreshold, setFreeThreshold] = useState(FREE_SHIPPING_THRESHOLD_INR);
  const [standardFee, setStandardFee] = useState(STANDARD_SHIPPING_FEE_INR);

  useEffect(() => {
    api
      .getCheckoutSettings()
      .then((s) => {
        setCodEnabled(s.codEnabled);
        setFreeThreshold(s.freeShippingThreshold);
        setStandardFee(s.standardShippingFee);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!user) return;
    if (user.name) setShippingName(user.name);
    if (user.phone) setShippingPhone(user.phone);
    if (user.email) setShippingEmail(user.email);
    if (user.address) setShippingAddress(user.address);
    if (user.city) setShippingCity(user.city);
    if (user.state) setShippingState(user.state);
    if (user.postalCode) setShippingPostal(user.postalCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<(CouponRecord & { discountAmount: number }) | null>(
    null,
  );
  const [couponError, setCouponError] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('razorpay_test');
  const [cardPreset, setCardPreset] = useState<'succeed' | 'fail'>('succeed');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  if (!user) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl my-12">
        <h1 className="font-serif text-3xl font-semibold text-[#171717]">Sign in to Checkout</h1>
        <p className="mt-2 text-sm text-[#777777]">
          Please sign in to verify inventory, apply promotional codes, and track your order.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-6 px-6 py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer"
        >
          Go to Sign In
        </button>
      </main>
    );
  }

  if (confirmedOrder) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-8">
          <div className="flex items-center gap-3 text-emerald-800">
            <CheckCircle2 className="w-6 h-6" />
            <span className="text-xs font-semibold uppercase tracking-wider">Order Confirmation</span>
          </div>
          <h1 className="mt-3 font-serif text-4xl font-semibold text-[#171717]">
            Your Order Has Been Placed Successfully!
          </h1>
          <p className="mt-2 text-sm text-[#777777]">
            Order ID <strong className="text-[#171717] font-mono">#{confirmedOrder.orderNumber}</strong> ·{' '}
            Payment Status:{' '}
            <strong className="uppercase text-[#171717]">{confirmedOrder.paymentStatus}</strong>
            {confirmedOrder.paymentMethod !== 'cod'
              ? ` (Test card •••• ${confirmedOrder.paymentLast4})`
              : ' (Cash on Delivery)'}
          </p>
          <p className="mt-1 text-xs text-[#777777]">
            Shipping to: {confirmedOrder.shippingName}, {confirmedOrder.shippingAddress},{' '}
            {confirmedOrder.shippingCity}
            {confirmedOrder.shippingState ? `, ${confirmedOrder.shippingState}` : ''} —{' '}
            {confirmedOrder.shippingPostal}
          </p>

          <div className="mt-6 border-t border-[#E9DDCD] pt-6 divide-y divide-[#E9DDCD]/60">
            {confirmedOrder.items.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between text-sm">
                <div>
                  <span className="font-semibold text-[#171717]">{item.productName}</span>
                  <span className="text-[#777777] ml-2 text-xs">
                    Size {item.size} × {item.quantity}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-[#171717]">
                  {formatInr(item.unitPrice * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-[#E9DDCD] space-y-1.5 text-sm font-mono tabular-nums">
            <div className="flex justify-between text-[#777777]">
              <span>Subtotal</span>
              <span>{formatInr(confirmedOrder.subtotal)}</span>
            </div>
            {confirmedOrder.discountAmount > 0 && (
              <div className="flex justify-between text-[#9C765A]">
                <span>Discount ({confirmedOrder.couponCode})</span>
                <span>-{formatInr(confirmedOrder.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#777777]">
              <span>Shipping</span>
              <span>
                {confirmedOrder.shippingFee === 0
                  ? 'Free'
                  : formatInr(confirmedOrder.shippingFee)}
              </span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#171717] pt-2 border-t border-[#E9DDCD]">
              <span>Total</span>
              <span>{formatInr(confirmedOrder.total)}</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/orders')}
              className="px-6 py-3 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer"
            >
              Track Order in My Orders
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-6 py-3 text-xs font-semibold border border-[#E9DDCD] text-[#171717] hover:border-[#9C765A] rounded-md cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (cartItems.length === 0) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl my-12">
        <ShoppingBag className="w-10 h-10 text-[#E9DDCD] mx-auto" />
        <h1 className="mt-4 font-serif text-3xl font-semibold text-[#171717]">Your Bag is Empty</h1>
        <p className="mt-2 text-sm text-[#777777]">
          Add garments to your shopping bag before proceeding to checkout.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-6 py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer"
        >
          Browse Catalog
        </button>
      </main>
    );
  }

  const discountAmount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const netSubtotal = Math.max(0, cartSubtotal - discountAmount);
  const shippingFee = netSubtotal >= freeThreshold ? 0 : standardFee;
  const total = Number((netSubtotal + shippingFee).toFixed(2));

  const handleApplyCoupon = async () => {
    setCouponError(null);
    try {
      const res = await api.validateCoupon(couponInput, cartSubtotal);
      setAppliedCoupon(res.coupon);
      showToast(`Applied ${res.coupon.code} (-${formatInr(res.coupon.discountAmount)}).`, 'success');
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon.');
    }
  };

  const handlePresetChange = (preset: 'succeed' | 'fail') => {
    setPaymentMethod('razorpay_test');
    setCardPreset(preset);
    setCardNumber(preset === 'succeed' ? '4242 4242 4242 4242' : '4000 0000 0000 0002');
    setCheckoutError(null);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setCheckoutError(null);
    try {
      let paymentIntentId: string | undefined;

      if (paymentMethod !== 'cod') {
        const intentRes = await api.createPaymentIntent({
          couponCode: appliedCoupon?.code,
          provider: paymentMethod,
        });
        const verifyRes = await api.verifyPayment({
          paymentIntentId: intentRes.paymentIntent.id,
          cardNumber,
          simulateFailure: cardPreset === 'fail',
        });
        paymentIntentId = verifyRes.paymentIntentId;
      }

      const res = await api.placeOrder({
        shippingName,
        shippingPhone,
        shippingEmail,
        shippingAddress,
        shippingCity,
        shippingState,
        shippingPostal,
        couponCode: appliedCoupon?.code,
        paymentMethod,
        paymentIntentId,
        cardNumber: paymentMethod === 'cod' ? undefined : cardNumber,
      });
      await refreshCart();
      setConfirmedOrder(res.order);
      showToast(`Order ${res.order.orderNumber} placed!`, 'success');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed.');
      await refreshCart();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="w-full px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-serif text-4xl font-semibold text-[#171717] pb-6 border-b border-[#E9DDCD]">
        Checkout
      </h1>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSubmitOrder}
          className="lg:col-span-7 bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8 space-y-6"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#171717]">
                1. Customer & Shipping Details
              </h2>
              {user.addresses && user.addresses.length > 0 && (
                <select
                  aria-label="Choose saved address"
                  onChange={(e) => {
                    const picked = user.addresses.find((a) => a.id === e.target.value);
                    if (picked) {
                      setShippingName(picked.fullName);
                      setShippingPhone(picked.phone);
                      setShippingAddress(picked.address);
                      setShippingCity(picked.city);
                      setShippingState(picked.state);
                      setShippingPostal(picked.postalCode);
                    }
                  }}
                  defaultValue=""
                  className="px-2.5 py-1 text-xs border border-[#E9DDCD] rounded-md bg-[#FAF7F2]"
                >
                  <option value="" disabled>
                    Use Saved Address...
                  </option>
                  {user.addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label} — {a.city}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#333333] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={shippingName}
                  onChange={(e) => setShippingName(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md focus:outline-none focus:border-[#171717]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#333333] mb-1">Phone</label>
                <input
                  type="tel"
                  required
                  value={shippingPhone}
                  onChange={(e) => setShippingPhone(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md font-mono focus:outline-none focus:border-[#171717]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#333333] mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={shippingEmail}
                  onChange={(e) => setShippingEmail(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md focus:outline-none focus:border-[#171717]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#333333] mb-1">Address</label>
                <input
                  type="text"
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md focus:outline-none focus:border-[#171717]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#333333] mb-1">City</label>
                <input
                  type="text"
                  required
                  value={shippingCity}
                  onChange={(e) => setShippingCity(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md focus:outline-none focus:border-[#171717]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#333333] mb-1">State</label>
                  <input
                    type="text"
                    required
                    value={shippingState}
                    onChange={(e) => setShippingState(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md focus:outline-none focus:border-[#171717]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#333333] mb-1">Postal Code</label>
                  <input
                    type="text"
                    required
                    value={shippingPostal}
                    onChange={(e) => setShippingPostal(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md font-mono focus:outline-none focus:border-[#171717]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-[#E9DDCD]">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#171717] inline-flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#9C765A]" />
                <span>2. Payment Method (Verified Server-Side)</span>
              </h2>
              <span className="text-xs text-[#777777]">Test mode · Zero real charges</span>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => handlePresetChange('succeed')}
                className={`p-3 text-left border rounded-lg text-xs cursor-pointer ${
                  paymentMethod !== 'cod' && cardPreset === 'succeed'
                    ? 'border-[#171717] bg-[#171717] text-white'
                    : 'border-[#E9DDCD] bg-white text-[#333333]'
                }`}
              >
                <div className="font-semibold">Razorpay / Card Test</div>
                <div
                  className={
                    paymentMethod !== 'cod' && cardPreset === 'succeed'
                      ? 'text-[#E9DDCD]'
                      : 'text-[#777777]'
                  }
                >
                  Approve •••• 4242
                </div>
              </button>

              <button
                type="button"
                onClick={() => handlePresetChange('fail')}
                className={`p-3 text-left border rounded-lg text-xs cursor-pointer ${
                  paymentMethod !== 'cod' && cardPreset === 'fail'
                    ? 'border-rose-900 bg-rose-900 text-white'
                    : 'border-[#E9DDCD] bg-white text-[#333333]'
                }`}
              >
                <div className="font-semibold">Simulated Decline</div>
                <div
                  className={
                    paymentMethod !== 'cod' && cardPreset === 'fail'
                      ? 'text-rose-100'
                      : 'text-[#777777]'
                  }
                >
                  Decline •••• 0002
                </div>
              </button>

              <button
                type="button"
                disabled={!codEnabled}
                onClick={() => {
                  setPaymentMethod('cod');
                  setCheckoutError(null);
                }}
                className={`p-3 text-left border rounded-lg text-xs ${
                  !codEnabled
                    ? 'border-[#E9DDCD] bg-[#FAF7F2] text-[#777777]/60 cursor-not-allowed'
                    : paymentMethod === 'cod'
                      ? 'border-[#171717] bg-[#171717] text-white cursor-pointer'
                      : 'border-[#E9DDCD] bg-white text-[#333333] cursor-pointer'
                }`}
              >
                <div className="font-semibold inline-flex items-center gap-1">
                  <Banknote className="w-3.5 h-3.5" />
                  <span>Cash on Delivery</span>
                </div>
                <div className={paymentMethod === 'cod' ? 'text-[#E9DDCD]' : 'text-[#777777]'}>
                  {codEnabled ? 'Pay on arrival' : 'Disabled by admin'}
                </div>
              </button>
            </div>

            {paymentMethod !== 'cod' && (
              <div className="mt-4">
                <label className="block text-xs font-medium text-[#333333] mb-1">
                  Test Card Number
                </label>
                <input
                  type="text"
                  required
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md font-mono tabular-nums focus:outline-none focus:border-[#171717]"
                />
              </div>
            )}
          </div>

          {checkoutError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2.5 text-sm text-rose-900">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Payment or Stock Verification Failed</p>
                <p className="text-xs mt-1">{checkoutError}</p>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 text-xs font-semibold uppercase tracking-wider bg-[#171717] text-white hover:bg-[#333333] rounded-md disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? 'Verifying Stock & Payment...'
              : paymentMethod === 'cod'
                ? `Place COD Order — ${formatInr(total)}`
                : `Pay & Place Order — ${formatInr(total)}`}
          </button>
        </form>

        <aside className="lg:col-span-5 bg-[#FAF7F2] border border-[#E9DDCD] rounded-xl p-6 sm:p-8 space-y-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#171717]">
            Order Summary
          </h2>

          <div className="divide-y divide-[#E9DDCD]">
            {cartItems.map((item) => (
              <div key={item.id} className="py-3 flex justify-between gap-3 text-sm">
                <div>
                  <div className="font-medium text-[#171717]">{item.productName}</div>
                  <div className="text-xs text-[#777777]">
                    Size {item.size} × {item.quantity}
                  </div>
                </div>
                <div className="font-mono tabular-nums font-medium text-[#171717]">
                  {formatInr(item.unitPrice * item.quantity)}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[#E9DDCD]">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[#333333] mb-2">
              <Tag className="w-3.5 h-3.5 text-[#9C765A]" />
              <span>Coupon Code (WELCOME10, STYLE15, ATELIER20)</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Enter code"
                className="flex-1 px-3 py-2 text-xs font-mono uppercase bg-[#FAF6EE] border border-[#D8C7B2] rounded-md focus:outline-none focus:border-[#171717]"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="px-4 py-2 text-xs font-semibold border border-[#171717] text-[#171717] hover:bg-[#171717] hover:text-white rounded-md cursor-pointer"
              >
                Apply
              </button>
            </div>
            {couponError && <p className="mt-1.5 text-xs text-rose-800">{couponError}</p>}
            {appliedCoupon && (
              <p className="mt-1.5 text-xs text-emerald-800 font-medium">
                {appliedCoupon.code} applied (-{formatInr(appliedCoupon.discountAmount)})
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-[#E9DDCD] space-y-2 text-sm font-mono tabular-nums">
            <div className="flex justify-between text-[#777777]">
              <span>Subtotal</span>
              <span>{formatInr(cartSubtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-[#9C765A]">
                <span>Promo Discount</span>
                <span>-{formatInr(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#777777]">
              <span>Shipping</span>
              <span>{shippingFee === 0 ? 'Free' : formatInr(shippingFee)}</span>
            </div>
            <div className="pt-3 border-t border-[#E9DDCD] flex justify-between text-base font-semibold text-[#171717]">
              <span>Total</span>
              <span>{formatInr(total)}</span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
