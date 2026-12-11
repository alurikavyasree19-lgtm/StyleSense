import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setAuthToken } from '../lib/api.ts';
import type { CartItem, Product, UserProfile } from '../types/store.ts';

interface ToastState {
  message: string;
  tone: 'neutral' | 'error' | 'success';
}

interface StoreContextValue {
  route: string;
  navigate: (path: string) => void;
  user: UserProfile | null;
  authLoading: boolean;
  cartItems: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  wishlistProducts: Product[];
  wishlistIds: Set<string>;
  toast: ToastState | null;
  showToast: (message: string, tone?: 'neutral' | 'error' | 'success') => void;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword?: string;
    phone?: string;
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshWishlist: () => Promise<void>;
  toggleWishlist: (productId: string) => Promise<void>;
  addToCart: (productId: string, size: string, quantity?: number, openDrawer?: boolean) => Promise<void>;
  addBatchToCart: (entries: Array<{ productId: string; size: string; quantity?: number }>) => Promise<void>;
  updateCartQty: (itemId: string, quantity: number) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  setUserDirect: (user: UserProfile) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function getFullRoute(): string {
  return `${window.location.pathname || '/'}${window.location.search || ''}`;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<string>(getFullRoute);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [wishlistProducts, setWishlistProducts] = useState<Product[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: 'neutral' | 'error' | 'success' = 'neutral') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  }, []);

  const navigate = useCallback((path: string) => {
    const current = getFullRoute();
    if (path !== current) {
      window.history.pushState({}, '', path);
    }
    setRoute(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(getFullRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      const data = await api.getCart();
      setCartItems(data.items);
    } catch {
      setCartItems([]);
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    try {
      const data = await api.getWishlist();
      setWishlistProducts(data.products);
    } catch {
      setWishlistProducts([]);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api.me();
      setUser(data.user);
      if (data.user) {
        const [cart, wl] = await Promise.all([
          api.getCart().catch(() => ({ items: [] })),
          api.getWishlist().catch(() => ({ products: [] })),
        ]);
        setCartItems(cart.items);
        setWishlistProducts(wl.products);
      } else {
        setCartItems([]);
        setWishlistProducts([]);
      }
    } catch {
      setUser(null);
      setCartItems([]);
      setWishlistProducts([]);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login(email, password);
      setAuthToken(res.token);
      setUser(res.user);
      await Promise.all([refreshCart(), refreshWishlist()]);
      return res.user;
    },
    [refreshCart, refreshWishlist],
  );

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      confirmPassword?: string;
      phone?: string;
    }) => {
      const res = await api.register(payload);
      setAuthToken(res.token);
      setUser(res.user);
      await Promise.all([refreshCart(), refreshWishlist()]);
      return res.user;
    },
    [refreshCart, refreshWishlist],
  );

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    setAuthToken(null);
    setUser(null);
    setCartItems([]);
    setWishlistProducts([]);
    setCartOpen(false);
    navigate('/');
    showToast('Signed out cleanly.');
  }, [navigate, showToast]);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!user) {
        showToast('Sign in to save pieces to your wishlist.', 'error');
        navigate('/login');
        return;
      }
      const res = await api.toggleWishlist(productId);
      setWishlistProducts(res.products);
      showToast(res.saved ? 'Saved to your Wishlist.' : 'Removed from Wishlist.', 'success');
    },
    [user, navigate, showToast],
  );

  const addToCart = useCallback(
    async (productId: string, size: string, quantity = 1, openDrawer = true) => {
      if (!user) {
        showToast('Please sign in to add pieces to your bag.', 'error');
        navigate('/login');
        return;
      }
      const res = await api.addToCart(productId, size, quantity);
      setCartItems(res.items);
      if (openDrawer) setCartOpen(true);
      showToast(`Added size ${size} to your bag.`, 'success');
    },
    [user, navigate, showToast],
  );

  const addBatchToCart = useCallback(
    async (entries: Array<{ productId: string; size: string; quantity?: number }>) => {
      if (!user) {
        showToast('Please sign in to add the outfit to your bag.', 'error');
        navigate('/login');
        return;
      }
      const res = await api.addBatchToCart(entries);
      setCartItems(res.items);
      setCartOpen(true);
      if (res.skippedCount > 0) {
        showToast(`Added ${res.addedCount} pieces (${res.skippedCount} skipped due to stock).`, 'neutral');
      } else {
        showToast(`Added ${res.addedCount} outfit pieces to your bag.`, 'success');
      }
    },
    [user, navigate, showToast],
  );

  const updateCartQty = useCallback(async (itemId: string, quantity: number) => {
    const res = await api.updateCartItem(itemId, quantity);
    setCartItems(res.items);
  }, []);

  const removeFromCart = useCallback(async (itemId: string) => {
    const res = await api.removeCartItem(itemId);
    setCartItems(res.items);
  }, []);

  const wishlistIds = useMemo(
    () => new Set(wishlistProducts.map((p) => p.id)),
    [wishlistProducts],
  );

  const cartCount = useMemo(
    () => cartItems.reduce((acc, item) => acc + item.quantity, 0),
    [cartItems],
  );

  const cartSubtotal = useMemo(
    () => Number(cartItems.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0).toFixed(2)),
    [cartItems],
  );

  return (
    <StoreContext.Provider
      value={{
        route,
        navigate,
        user,
        authLoading,
        cartItems,
        cartCount,
        cartSubtotal,
        cartOpen,
        setCartOpen,
        wishlistProducts,
        wishlistIds,
        toast,
        showToast,
        login,
        register,
        logout,
        refreshUser,
        refreshCart,
        refreshWishlist,
        toggleWishlist,
        addToCart,
        addBatchToCart,
        updateCartQty,
        removeFromCart,
        setUserDirect: setUser,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
