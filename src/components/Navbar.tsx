import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { BrandLogo } from './BrandLogo.tsx';

export function Navbar() {
  const { route, navigate, user, cartCount, setCartOpen } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  const cleanPath = route.split('?')[0];

  const navItems: Array<{ label: string; path: string }> = [
    { label: 'Home', path: '/' },
    { label: 'Shop', path: '/shop' },
    { label: 'Style Preview', path: '/style-preview' },
    ...(user?.role === 'partner'
      ? [{ label: 'Partner Portal', path: '/partner' }]
      : [{ label: 'Orders', path: '/orders' }]),
    user ? { label: 'Account', path: '/profile' } : { label: 'Sign In', path: '/login' },
    ...(user?.role === 'admin' ? [{ label: 'Admin', path: '/admin' }] : []),
  ];

  const handleNav = (path: string) => {
    setMobileOpen(false);
    navigate(path);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#EFE7DA]/88 backdrop-blur-md border-b border-[#CBB69D]/80">
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="inline-flex items-center gap-2.5 font-serif text-2xl font-semibold tracking-tight text-[#171717] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BrandLogo size={24} />
          <span>StyleSense</span>
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#524941]">
          {navItems.map((item) => {
            const isShopPath = cleanPath === '/shop' || cleanPath === '/catalog';
            const active =
              item.path === '/shop'
                ? isShopPath || cleanPath.startsWith('/product/')
                : cleanPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleNav(item.path)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'text-[#171717] border-[#9C765A] font-semibold'
                    : 'border-transparent hover:text-[#171717] hover:border-[#CBB69D]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#FAF6EE] bg-[#1C1917] hover:bg-[#342E2A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#D1A983]" />
            <span className="tabular-nums">Bag ({cartCount})</span>
          </button>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 text-[#292420] hover:text-[#171717] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#CBB69D] bg-[#FAF6EE]/95 backdrop-blur-md px-4 py-3 flex flex-col gap-2">
          {navItems.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => handleNav(item.path)}
              className="text-left py-2 text-sm font-medium text-[#292420] hover:text-[#9C765A] cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
