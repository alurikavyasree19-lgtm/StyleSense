import { useEffect, useState } from 'react';
import { CheckCircle2, MapPin, PackageCheck, Phone, Truck } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatInr } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';
import type { DeliveryPartner, DeliveryTrackingStatus, Order } from '../types/store.ts';

const TRACKING_STAGE_LABELS: Record<DeliveryTrackingStatus, string> = {
  unassigned: 'Unassigned',
  assigned: 'Assigned',
  picked_up: 'Picked Up',
  in_transit: 'In Transit',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  failed: 'Delivery Issue',
};

export function PartnerPortalPage() {
  const { user, navigate, logout, showToast } = useStore();
  const [partner, setPartner] = useState<DeliveryPartner | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<
    Record<string, { deliveryStatus: DeliveryTrackingStatus; note: string }>
  >({});

  const loadPartnerQueue = async () => {
    setLoading(true);
    try {
      const res = await api.partnerGetOrders();
      setPartner(res.partner);
      setOrders(res.orders);
      const nextDrafts: Record<string, { deliveryStatus: DeliveryTrackingStatus; note: string }> = {};
      res.orders.forEach((o) => {
        nextDrafts[o.id] = {
          deliveryStatus: o.deliveryStatus || 'assigned',
          note: o.deliveryTrackingNote || '',
        };
      });
      setDrafts(nextDrafts);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load partner queue.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'partner') {
      loadPartnerQueue();
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  if (!user || user.role !== 'partner') {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl my-12">
        <h1 className="font-serif text-3xl font-semibold text-[#171717]">
          Delivery Partner Portal
        </h1>
        <p className="mt-2 text-sm text-[#777777]">
          Sign in with your delivery partner email or Login ID to access assigned dispatches and update delivery milestones.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-6 px-6 py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer"
        >
          Partner Sign In
        </button>
      </main>
    );
  }

  const handleUpdateMilestone = async (orderId: string) => {
    const draft = drafts[orderId];
    if (!draft) return;
    try {
      const res = await api.partnerUpdateDeliveryStatus(orderId, {
        deliveryStatus: draft.deliveryStatus,
        trackingNote: draft.note,
      });
      showToast(`Order #${res.order.orderNumber} marked ${TRACKING_STAGE_LABELS[draft.deliveryStatus]}.`, 'success');
      await loadPartnerQueue();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update delivery status.', 'error');
    }
  };

  return (
    <main className="w-full px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="pb-6 border-b border-[#D8C7B2] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {partner?.profileImage ? (
            <img
              src={partner.profileImage}
              alt={partner.name}
              className="w-16 h-16 rounded-full object-cover border-2 border-[#9C765A]"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#1C1917] text-[#D1A983] flex items-center justify-center text-lg font-bold">
              {(partner?.name || user.name).slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
              Delivery Partner Portal · {partner?.loginId || user.postalCode || 'PARTNER'}
            </p>
            <h1 className="mt-0.5 font-serif text-3xl font-semibold text-[#171717]">
              {partner?.name || user.name}
            </h1>
            <p className="text-xs text-[#6B625A] mt-0.5">
              Zone: {partner?.serviceZone || user.city} · {partner?.vehicleType || user.state} ·{' '}
              {partner?.phone || user.phone}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/login');
          }}
          className="px-4 py-2 text-xs font-semibold border border-[#D8C7B2] bg-[#FAF6EE] rounded-md hover:border-[#171717] cursor-pointer self-start sm:self-auto"
        >
          Sign Out
        </button>
      </div>

      {loading ? (
        <div className="h-48 bg-[#FAF7F2] animate-pulse border border-[#E9DDCD] rounded-xl" />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#6B625A] font-semibold">
                  Assigned Queue
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-[#171717]">
                  {orders.filter((o) => o.deliveryStatus !== 'delivered' && o.status !== 'cancelled').length}
                </div>
              </div>
              <Truck className="w-6 h-6 text-[#9C765A]" />
            </div>

            <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#6B625A] font-semibold">
                  Completed Deliveries
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-emerald-900">
                  {orders.filter((o) => o.deliveryStatus === 'delivered' || o.status === 'delivered').length}
                </div>
              </div>
              <PackageCheck className="w-6 h-6 text-emerald-800" />
            </div>

            <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#6B625A] font-semibold">
                  On-Time SLA
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-[#171717]">
                  {(partner?.onTimeRate ?? 99).toFixed(1)}%
                </div>
              </div>
              <CheckCircle2 className="w-6 h-6 text-[#9C765A]" />
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#171717]">
              Assigned Access Orders ({orders.length})
            </h2>

            {orders.length === 0 ? (
              <div className="p-10 text-center bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl text-sm text-[#6B625A]">
                No orders are assigned to your queue right now. Operations admin will dispatch orders here.
              </div>
            ) : (
              orders.map((ord) => {
                const draft = drafts[ord.id] || {
                  deliveryStatus: ord.deliveryStatus || 'assigned',
                  note: ord.deliveryTrackingNote || '',
                };

                return (
                  <div key={ord.id} className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[#E9DDCD]">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-[#171717]">
                            #{ord.orderNumber}
                          </span>
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#EFE6D8] border border-[#D8C7B2] text-[#171717]">
                            {TRACKING_STAGE_LABELS[ord.deliveryStatus || 'assigned']}
                          </span>
                          <span className="text-xs font-mono text-[#777777]">
                            {formatInr(ord.total)} · {ord.paymentMethod.toUpperCase()} ({ord.paymentStatus})
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-[#524941] flex flex-wrap gap-x-4 gap-y-1">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-[#8F684C]" />
                            {ord.shippingName} ({ord.shippingPhone || 'No phone'})
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#8F684C]" />
                            {ord.shippingAddress}, {ord.shippingCity} {ord.shippingPostal}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <select
                          aria-label={`Milestone for ${ord.orderNumber}`}
                          value={draft.deliveryStatus}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [ord.id]: {
                                ...draft,
                                deliveryStatus: e.target.value as DeliveryTrackingStatus,
                              },
                            }))
                          }
                          className="px-3 py-1.5 border border-[#E9DDCD] rounded bg-white font-semibold"
                        >
                          <option value="picked_up">Picked Up</option>
                          <option value="in_transit">In Transit</option>
                          <option value="out_for_delivery">Out for Delivery</option>
                          <option value="delivered">Delivered</option>
                          <option value="failed">Delivery Issue</option>
                        </select>
                        <input
                          type="text"
                          value={draft.note}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [ord.id]: { ...draft, note: e.target.value },
                            }))
                          }
                          placeholder="Add checkpoint note..."
                          className="px-3 py-1.5 border border-[#E9DDCD] rounded bg-white w-52"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateMilestone(ord.id)}
                          className="px-4 py-1.5 bg-[#171717] text-white font-semibold rounded cursor-pointer"
                        >
                          Update Status
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs text-[#6B625A]">
                      {ord.items.map((item) => (
                        <span
                          key={item.id}
                          className="px-2.5 py-1 bg-white border border-[#E9DDCD] rounded"
                        >
                          {item.productName} ({item.size} × {item.quantity})
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </main>
  );
}
