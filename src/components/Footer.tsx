import { useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { api } from '../lib/api.ts';
import { FREE_SHIPPING_THRESHOLD_INR, formatInr } from '../lib/format.ts';
import { BrandLogo } from './BrandLogo.tsx';

export function Footer() {
  const { navigate, user, showToast } = useStore();
  const [email, setEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribing(true);
    try {
      const res = await api.subscribeNewsletter(email.trim());
      showToast(res.message, 'success');
      setEmail('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Subscription failed.', 'error');
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <footer className="atelier-espresso-bg border-t border-[#342C25] text-[#E9DDCD] mt-16">
      <div className="w-full px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-8 text-sm">
        <div className="md:col-span-5">
          <div className="inline-flex items-center gap-2.5 font-serif text-2xl font-semibold text-[#FAF6EE]">
            <BrandLogo size={22} light />
            <span>StyleSense</span>
          </div>
          <p className="mt-1 text-xs uppercase tracking-widest text-[#D1A983] font-medium">
            Fashion That Fits Your Style.
          </p>
          <p className="mt-3 text-[#BFB3A5] max-w-md leading-relaxed">
            Smart fashion curation powered by anthropometric fit matching, AI outfit styling,
            and transparent inventory across contemporary wardrobe essentials.
          </p>
          <p className="mt-3 text-xs text-[#A89A8A] font-mono tabular-nums">
            Free delivery above {formatInr(FREE_SHIPPING_THRESHOLD_INR)} · Codes: WELCOME10, STYLE15, ATELIER20
          </p>

          <form onSubmit={handleSubscribe} className="mt-5 flex flex-col sm:flex-row gap-2 max-w-md">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Subscribe for seasonal drops..."
              className="flex-1 px-3.5 py-2.5 text-xs bg-[#2A241F] border border-[#443A32] rounded-md text-[#FAF6EE] placeholder:text-[#9D8F80] focus:outline-none focus:border-[#D1A983]"
            />
            <button
              type="submit"
              disabled={subscribing}
              className="px-4 py-2.5 text-xs font-semibold bg-[#9C765A] text-[#FAF6EE] hover:bg-[#B28868] rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {subscribing ? 'Joining...' : 'Subscribe'}
            </button>
          </form>
        </div>

        <div className="md:col-span-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#FAF6EE]">Shop</h3>
          <ul className="mt-3 space-y-2 text-[#BFB3A5]">
            {['Women', 'Girls', 'Men', 'Kids', 'Footwear', 'Accessories'].map((dept) => (
              <li key={dept}>
                <button
                  type="button"
                  onClick={() => navigate(`/shop?dept=${encodeURIComponent(dept)}`)}
                  className="hover:text-[#FAF6EE] cursor-pointer"
                >
                  {dept}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="md:col-span-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#FAF6EE]">Smart Atelier</h3>
          <ul className="mt-3 space-y-2 text-[#BFB3A5]">
            <li>
              <button type="button" onClick={() => navigate('/shop')} className="hover:text-[#FAF6EE] cursor-pointer">
                Full Catalog
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/style-preview')} className="hover:text-[#FAF6EE] cursor-pointer">
                Virtual Style Preview
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/orders')} className="hover:text-[#FAF6EE] cursor-pointer">
                Order Tracking
              </button>
            </li>
          </ul>
        </div>

        <div className="md:col-span-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#FAF6EE]">Client Care</h3>
          <ul className="mt-3 space-y-2 text-[#BFB3A5]">
            <li>
              <button
                type="button"
                onClick={() => navigate(user ? '/profile' : '/login')}
                className="hover:text-[#FAF6EE] cursor-pointer"
              >
                {user ? 'Saved Profile & Wishlist' : 'Sign In / Register'}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/checkout')} className="hover:text-[#FAF6EE] cursor-pointer">
                Checkout & Payments
              </button>
            </li>
            {user?.role === 'admin' && (
              <li>
                <button type="button" onClick={() => navigate('/admin')} className="hover:text-[#FAF6EE] cursor-pointer">
                  Atelier Admin Dashboard
                </button>
              </li>
            )}
            <li className="pt-1 text-xs text-[#A89A8A]">concierge@stylesense.demo · +91 80 4120 8890</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#342C25] py-5 px-4 sm:px-6 lg:px-8 w-full flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#A89A8A]">
        <span>© {new Date().getFullYear()} StyleSense. Fashion That Fits Your Style.</span>
        <span>Intelligent Fit Matching · Curated Dressing · India Atelier</span>
      </div>
    </footer>
  );
}
