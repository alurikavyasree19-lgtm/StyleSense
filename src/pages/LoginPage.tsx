import { useState } from 'react';
import { api } from '../lib/api.ts';
import { useStore } from '../context/StoreContext.tsx';

const AUTH_BG_IMAGE = '/src/assets/images/hero_atelier_editorial_1796707861213.jpg';

export function LoginPage() {
  const { login, register, navigate, showToast } = useStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotNotice, setForgotNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const user =
        mode === 'login'
          ? await login(email, password)
          : await register({ name, email, password, confirmPassword, phone });
      showToast(`Welcome, ${user.name}.`, 'success');
      navigate(user.role === 'admin' ? '/admin' : user.role === 'partner' ? '/partner' : '/shop');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotNotice(null);
    try {
      const res = await api.forgotPassword(forgotEmail);
      setForgotNotice(res.message);
    } catch (err) {
      setForgotNotice(err instanceof Error ? err.message : 'Unable to request password reset.');
    }
  };

  const fillDemo = (role: 'customer' | 'admin' | 'partner') => {
    setMode('login');
    setError(null);
    if (role === 'customer') {
      setEmail('customer@stylesense.demo');
      setPassword('CustomerDemo!2026');
    } else if (role === 'admin') {
      setEmail('admin@stylesense.demo');
      setPassword('AdminDemo!2026');
    } else {
      setEmail('bluedart@stylesense.demo');
      setPassword('PartnerDemo!2026');
    }
  };

  return (
    <main className="relative min-h-[calc(100vh-4rem)] atelier-espresso-bg flex items-center py-12 px-4 sm:px-6 overflow-hidden">
      {/* Atmospheric Editorial Background Photo + Contrast Scrim */}
      <img
        src={AUTH_BG_IMAGE}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#171513]/92 via-[#241E19]/80 to-[#171513]/95 pointer-events-none"
      />

      <div className="relative z-10 w-full px-2 sm:px-4 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left Atelier Story Panel */}
        <section className="lg:col-span-5 text-[#F3ECE1] space-y-5 px-2">
          <p className="text-xs uppercase tracking-[0.22em] text-[#D1A983] font-semibold">
            StyleSense Private Atelier
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#FAF6EE] leading-[1.1] [text-wrap:balance]">
            Personal fit precision across every wardrobe edit.
          </h1>
          <p className="text-sm text-[#CFC3B4] leading-relaxed max-w-md">
            Sign in to save your body profile for instant Women&apos;s, Girls&apos;, Men&apos;s,
            and Kids&apos; size matching, sync your wishlist, and track bespoke orders.
          </p>

          <div className="pt-4 border-t border-[#3D342C] space-y-3 text-xs text-[#E2D6C7]">
            <div>
              <span className="font-semibold text-[#D1A983]">01. Saved Fit Profile</span>
              <span className="text-[#B8AA99]"> · Instant XS–XL grading &amp; drape preview</span>
            </div>
            <div>
              <span className="font-semibold text-[#D1A983]">02. Complete the Look AI</span>
              <span className="text-[#B8AA99]"> · Curated pairings for formal &amp; festive occasions</span>
            </div>
            <div>
              <span className="font-semibold text-[#D1A983]">03. Express Checkout</span>
              <span className="text-[#B8AA99]"> · Saved addresses &amp; verified demo orders</span>
            </div>
          </div>
        </section>

        {/* Right Auth Card */}
        <section className="lg:col-span-7 max-w-md w-full lg:ml-auto mx-auto bg-[#FAF6EE] border border-[#CBB69D] rounded-2xl p-7 sm:p-8 shadow-2xl">
          <p className="text-xs uppercase tracking-wider text-[#8F684C] font-semibold">
            StyleSense Account
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold text-[#171717]">
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </h2>
          <p className="mt-1 text-xs text-[#6B625A]">
            {mode === 'login'
              ? 'Access your saved measurements, wishlist, shopping bag, and orders.'
              : 'Join StyleSense for personalized size matching, AI styling, and order tracking.'}
          </p>

          <div className="mt-6 grid grid-cols-2 border border-[#D8C7B2] rounded-md p-1 bg-[#EAE0D0]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-[#FAF6EE] text-[#171717] shadow-sm' : 'text-[#6B625A]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-[#FAF6EE] text-[#171717] shadow-sm' : 'text-[#6B625A]'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#292420] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full px-3 py-2.5 text-sm bg-[#F3ECE1] border border-[#D8C7B2] rounded-md text-[#171717] focus:outline-none focus:border-[#171717]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#292420] mb-1">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2.5 text-sm bg-[#F3ECE1] border border-[#D8C7B2] rounded-md font-mono text-[#171717] focus:outline-none focus:border-[#171717]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#292420] mb-1">
                {mode === 'login' ? 'Email or Partner Login ID' : 'Email'}
              </label>
              <input
                type={mode === 'login' ? 'text' : 'email'}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={mode === 'login' ? 'name@example.com or DP-BLU02' : 'name@example.com'}
                className="w-full px-3 py-2.5 text-sm bg-[#F3ECE1] border border-[#D8C7B2] rounded-md text-[#171717] focus:outline-none focus:border-[#171717]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#292420] mb-1">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full px-3 py-2.5 text-sm bg-[#F3ECE1] border border-[#D8C7B2] rounded-md text-[#171717] focus:outline-none focus:border-[#171717]"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#292420] mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full px-3 py-2.5 text-sm bg-[#F3ECE1] border border-[#D8C7B2] rounded-md text-[#171717] focus:outline-none focus:border-[#171717]"
                />
              </div>
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-[#6B625A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="accent-[#171717]"
                  />
                  <span>Keep session active</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotOpen((prev) => !prev);
                    setForgotEmail(email);
                    setForgotNotice(null);
                  }}
                  className="text-[#8F684C] font-semibold hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-900">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-[#FAF6EE] hover:bg-[#342E2A] rounded-md cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          {forgotOpen && (
            <form
              onSubmit={handleForgotSubmit}
              className="mt-4 p-4 bg-[#EAE0D0] border border-[#CDB9A0] rounded-lg space-y-2.5"
            >
              <div className="text-xs font-semibold text-[#171717]">Reset Password</div>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="Enter registered email"
                className="w-full px-3 py-2 text-xs bg-[#FAF6EE] border border-[#D8C7B2] rounded-md"
              />
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold bg-[#8F684C] text-[#FAF6EE] rounded-md cursor-pointer"
              >
                Send Reset Instructions
              </button>
              {forgotNotice && <p className="text-[11px] text-[#292420] leading-relaxed">{forgotNotice}</p>}
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-[#D8C7B2]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6B625A]">
              Quick Demo Access
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('customer')}
                className="py-2 px-2.5 text-xs font-semibold bg-[#EAE0D0] border border-[#CDB9A0] rounded-md hover:border-[#8F684C] text-[#171717] cursor-pointer"
              >
                Customer
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin')}
                className="py-2 px-2.5 text-xs font-semibold bg-[#EAE0D0] border border-[#CDB9A0] rounded-md hover:border-[#8F684C] text-[#171717] cursor-pointer"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => fillDemo('partner')}
                className="py-2 px-2.5 text-xs font-semibold bg-[#EAE0D0] border border-[#CDB9A0] rounded-md hover:border-[#8F684C] text-[#171717] cursor-pointer"
              >
                Partner
              </button>
            </div>
            <p className="mt-2.5 text-[11px] text-[#6B625A] font-mono leading-relaxed">
              Customer: customer@stylesense.demo / CustomerDemo!2026
              <br />
              Admin: admin@stylesense.demo / AdminDemo!2026
              <br />
              Partner: bluedart@stylesense.demo / PartnerDemo!2026
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
