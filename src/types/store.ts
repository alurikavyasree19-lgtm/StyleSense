export type UserRole = 'customer' | 'admin' | 'partner';

export type DeliveryTrackingStatus =
  | 'unassigned'
  | 'assigned'
  | 'picked_up'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered'
  | 'failed';

export type FitType = 'slim' | 'regular' | 'relaxed' | 'oversized';

export type BuildType = 'lean' | 'average' | 'athletic' | 'broad';

export type FitPreference = 'fitted' | 'regular' | 'loose';

export type OrderStatus = 'placed' | 'packed' | 'shipped' | 'delivered' | 'cancelled';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type PaymentMethod = 'card' | 'razorpay_test' | 'stripe_test' | 'cod';

export type DepartmentType = 'Women' | 'Girls' | 'Men' | 'Kids' | 'Footwear' | 'Accessories';

export type SilhouetteType =
  | 'coat'
  | 'blazer'
  | 'sweater'
  | 'shirt'
  | 'trousers'
  | 'jeans'
  | 'dress'
  | 'suit'
  | 'boots'
  | 'bag';

export interface ProductVariant {
  id: string;
  productId: string;
  size: string;
  stock: number;
  sku: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: string;
  department: DepartmentType;
  brand: string;
  description: string;
  price: number;
  discountPercent: number;
  effectivePrice: number;
  fitType: FitType;
  color: string;
  colorHex: string;
  tags: string[];
  images: string[];
  silhouette: SilhouetteType;
  ratingAvg: number;
  reviewCount: number;
  isFeatured: boolean;
  isActive: boolean;
  totalStock: number;
  variants: ProductVariant[];
  createdAt: string;
}

export interface SizeChartRow {
  id: string;
  category: string;
  size: string;
  minHeightCm: number;
  maxHeightCm: number;
  minWeightKg: number;
  maxWeightKg: number;
  chestCm: number;
  waistCm: number;
  hipCm: number;
  lengthCm: number;
  fitNotes: string;
  isActive?: boolean;
}

export interface SavedAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault?: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  addresses: SavedAddress[];
  heightCm: number | null;
  weightKg: number | null;
  chestCm: number | null;
  waistCm: number | null;
  hipCm: number | null;
  build: BuildType | null;
  fitPreference: FitPreference | null;
  isActive: boolean;
  createdAt: string;
}

export interface CartItem {
  id: string;
  productId: string;
  size: string;
  quantity: number;
  productName: string;
  productSlug: string;
  productCategory: string;
  productImage: string;
  color: string;
  colorHex: string;
  unitPrice: number;
  originalPrice: number;
  discountPercent: number;
  availableStock: number;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  productImage: string;
  size: string;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  status: OrderStatus;
  subtotal: number;
  discountAmount: number;
  couponCode: string | null;
  shippingFee: number;
  total: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paymentReference: string | null;
  paymentLast4: string;
  shippingName: string;
  shippingPhone: string | null;
  shippingEmail: string | null;
  shippingAddress: string;
  shippingCity: string;
  shippingState: string | null;
  shippingPostal: string;
  deliveryPartnerId?: string | null;
  deliveryPartnerName?: string | null;
  deliveryPartnerPhone?: string | null;
  deliveryStatus?: DeliveryTrackingStatus;
  deliveryTrackingNote?: string | null;
  deliveryUpdatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  fitFeedback: 'runs_small' | 'true_to_size' | 'runs_large';
  comment: string;
  createdAt: string;
}

export interface SizeRecommendation {
  recommendedSize: string;
  confidence: number;
  fitSummary: string;
  aiInsight?: string;
  source?: 'gemini' | 'grading';
  needsMoreInfo?: boolean;
  missingFieldsMessage?: string;
  alternativeSize: string | null;
  inStock: boolean;
  alternativeInStock: boolean;
  warnings: string[];
  disclaimer: string;
  chartRow: SizeChartRow | null;
}

export interface OutfitSuggestionItem {
  product: Product;
  roleInOutfit: string;
  stylingReason: string;
  defaultSize: string;
}

export interface OutfitSuggestionResult {
  anchorProductId: string;
  occasion: string;
  stylistNote: string;
  source: 'gemini' | 'fallback' | 'cache';
  items: OutfitSuggestionItem[];
}

export interface ChatStylistResponse {
  reply: string;
  source: 'gemini' | 'fallback';
  products: Product[];
}

export interface CouponRecord {
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  discountPercent: number;
  minSubtotal: number;
  expiryDate: string | null;
  usageLimit: number | null;
  usedCount: number;
  active: boolean;
}

export interface AdminCustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  city: string | null;
  isActive: boolean;
  orderCount: number;
  totalSpent: number;
  createdAt: string;
}

export interface DeliveryPartner {
  id: string;
  name: string;
  phone: string;
  email: string;
  loginId: string;
  profileImage: string;
  address: string;
  vehicleType: string;
  serviceZone: string;
  activeOrders: number;
  deliveredOrders: number;
  onTimeRate: number;
  isActive: boolean;
  hasPassword: boolean;
  createdAt: string;
}

export interface AdminSalesSummary {
  totalRevenue: number;
  totalOrders: number;
  pendingOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  activeDeliveryPartners: number;
  averageOrderValue: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalProducts: number;
  totalCustomers: number;
  ordersByStatus: Record<string, number>;
  revenueByCategory: Array<{ category: string; revenue: number; units: number }>;
  monthlyRevenue: Array<{ month: string; revenue: number; orders: number }>;
  dailyOrders: Array<{ day: string; orders: number; revenue: number }>;
  topSellingProducts: Array<{ productId: string; productName: string; units: number; revenue: number }>;
  lowStockProducts: Array<{ id: string; name: string; category: string; size: string; stock: number }>;
  recentOrders: Order[];
}
