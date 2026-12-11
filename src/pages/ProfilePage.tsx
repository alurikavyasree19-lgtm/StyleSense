import { useEffect, useState } from 'react';
import { Heart, Lock, LogOut, MapPin, Package, Plus, Ruler, Trash2 } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatInr } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ProductVisual } from '../components/ProductVisual.tsx';
import type { BuildType, FitPreference, Order, SavedAddress } from '../types/store.ts';

type ProfileTab = 'profile' | 'measurements' | 'wishlist' | 'orders' | 'security';

export function ProfilePage() {
  const { user, logout, setUserDirect, wishlistProducts, toggleWishlist, addToCart, navigate, showToast } =
    useStore();

  const [tab, setTab] = useState<ProfileTab>('profile');
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [address, setAddress] = useState(user?.address || '');
  const [city, setCity] = useState(user?.city || '');
  const [stateName, setStateName] = useState(user?.state || '');
  const [postalCode, setPostalCode] = useState(user?.postalCode || '');
  const [addresses, setAddresses] = useState<SavedAddress[]>(user?.addresses || []);
  const [newLabel, setNewLabel] = useState('Home');
  const [newAddrLine, setNewAddrLine] = useState('');
  const [newAddrCity, setNewAddrCity] = useState('');
  const [newAddrState, setNewAddrState] = useState('');
  const [newAddrPostal, setNewAddrPostal] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [heightCm, setHeightCm] = useState(user?.heightCm ? String(user.heightCm) : '172');
  const [weightKg, setWeightKg] = useState(user?.weightKg ? String(user.weightKg) : '65');
  const [chestCm, setChestCm] = useState(user?.chestCm ? String(user.chestCm) : '');
  const [waistCm, setWaistCm] = useState(user?.waistCm ? String(user.waistCm) : '');
  const [hipCm, setHipCm] = useState(user?.hipCm ? String(user.hipCm) : '');
  const [build, setBuild] = useState<BuildType>(user?.build || 'average');
  const [fitPreference, setFitPreference] = useState<FitPreference>(user?.fitPreference || 'regular');
  const [savingMeasurements, setSavingMeasurements] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setPhone(user.phone || '');
    setAddress(user.address || '');
    setCity(user.city || '');
    setStateName(user.state || '');
    setPostalCode(user.postalCode || '');
    setAddresses(user.addresses || []);
    if (user.heightCm) setHeightCm(String(user.heightCm));
    if (user.weightKg) setWeightKg(String(user.weightKg));
    if (user.chestCm) setChestCm(String(user.chestCm));
    if (user.waistCm) setWaistCm(String(user.waistCm));
    if (user.hipCm) setHipCm(String(user.hipCm));
    if (user.build) setBuild(user.build);
    if (user.fitPreference) setFitPreference(user.fitPreference);

    setLoadingOrders(true);
    api
      .getOrders()
      .then((res) => setOrders(res.orders.slice(0, 6)))
      .catch(() => setOrders([]))
      .finally(() => setLoadingOrders(false));
  }, [user]);

  if (!user) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl my-12">
        <h1 className="font-serif text-3xl font-semibold text-[#171717]">Account & Measurements</h1>
        <p className="mt-2 text-sm text-[#777777]">
          Sign in to manage saved addresses, wishlist items, orders, and measurements for AI sizing.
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

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.updateProfile({
        name,
        phone,
        address,
        city,
        state: stateName,
        postalCode,
        addresses,
      });
      setUserDirect(res.user);
      showToast('Profile and saved addresses updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async () => {
    if (!newAddrLine.trim() || !newAddrCity.trim()) return;
    const nextList: SavedAddress[] = [
      ...addresses,
      {
        id: `addr-${Date.now()}`,
        label: newLabel.trim() || 'Home',
        fullName: name,
        phone,
        address: newAddrLine.trim(),
        city: newAddrCity.trim(),
        state: newAddrState.trim(),
        postalCode: newAddrPostal.trim(),
      },
    ];
    try {
      const res = await api.updateProfile({ addresses: nextList });
      setUserDirect(res.user);
      setAddresses(res.user.addresses);
      setNewAddrLine('');
      setNewAddrCity('');
      setNewAddrState('');
      setNewAddrPostal('');
      showToast('Saved new delivery address.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add address.', 'error');
    }
  };

  const handleRemoveAddress = async (addrId: string) => {
    const nextList = addresses.filter((a) => a.id !== addrId);
    try {
      const res = await api.updateProfile({ addresses: nextList });
      setUserDirect(res.user);
      setAddresses(res.user.addresses);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove address.', 'error');
    }
  };

  const handleSaveMeasurements = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMeasurements(true);
    try {
      const res = await api.updateMeasurements({
        heightCm: Number(heightCm),
        weightKg: Number(weightKg),
        chestCm: chestCm ? Number(chestCm) : undefined,
        waistCm: waistCm ? Number(waistCm) : undefined,
        hipCm: hipCm ? Number(hipCm) : undefined,
        build,
        fitPreference,
      });
      setUserDirect(res.user);
      showToast('Body measurements saved cleanly.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save measurements.', 'error');
    } finally {
      setSavingMeasurements(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPass(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Password update failed.', 'error');
    } finally {
      setChangingPass(false);
    }
  };

  return (
    <main className="w-full px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="pb-6 border-b border-[#E9DDCD] flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
            {user.role === 'admin' ? 'Administrator Account' : 'Customer Hub'}
          </p>
          <h1 className="mt-1 font-serif text-4xl font-semibold text-[#171717]">{user.name}</h1>
          <p className="text-sm text-[#777777]">{user.email}</p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[#E9DDCD] rounded-md text-[#171717] hover:border-[#9C765A] cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'profile', label: 'Profile & Addresses', icon: MapPin },
          { id: 'measurements', label: 'Body Measurements', icon: Ruler },
          { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})`, icon: Heart },
          { id: 'orders', label: `Recent Orders (${orders.length})`, icon: Package },
          { id: 'security', label: 'Change Password', icon: Lock },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as ProfileTab)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border rounded-md transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-[#171717] text-white border-[#171717]'
                  : 'bg-white text-[#333333] border-[#E9DDCD] hover:border-[#9C765A]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <div className="space-y-6">
          <section className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8">
            <h2 className="font-serif text-2xl font-semibold text-[#171717]">
              Personal & Primary Shipping Details
            </h2>
            <form onSubmit={handleSaveProfile} className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#333333] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#333333] mb-1">Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#333333] mb-1">Street Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#333333] mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#333333] mb-1">State</label>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#333333] mb-1">Postal Code</label>
                  <input
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md font-mono"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-6 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Primary Details'}
                </button>
              </div>
            </form>
          </section>

          <section className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8">
            <h2 className="font-serif text-2xl font-semibold text-[#171717]">Saved Address Book</h2>
            {addresses.length > 0 ? (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {addresses.map((a) => (
                  <div
                    key={a.id}
                    className="p-4 bg-[#FAF7F2] border border-[#E9DDCD] rounded-lg flex items-start justify-between gap-2"
                  >
                    <div className="text-xs">
                      <div className="font-semibold text-[#171717]">{a.label}</div>
                      <div className="text-[#333333] mt-1">{a.address}</div>
                      <div className="text-[#777777]">
                        {a.city}, {a.state} — {a.postalCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove address"
                      onClick={() => handleRemoveAddress(a.id)}
                      className="text-[#777777] hover:text-rose-800 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#777777]">No extra saved addresses yet.</p>
            )}

            <div className="mt-5 pt-4 border-t border-[#E9DDCD] grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              <input
                type="text"
                placeholder="Label (Home/Work)"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="px-3 py-2 text-xs border border-[#E9DDCD] rounded-md"
              />
              <input
                type="text"
                placeholder="Street Address"
                value={newAddrLine}
                onChange={(e) => setNewAddrLine(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-xs border border-[#E9DDCD] rounded-md"
              />
              <input
                type="text"
                placeholder="City"
                value={newAddrCity}
                onChange={(e) => setNewAddrCity(e.target.value)}
                className="px-3 py-2 text-xs border border-[#E9DDCD] rounded-md"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="PIN"
                  value={newAddrPostal}
                  onChange={(e) => setNewAddrPostal(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E9DDCD] rounded-md font-mono"
                />
                <button
                  type="button"
                  onClick={handleAddAddress}
                  className="px-3 py-2 bg-[#9C765A] text-white rounded-md cursor-pointer"
                  aria-label="Add address"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {tab === 'measurements' && (
        <section className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8">
          <h2 className="font-serif text-2xl font-semibold text-[#171717]">
            Body Measurements & Fit Profile
          </h2>
          <p className="mt-1 text-sm text-[#777777]">
            Automatically pre-fills the AI Size Recommender and personalizes Style Preview scaling.
          </p>
          <form onSubmit={handleSaveMeasurements} className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Height (cm)</label>
              <input
                type="number"
                required
                min={120}
                max={235}
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Weight (kg)</label>
              <input
                type="number"
                required
                min={30}
                max={220}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Body Build</label>
              <select
                value={build}
                onChange={(e) => setBuild(e.target.value as BuildType)}
                className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md bg-white"
              >
                <option value="lean">Slim / Lean Frame</option>
                <option value="average">Average / Balanced</option>
                <option value="athletic">Athletic / Broad Shoulders</option>
                <option value="broad">Broad / Relaxed Frame</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Chest (cm)</label>
              <input
                type="number"
                placeholder="e.g. 96"
                value={chestCm}
                onChange={(e) => setChestCm(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Waist (cm)</label>
              <input
                type="number"
                placeholder="e.g. 80"
                value={waistCm}
                onChange={(e) => setWaistCm(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Hip (cm)</label>
              <input
                type="number"
                placeholder="e.g. 98"
                value={hipCm}
                onChange={(e) => setHipCm(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md font-mono"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#333333] mb-1">Fit Preference</label>
              <select
                value={fitPreference}
                onChange={(e) => setFitPreference(e.target.value as FitPreference)}
                className="w-full sm:w-1/2 px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md bg-white"
              >
                <option value="fitted">Slim / Fitted</option>
                <option value="regular">Regular (Intended Cut)</option>
                <option value="loose">Loose / Oversized</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={savingMeasurements}
                className="px-6 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer"
              >
                {savingMeasurements ? 'Saving...' : 'Save Measurements'}
              </button>
            </div>
          </form>
        </section>
      )}

      {tab === 'wishlist' && (
        <section className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8">
          <h2 className="font-serif text-2xl font-semibold text-[#171717]">Saved Wishlist</h2>
          {wishlistProducts.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#777777]">
              No pieces saved yet. Tap the heart icon on any product to save it here.
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {wishlistProducts.map((p) => {
                const defaultSize = p.variants.find((v) => v.stock > 0)?.size || p.variants[0]?.size || 'M';
                return (
                  <div key={p.id} className="border border-[#E9DDCD] rounded-lg overflow-hidden bg-[#FAF7F2]">
                    <div
                      onClick={() => navigate(`/product/${p.slug}`)}
                      className="aspect-[4/3] cursor-pointer"
                    >
                      <ProductVisual
                        src={p.images[0]}
                        alt={p.name}
                        silhouette={p.silhouette}
                        colorHex={p.colorHex}
                        colorName={p.color}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="p-4 bg-white space-y-2">
                      <div className="text-sm font-semibold text-[#171717] truncate">{p.name}</div>
                      <div className="font-mono text-sm font-semibold text-[#171717]">
                        {formatInr(p.effectivePrice)}
                      </div>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          disabled={p.totalStock === 0}
                          onClick={() => addToCart(p.id, defaultSize, 1)}
                          className="flex-1 py-2 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer disabled:opacity-40"
                        >
                          Add Size {defaultSize}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleWishlist(p.id)}
                          className="px-3 py-2 text-xs border border-[#E9DDCD] rounded-md text-[#9C765A] cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'orders' && (
        <section className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E9DDCD]">
            <h2 className="font-serif text-2xl font-semibold text-[#171717]">Recent Orders</h2>
            <button
              type="button"
              onClick={() => navigate('/orders')}
              className="px-4 py-2 text-xs font-semibold border border-[#E9DDCD] rounded-md text-[#171717] hover:border-[#9C765A] cursor-pointer"
            >
              Full Order Tracker
            </button>
          </div>
          {loadingOrders ? (
            <div className="mt-4 h-20 bg-[#FAF7F2] animate-pulse" />
          ) : orders.length === 0 ? (
            <p className="mt-4 text-sm text-[#777777]">No orders placed yet.</p>
          ) : (
            <div className="mt-4 divide-y divide-[#E9DDCD]/70">
              {orders.map((ord) => (
                <div key={ord.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                  <div>
                    <div className="font-mono font-semibold text-[#171717]">
                      {ord.orderNumber} · <span className="capitalize text-[#9C765A]">{ord.status}</span>
                    </div>
                    <div className="text-xs text-[#777777] mt-0.5">
                      {new Date(ord.createdAt).toLocaleDateString()} ·{' '}
                      {ord.items.map((i) => `${i.productName} (${i.size}×${i.quantity})`).join(', ')}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-[#171717]">
                    {formatInr(ord.total)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'security' && (
        <section className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 sm:p-8 max-w-lg">
          <h2 className="font-serif text-2xl font-semibold text-[#171717]">Change Password</h2>
          <form onSubmit={handlePasswordChange} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#333333] mb-1">
                New Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#E9DDCD] rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={changingPass}
              className="px-6 py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer"
            >
              {changingPass ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
