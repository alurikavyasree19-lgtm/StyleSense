import type {
  AdminCustomerRecord,
  AdminSalesSummary,
  BuildType,
  CartItem,
  ChatStylistResponse,
  CouponRecord,
  DeliveryPartner,
  DeliveryTrackingStatus,
  FitPreference,
  Order,
  OrderStatus,
  OutfitSuggestionResult,
  PaymentMethod,
  Product,
  Review,
  SavedAddress,
  SizeChartRow,
  SizeRecommendation,
  UserProfile,
} from '../types/store.ts';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  me: () => apiFetch<{ user: UserProfile | null }>('/api/auth/me'),
  login: (email: string, password: string) =>
    apiFetch<{ user: UserProfile; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword?: string;
    phone?: string;
  }) =>
    apiFetch<{ user: UserProfile; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  forgotPassword: (email: string) =>
    apiFetch<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Profile
  updateProfile: (payload: {
    name?: string;
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    addresses?: SavedAddress[];
    heightCm?: number | null;
    weightKg?: number | null;
    chestCm?: number | null;
    waistCm?: number | null;
    hipCm?: number | null;
    build?: BuildType | null;
    fitPreference?: FitPreference | null;
  }) =>
    apiFetch<{ user: UserProfile }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateMeasurements: (payload: {
    heightCm: number;
    weightKg: number;
    chestCm?: number;
    waistCm?: number;
    hipCm?: number;
    build: BuildType;
    fitPreference: FitPreference;
  }) =>
    apiFetch<{ user: UserProfile }>('/api/profile/measurements', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiFetch<{ ok: boolean }>('/api/profile/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  // Wishlist & Newsletter
  getWishlist: () => apiFetch<{ products: Product[] }>('/api/wishlist'),
  toggleWishlist: (productId: string) =>
    apiFetch<{ saved: boolean; products: Product[] }>('/api/wishlist', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    }),
  removeWishlist: (productId: string) =>
    apiFetch<{ products: Product[] }>(`/api/wishlist/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
    }),
  subscribeNewsletter: (email: string) =>
    apiFetch<{ ok: boolean; message: string }>('/api/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  // Storefront settings
  getCheckoutSettings: () =>
    apiFetch<{ codEnabled: boolean; freeShippingThreshold: number; standardShippingFee: number }>(
      '/api/settings/checkout',
    ),

  // Products
  listProducts: (params: Record<string, string | number | boolean | undefined> = {}) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'All' && v !== 'all' && v !== false) {
        sp.set(k, String(v));
      }
    });
    const qs = sp.toString();
    return apiFetch<{ products: Product[] }>(`/api/products${qs ? `?${qs}` : ''}`);
  },
  getProduct: (idOrSlug: string) =>
    apiFetch<{ product: Product }>(`/api/products/${encodeURIComponent(idOrSlug)}`),
  visualSearch: (payload: { imageDataUrl?: string; description?: string }) =>
    apiFetch<{ result: { detectedStyleNote: string; source: string; products: Product[] } }>(
      '/api/products/visual-search',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  // Reviews
  getReviews: (productId: string) =>
    apiFetch<{ reviews: Review[] }>(`/api/products/${encodeURIComponent(productId)}/reviews`),
  postReview: (
    productId: string,
    payload: { rating: number; fitFeedback: 'runs_small' | 'true_to_size' | 'runs_large'; comment: string },
  ) =>
    apiFetch<{ review: Review }>(`/api/products/${encodeURIComponent(productId)}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Size Charts & AI Features
  getSizeCharts: (category?: string, includeInactive = false) => {
    const sp = new URLSearchParams();
    if (category) sp.set('category', category);
    if (includeInactive) sp.set('includeInactive', 'true');
    const qs = sp.toString();
    return apiFetch<{ sizeCharts: SizeChartRow[] }>(`/api/size-charts${qs ? `?${qs}` : ''}`);
  },
  recommendSize: (payload: {
    productId?: string;
    category?: string;
    heightCm?: number;
    weightKg?: number;
    chestCm?: number;
    waistCm?: number;
    hipCm?: number;
    build: BuildType;
    fitPreference: FitPreference;
  }) =>
    apiFetch<{ recommendation: SizeRecommendation }>('/api/ai/size-recommendation', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  suggestOutfit: (productId: string, occasion: string, refresh = false) =>
    apiFetch<{ outfit: OutfitSuggestionResult }>('/api/ai/outfit-suggestions', {
      method: 'POST',
      body: JSON.stringify({ productId, occasion, refresh }),
    }),
  chatWithStylist: (
    message: string,
    history: Array<{ role: 'user' | 'assistant'; text: string }> = [],
  ) =>
    apiFetch<ChatStylistResponse>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    }),

  // Cart & Coupons
  getCart: () => apiFetch<{ items: CartItem[] }>('/api/cart'),
  addToCart: (productId: string, size: string, quantity = 1) =>
    apiFetch<{ items: CartItem[] }>('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ productId, size, quantity }),
    }),
  addBatchToCart: (entries: Array<{ productId: string; size: string; quantity?: number }>) =>
    apiFetch<{ items: CartItem[]; addedCount: number; skippedCount: number }>('/api/cart/batch', {
      method: 'POST',
      body: JSON.stringify({ entries }),
    }),
  updateCartItem: (itemId: string, quantity: number) =>
    apiFetch<{ items: CartItem[] }>(`/api/cart/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),
  removeCartItem: (itemId: string) =>
    apiFetch<{ items: CartItem[] }>(`/api/cart/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    }),
  validateCoupon: (code: string, subtotal: number) =>
    apiFetch<{ coupon: CouponRecord & { discountAmount: number } }>('/api/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal }),
    }),

  // Payments & Orders
  createPaymentIntent: (payload: { couponCode?: string; provider?: PaymentMethod }) =>
    apiFetch<{
      paymentIntent: {
        id: string;
        amount: number;
        currency: string;
        reference: string;
        provider: string;
      };
    }>('/api/payments/create', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  verifyPayment: (payload: { paymentIntentId: string; cardNumber: string; simulateFailure?: boolean }) =>
    apiFetch<{
      verified: boolean;
      paymentIntentId: string;
      paymentReference: string;
      signature: string;
      last4: string;
    }>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getOrders: () => apiFetch<{ orders: Order[] }>('/api/orders'),
  getOrder: (id: string) => apiFetch<{ order: Order }>(`/api/orders/${encodeURIComponent(id)}`),
  placeOrder: (payload: {
    shippingName: string;
    shippingPhone?: string;
    shippingEmail?: string;
    shippingAddress: string;
    shippingCity: string;
    shippingState?: string;
    shippingPostal: string;
    couponCode?: string;
    paymentMethod: PaymentMethod;
    paymentIntentId?: string;
    cardNumber?: string;
  }) =>
    apiFetch<{ order: Order }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  cancelOrder: (orderId: string) =>
    apiFetch<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
    }),

  // Admin
  adminSummary: () => apiFetch<{ summary: AdminSalesSummary; codEnabled: boolean }>('/api/admin/reports'),
  adminUpdateSettings: (payload: { codEnabled: boolean }) =>
    apiFetch<{ codEnabled: boolean }>('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminUploadImage: (dataUrl: string) =>
    apiFetch<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),
  adminCreateProduct: (payload: Record<string, unknown>) =>
    apiFetch<{ product: Product }>('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateProduct: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ product: Product }>(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminToggleProductActive: (id: string, isActive: boolean) =>
    apiFetch<{ product: Product }>(`/api/admin/products/${encodeURIComponent(id)}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),
  adminDeleteProduct: (id: string) =>
    apiFetch<{ ok: boolean; archivedStockZeroed?: boolean }>(
      `/api/admin/products/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  adminUpdateVariantStock: (variantId: string, stock: number) =>
    apiFetch<{ ok: boolean; stock: number }>(
      `/api/admin/variants/${encodeURIComponent(variantId)}/stock`,
      {
        method: 'PUT',
        body: JSON.stringify({ stock }),
      },
    ),
  adminCreateSizeChart: (payload: Omit<SizeChartRow, 'id' | 'isActive'>) =>
    apiFetch<{ sizeChart: SizeChartRow }>('/api/admin/size-charts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateSizeChart: (id: string, payload: Partial<SizeChartRow>) =>
    apiFetch<{ sizeChart: SizeChartRow }>(`/api/admin/size-charts/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminGetOrders: (params: { status?: string; q?: string } = {}) => {
    const sp = new URLSearchParams();
    if (params.status && params.status !== 'all') sp.set('status', params.status);
    if (params.q?.trim()) sp.set('q', params.q.trim());
    const qs = sp.toString();
    return apiFetch<{ orders: Order[] }>(`/api/admin/orders${qs ? `?${qs}` : ''}`);
  },
  adminUpdateOrderStatus: (orderId: string, status: OrderStatus) =>
    apiFetch<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  adminUpdateOrderDelivery: (
    orderId: string,
    payload: {
      deliveryPartnerId?: string | null;
      deliveryStatus?: DeliveryTrackingStatus;
      deliveryTrackingNote?: string;
    },
  ) =>
    apiFetch<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(orderId)}/delivery`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminGetCustomers: (q = '') =>
    apiFetch<{ customers: AdminCustomerRecord[] }>(
      q.trim() ? `/api/admin/customers?q=${encodeURIComponent(q.trim())}` : '/api/admin/customers',
    ),
  adminSetCustomerStatus: (id: string, isActive: boolean) =>
    apiFetch<{ ok: boolean; isActive: boolean }>(
      `/api/admin/customers/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      },
    ),
  adminGetCoupons: () => apiFetch<{ coupons: CouponRecord[] }>('/api/admin/coupons'),
  adminCreateCoupon: (payload: {
    code: string;
    discountType: 'percent' | 'fixed';
    discountValue: number;
    minSubtotal: number;
    expiryDate?: string;
    usageLimit?: number;
  }) =>
    apiFetch<{ coupon: CouponRecord }>('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminToggleCoupon: (code: string, active: boolean) =>
    apiFetch<{ ok: boolean; active: boolean }>(
      `/api/admin/coupons/${encodeURIComponent(code)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      },
    ),
  adminGetDeliveryPartners: () =>
    apiFetch<{ partners: DeliveryPartner[] }>('/api/admin/delivery-partners'),
  adminGetDeliveryPartnerProfile: (id: string) =>
    apiFetch<{ partner: DeliveryPartner; orders: Order[] }>(
      `/api/admin/delivery-partners/${encodeURIComponent(id)}`,
    ),
  adminCreateDeliveryPartner: (payload: {
    name: string;
    phone: string;
    email: string;
    password: string;
    loginId?: string;
    profileImage?: string;
    address: string;
    vehicleType: string;
    serviceZone: string;
    isActive?: boolean;
  }) =>
    apiFetch<{ partner: DeliveryPartner }>('/api/admin/delivery-partners', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateDeliveryPartner: (
    id: string,
    payload: {
      name?: string;
      phone?: string;
      email?: string;
      newPassword?: string;
      loginId?: string;
      profileImage?: string;
      address?: string;
      vehicleType?: string;
      serviceZone?: string;
      isActive?: boolean;
    },
  ) =>
    apiFetch<{ partner: DeliveryPartner }>(
      `/api/admin/delivery-partners/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),
  adminToggleDeliveryPartner: (id: string, isActive: boolean) =>
    apiFetch<{ partner: DeliveryPartner }>(
      `/api/admin/delivery-partners/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      },
    ),
  adminDeleteDeliveryPartner: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/delivery-partners/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Delivery Partner Portal
  partnerGetOrders: () =>
    apiFetch<{ partner: DeliveryPartner; orders: Order[] }>('/api/partner/orders'),
  partnerUpdateDeliveryStatus: (
    orderId: string,
    payload: { deliveryStatus: DeliveryTrackingStatus; trackingNote?: string },
  ) =>
    apiFetch<{ order: Order }>(`/api/partner/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
