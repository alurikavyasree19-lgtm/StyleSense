import { useEffect, useState } from 'react';
import { Package, XCircle } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatInr } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';
import type { Order, OrderStatus } from '../types/store.ts';

const TRACKING_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'placed', label: 'Order Placed' },
  { key: 'packed', label: 'Packed' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
];

export function OrdersPage() {
  const { user, navigate, showToast } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    api
      .getOrders()
      .then((res) => setOrders(res.orders))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load orders.'))
      .finally(() => setLoading(false));
  }, [user]);

  const handleCancelOrder = async (orderId: string) => {
    setCancellingId(orderId);
    try {
      const res = await api.cancelOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      showToast(`Order #${res.order.orderNumber} cancelled and stock restored.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to cancel order.', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  if (!user) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl my-12">
        <h1 className="font-serif text-3xl font-semibold text-[#171717]">My Orders</h1>
        <p className="mt-2 text-sm text-[#777777]">
          Sign in to inspect your order history and live fulfillment tracking.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-6 px-6 py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer"
        >
          Sign In
        </button>
      </main>
    );
  }

  return (
    <main className="w-full px-4 sm:px-6 lg:px-8 py-10">
      <div className="pb-6 border-b border-[#E9DDCD]">
        <p className="text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
          Order Tracking
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-[#171717]">My Orders</h1>
      </div>

      {loading && (
        <div className="mt-8 h-48 bg-[#FAF7F2] animate-pulse border border-[#E9DDCD] rounded-xl" />
      )}

      {error && (
        <div className="mt-6 p-4 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-900">
          {error}
        </div>
      )}

      {!loading && !error && orders.length === 0 && (
        <div className="mt-10 py-16 text-center bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl">
          <Package className="w-10 h-10 text-[#E9DDCD] mx-auto" />
          <h2 className="mt-4 font-serif text-2xl font-semibold text-[#171717]">No Orders Yet</h2>
          <p className="mt-1 text-sm text-[#777777]">
            Once you complete checkout, your tracking stages and invoice summary will appear here.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-6 px-5 py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer"
          >
            Explore Catalog
          </button>
        </div>
      )}

      <div className="mt-8 space-y-6">
        {orders.map((order) => {
          const activeIdx = TRACKING_STEPS.findIndex((s) => s.key === order.status);
          const canCancel = order.status === 'placed' || order.status === 'packed';

          return (
            <section key={order.id} className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E9DDCD]/70">
                <div>
                  <div className="font-mono text-sm font-semibold text-[#171717]">
                    Order #{order.orderNumber}
                  </div>
                  <div className="text-xs text-[#777777] mt-0.5">
                    Placed {new Date(order.createdAt).toLocaleDateString()} · Ship to{' '}
                    {order.shippingAddress}, {order.shippingCity}
                  </div>
                  <div className="text-[11px] text-[#9C765A] mt-0.5 font-mono">
                    Payment: {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
                    {order.paymentReference ? ` · Ref ${order.paymentReference}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 border border-[#E9DDCD] rounded bg-[#FAF7F2] text-[#171717]">
                    {order.status}
                  </span>
                  <span className="font-mono tabular-nums text-base font-semibold text-[#171717]">
                    {formatInr(order.total)}
                  </span>
                </div>
              </div>

              {order.status !== 'cancelled' ? (
                <div className="py-5 space-y-4">
                  <div className="grid grid-cols-4 gap-2">
                    {TRACKING_STEPS.map((step, idx) => {
                      const reached = idx <= activeIdx;
                      return (
                        <div key={step.key} className="flex flex-col">
                          <div
                            className={`h-1.5 w-full rounded-full ${
                              reached ? 'bg-[#9C765A]' : 'bg-[#E9DDCD]'
                            }`}
                          />
                          <span
                            className={`mt-2 text-xs ${
                              reached ? 'font-semibold text-[#171717]' : 'text-[#777777]'
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {order.deliveryPartnerName && (
                    <div className="px-3.5 py-2.5 bg-[#FAF7F2] border border-[#E9DDCD] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[#171717]">
                          Courier: {order.deliveryPartnerName}
                        </span>
                        {order.deliveryPartnerPhone && (
                          <span className="text-[#6B625A] font-mono ml-2">
                            ({order.deliveryPartnerPhone})
                          </span>
                        )}
                        {order.deliveryTrackingNote && (
                          <p className="text-[#524941] mt-0.5">{order.deliveryTrackingNote}</p>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 bg-[#EFE6D8] border border-[#D8C7B2] rounded text-[#171717] self-start sm:self-auto">
                        {(order.deliveryStatus || 'assigned').replace(/_/g, ' ')}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-3 text-xs text-rose-900 font-medium">
                  This order was cancelled and inventory has been restocked.
                </div>
              )}

              <div className="pt-3 border-t border-[#E9DDCD]/60 divide-y divide-[#E9DDCD]/50">
                {order.items.map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {item.productImage ? (
                        <img
                          src={item.productImage}
                          alt={item.productName}
                          referrerPolicy="no-referrer"
                          className="w-12 h-14 object-cover bg-[#FAF7F2] border border-[#E9DDCD] rounded"
                        />
                      ) : (
                        <div className="w-12 h-14 bg-[#FAF7F2] border border-[#E9DDCD] rounded flex items-center justify-center text-[10px] font-mono text-[#777777]">
                          {item.size}
                        </div>
                      )}
                      <div>
                        <div className="text-sm font-medium text-[#171717]">{item.productName}</div>
                        <div className="text-xs text-[#777777]">
                          Size {item.size} · Qty {item.quantity}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-sm text-[#171717]">
                      {formatInr(item.unitPrice * item.quantity)}
                    </div>
                  </div>
                ))}
              </div>

              {canCancel && (
                <div className="pt-4 mt-2 border-t border-[#E9DDCD]/60 flex justify-end">
                  <button
                    type="button"
                    disabled={cancellingId === order.id}
                    onClick={() => handleCancelOrder(order.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-900 border border-rose-200 hover:bg-rose-50 rounded-md cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{cancellingId === order.id ? 'Cancelling...' : 'Cancel Order'}</span>
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </main>
  );
}
