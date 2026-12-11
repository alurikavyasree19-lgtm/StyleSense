import { useEffect, useState } from 'react';
import {
  BarChart3,
  Box,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  DollarSign,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MapPin,
  PackageCheck,
  Pencil,
  Phone,
  Plus,
  Ruler,
  Search,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  Upload,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api.ts';
import { formatInr } from '../lib/format.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ProductVisual } from '../components/ProductVisual.tsx';
import type {
  AdminCustomerRecord,
  AdminSalesSummary,
  CouponRecord,
  DeliveryPartner,
  DeliveryTrackingStatus,
  DepartmentType,
  FitType,
  Order,
  OrderStatus,
  Product,
  SilhouetteType,
  SizeChartRow,
} from '../types/store.ts';

type AdminTab = 'summary' | 'products' | 'partners' | 'charts' | 'orders' | 'customers' | 'coupons';

const DELIVERY_TRACKING_STEPS: Array<{ key: DeliveryTrackingStatus; label: string }> = [
  { key: 'assigned', label: 'Assigned' },
  { key: 'picked_up', label: 'Picked Up' },
  { key: 'in_transit', label: 'In Transit' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' },
];

function getDeliveryBadge(status?: DeliveryTrackingStatus): { label: string; badgeClass: string } {
  switch (status) {
    case 'delivered':
      return { label: 'Delivered', badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
    case 'out_for_delivery':
      return { label: 'Out for Delivery', badgeClass: 'bg-sky-100 text-sky-900 border-sky-300' };
    case 'in_transit':
      return { label: 'In Transit', badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300' };
    case 'picked_up':
      return { label: 'Picked Up', badgeClass: 'bg-amber-100 text-amber-900 border-amber-300' };
    case 'assigned':
      return { label: 'Assigned', badgeClass: 'bg-[#EFE6D8] text-[#171717] border-[#D8C7B2]' };
    case 'failed':
      return { label: 'Delivery Issue', badgeClass: 'bg-rose-100 text-rose-900 border-rose-300' };
    default:
      return { label: 'Unassigned', badgeClass: 'bg-white text-[#777777] border-[#E9DDCD]' };
  }
}

const DEPARTMENTS: DepartmentType[] = ['Women', 'Girls', 'Men', 'Kids', 'Footwear', 'Accessories'];
const CATEGORIES = [
  'Outerwear',
  'Knitwear & Tops',
  'Trousers & Denim',
  'Dresses & Suits',
  'Footwear & Bags',
];

const ALL_STANDARD_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;

const COLOR_PRESETS = [
  { name: 'Charcoal', hex: '#334155' },
  { name: 'Obsidian', hex: '#171717' },
  { name: 'Ivory', hex: '#F8FAFC' },
  { name: 'Camel', hex: '#9C765A' },
  { name: 'Oxblood', hex: '#881337' },
  { name: 'Ink Navy', hex: '#1E293B' },
  { name: 'Sage', hex: '#475569' },
  { name: 'Stone', hex: '#CBD5E1' },
];

type StockQualityLevel = 'healthy' | 'low' | 'out';

function getStockQuality(prod: Product): {
  level: StockQualityLevel;
  label: string;
  badgeClass: string;
} {
  if (prod.totalStock === 0) {
    return {
      level: 'out',
      label: 'Out of Stock',
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    };
  }
  const hasLowVariant = prod.variants.some((v) => v.stock <= 2);
  if (prod.totalStock < 10 || hasLowVariant) {
    return {
      level: 'low',
      label: 'Low Stock Alert',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }
  return {
    level: 'healthy',
    label: 'Healthy Stock',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  };
}

export function AdminPage() {
  const { user, navigate, showToast } = useStore();
  const [tab, setTab] = useState<AdminTab>('summary');

  const [summary, setSummary] = useState<AdminSalesSummary | null>(null);
  const [codEnabled, setCodEnabled] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [charts, setCharts] = useState<SizeChartRow[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [deliveryPartners, setDeliveryPartners] = useState<DeliveryPartner[]>([]);
  const [loading, setLoading] = useState(true);

  // Delivery partner create, edit, profile & tracking state
  const [showCreateDp, setShowCreateDp] = useState(true);
  const [dpSearch, setDpSearch] = useState('');
  const [dpStatusFilter, setDpStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [dpName, setDpName] = useState('');
  const [dpPhone, setDpPhone] = useState('+91 ');
  const [dpEmail, setDpEmail] = useState('');
  const [dpPassword, setDpPassword] = useState('');
  const [dpShowPwd, setDpShowPwd] = useState(false);
  const [dpLoginId, setDpLoginId] = useState('');
  const [dpProfileImage, setDpProfileImage] = useState('');
  const [dpAddress, setDpAddress] = useState('');
  const [dpVehicle, setDpVehicle] = useState('Priority Courier Van');
  const [dpZone, setDpZone] = useState('');
  const [dpIsActive, setDpIsActive] = useState(true);
  const [uploadingDpImg, setUploadingDpImg] = useState(false);
  const [creatingDp, setCreatingDp] = useState(false);
  const [createdDpCredentials, setCreatedDpCredentials] = useState<{
    name: string;
    email: string;
    loginId: string;
    password: string;
  } | null>(null);

  // Edit delivery partner state
  const [editingDpId, setEditingDpId] = useState<string | null>(null);
  const [editDpName, setEditDpName] = useState('');
  const [editDpPhone, setEditDpPhone] = useState('');
  const [editDpEmail, setEditDpEmail] = useState('');
  const [editDpLoginId, setEditDpLoginId] = useState('');
  const [editDpNewPassword, setEditDpNewPassword] = useState('');
  const [editDpProfileImage, setEditDpProfileImage] = useState('');
  const [editDpAddress, setEditDpAddress] = useState('');
  const [editDpVehicle, setEditDpVehicle] = useState('');
  const [editDpZone, setEditDpZone] = useState('');
  const [editDpIsActive, setEditDpIsActive] = useState(true);
  const [savingDpEdit, setSavingDpEdit] = useState(false);

  // View partner profile & assigned orders state
  const [viewingPartner, setViewingPartner] = useState<DeliveryPartner | null>(null);
  const [viewingPartnerOrders, setViewingPartnerOrders] = useState<Order[]>([]);
  const [loadingPartnerProfile, setLoadingPartnerProfile] = useState(false);
  const [assignOrderId, setAssignOrderId] = useState('');
  const [orderTrackingDrafts, setOrderTrackingDrafts] = useState<
    Record<string, { partnerId: string; deliveryStatus: DeliveryTrackingStatus; note: string }>
  >({});

  // Product management filters
  const [prodSearch, setProdSearch] = useState('');
  const [prodDeptFilter, setProdDeptFilter] = useState<'All' | DepartmentType>('All');
  const [prodAvailFilter, setProdAvailFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [prodStockFilter, setProdStockFilter] = useState<'all' | StockQualityLevel>('all');

  // Order & customer filters
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [customerSearch, setCustomerSearch] = useState('');

  // Create Product form
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDepartment, setNewDepartment] = useState<DepartmentType>('Women');
  const [newCategory, setNewCategory] = useState('Outerwear');
  const [newBrand, setNewBrand] = useState('StyleSense Atelier');
  const [newPrice, setNewPrice] = useState('3490');
  const [newDiscount, setNewDiscount] = useState('0');
  const [newFit, setNewFit] = useState<FitType>('regular');
  const [newColor, setNewColor] = useState('Charcoal');
  const [newColorHex, setNewColorHex] = useState('#334155');
  const [newSilhouette, setNewSilhouette] = useState<SilhouetteType>('coat');
  const [newTags, setNewTags] = useState('office, minimalist, tailored');
  const [newDesc, setNewDesc] = useState('');
  const [newImages, setNewImages] = useState<string[]>([
    '/src/assets/images/cat_outerwear_trench_1796707861117.jpg',
  ]);
  const [newImageUrlInput, setNewImageUrlInput] = useState('');
  const [newIsActive, setNewIsActive] = useState(true);
  const [newIsFeatured, setNewIsFeatured] = useState(false);
  const [newSizeStocks, setNewSizeStocks] = useState<Record<string, number>>({
    XS: 4,
    S: 6,
    M: 8,
    L: 6,
    XL: 4,
    XXL: 3,
  });
  const [uploadingImg, setUploadingImg] = useState(false);
  const [creating, setCreating] = useState(false);

  // Edit Product form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDepartment, setEditDepartment] = useState<DepartmentType>('Women');
  const [editCategory, setEditCategory] = useState('Outerwear');
  const [editBrand, setEditBrand] = useState('');
  const [editPrice, setEditPrice] = useState('0');
  const [editDiscount, setEditDiscount] = useState('0');
  const [editFit, setEditFit] = useState<FitType>('regular');
  const [editColor, setEditColor] = useState('');
  const [editColorHex, setEditColorHex] = useState('#334155');
  const [editSilhouette, setEditSilhouette] = useState<SilhouetteType>('coat');
  const [editTags, setEditTags] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editImages, setEditImages] = useState<string[]>([]);
  const [editImageUrlInput, setEditImageUrlInput] = useState('');
  const [editFeatured, setEditFeatured] = useState(false);
  const [editIsActive, setEditIsActive] = useState(true);
  const [editSizeStocks, setEditSizeStocks] = useState<Record<string, number>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Size Charts
  const [chartCategory, setChartCategory] = useState('Outerwear');
  const [chartEdits, setChartEdits] = useState<Record<string, SizeChartRow>>({});
  const [newChartSize, setNewChartSize] = useState('XXL');
  const [newChartMinH, setNewChartMinH] = useState('184');
  const [newChartMaxH, setNewChartMaxH] = useState('196');
  const [newChartMinW, setNewChartMinW] = useState('92');
  const [newChartMaxW, setNewChartMaxW] = useState('108');
  const [newChartChest, setNewChartChest] = useState('114');
  const [newChartWaist, setNewChartWaist] = useState('98');
  const [newChartHip, setNewChartHip] = useState('114');
  const [newChartLen, setNewChartLen] = useState('78');

  // Stock edits
  const [stockEdits, setStockEdits] = useState<Record<string, number>>({});

  // Create coupon form
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponVal, setCouponVal] = useState('15');
  const [couponMin, setCouponMin] = useState('1999');
  const [couponExpiry, setCouponExpiry] = useState('');
  const [couponLimit, setCouponLimit] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sumRes, prodRes, chartRes, ordRes, custRes, coupRes, dpRes] = await Promise.all([
        api.adminSummary(),
        api.listProducts({ includeInactive: true }),
        api.getSizeCharts(undefined, true),
        api.adminGetOrders(),
        api.adminGetCustomers(),
        api.adminGetCoupons(),
        api.adminGetDeliveryPartners(),
      ]);
      setSummary(sumRes.summary);
      setCodEnabled(sumRes.codEnabled);
      setProducts(prodRes.products);
      setCharts(chartRes.sizeCharts);
      setOrders(ordRes.orders);
      setCustomers(custRes.customers);
      setCoupons(coupRes.coupons);
      setDeliveryPartners(dpRes.partners);

      const initialStock: Record<string, number> = {};
      prodRes.products.forEach((p) =>
        p.variants.forEach((v) => {
          initialStock[v.id] = v.stock;
        }),
      );
      setStockEdits(initialStock);

      const initialCharts: Record<string, SizeChartRow> = {};
      chartRes.sizeCharts.forEach((c) => {
        initialCharts[c.id] = { ...c };
      });
      setChartEdits(initialCharts);

      const initialTracking: Record<string, { partnerId: string; deliveryStatus: DeliveryTrackingStatus; note: string }> = {};
      ordRes.orders.forEach((o) => {
        initialTracking[o.id] = {
          partnerId: o.deliveryPartnerId || '',
          deliveryStatus: o.deliveryStatus || 'unassigned',
          note: o.deliveryTrackingNote || '',
        };
      });
      setOrderTrackingDrafts(initialTracking);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load admin data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAll();
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  if (!user || user.role !== 'admin') {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl my-12">
        <h1 className="font-serif text-3xl font-semibold text-[#171717]">Administrator Access Only</h1>
        <p className="mt-2 text-sm text-[#777777]">
          Please sign in with an administrator account to access inventory, reports, and order controls.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-6 px-6 py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer"
        >
          Sign In as Admin
        </button>
      </main>
    );
  }

  const handleToggleCod = async () => {
    try {
      const res = await api.adminUpdateSettings({ codEnabled: !codEnabled });
      setCodEnabled(res.codEnabled);
      showToast(`Cash on Delivery ${res.codEnabled ? 'enabled' : 'disabled'}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update COD setting.', 'error');
    }
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.adminUploadImage(dataUrl);
      setNewImages((prev) => (prev.length === 1 && prev[0].includes('cat_outerwear_trench') ? [res.url] : [...prev, res.url]));
      showToast('Product image uploaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const toggleCreateSize = (size: string) => {
    setNewSizeStocks((prev) => {
      const next = { ...prev };
      if (size in next) {
        if (Object.keys(next).length <= 1) return prev;
        delete next[size];
      } else {
        next[size] = 5;
      }
      return next;
    });
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const variantsPayload = Object.entries(newSizeStocks).map(([size, stock]) => ({
      size,
      stock: Math.max(0, Math.floor(Number(stock) || 0)),
    }));
    if (variantsPayload.length === 0) {
      showToast('Please select at least one size (e.g. M or XS–XXL).', 'error');
      return;
    }
    setCreating(true);
    try {
      await api.adminCreateProduct({
        name: newName,
        department: newDepartment,
        category: newCategory,
        brand: newBrand,
        price: Number(newPrice),
        discountPercent: Number(newDiscount),
        fitType: newFit,
        color: newColor,
        colorHex: newColorHex,
        silhouette: newSilhouette,
        tags: newTags.split(',').map((t) => t.trim()).filter(Boolean),
        description: newDesc || 'Tailored StyleSense garment.',
        images: newImages.filter(Boolean),
        isActive: newIsActive,
        isFeatured: newIsFeatured,
        variants: variantsPayload,
      });
      showToast('New product added to catalog.', 'success');
      setShowCreate(false);
      setNewName('');
      setNewDesc('');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create product.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const startEditing = (prod: Product) => {
    if (editingId === prod.id) {
      setEditingId(null);
      return;
    }
    setEditingId(prod.id);
    setEditName(prod.name);
    setEditDepartment(prod.department);
    setEditCategory(prod.category);
    setEditBrand(prod.brand);
    setEditPrice(String(prod.price));
    setEditDiscount(String(prod.discountPercent));
    setEditFit(prod.fitType);
    setEditColor(prod.color);
    setEditColorHex(prod.colorHex);
    setEditSilhouette(prod.silhouette);
    setEditTags(prod.tags.join(', '));
    setEditDesc(prod.description);
    setEditImages(prod.images.length > 0 ? [...prod.images] : []);
    setEditImageUrlInput('');
    setEditFeatured(prod.isFeatured);
    setEditIsActive(prod.isActive);
    const sizeMap: Record<string, number> = {};
    prod.variants.forEach((v) => {
      sizeMap[v.size] = v.stock;
    });
    setEditSizeStocks(sizeMap);
  };

  const toggleEditSize = (size: string) => {
    setEditSizeStocks((prev) => {
      const next = { ...prev };
      if (size in next) {
        if (Object.keys(next).length <= 1) return prev;
        delete next[size];
      } else {
        next[size] = 5;
      }
      return next;
    });
  };

  const handleEditImageFile = async (e: React.ChangeEvent<HTMLInputElement>, replaceFirst = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.adminUploadImage(dataUrl);
      setEditImages((prev) => (replaceFirst ? [res.url, ...prev.slice(1)] : [...prev, res.url]));
      showToast('Updated product image uploaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    const variantsPayload = Object.entries(editSizeStocks).map(([size, stock]) => ({
      size,
      stock: Math.max(0, Math.floor(Number(stock) || 0)),
    }));
    setSavingEdit(true);
    try {
      await api.adminUpdateProduct(editingId, {
        name: editName,
        department: editDepartment,
        category: editCategory,
        brand: editBrand,
        price: Number(editPrice),
        discountPercent: Number(editDiscount),
        fitType: editFit,
        color: editColor,
        colorHex: editColorHex,
        silhouette: editSilhouette,
        tags: editTags.split(',').map((t) => t.trim()).filter(Boolean),
        description: editDesc,
        images: editImages.filter(Boolean),
        isFeatured: editFeatured,
        isActive: editIsActive,
        variants: variantsPayload,
      });
      showToast('Product details, sizes, and stock updated.', 'success');
      setEditingId(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update product.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDpPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>, forEdit = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDpImg(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read partner photo.'));
        reader.readAsDataURL(file);
      });
      const res = await api.adminUploadImage(dataUrl);
      if (forEdit) {
        setEditDpProfileImage(res.url);
      } else {
        setDpProfileImage(res.url);
      }
      showToast('Partner profile photo uploaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo upload failed.', 'error');
    } finally {
      setUploadingDpImg(false);
    }
  };

  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
    let pwd = 'SSDP!';
    for (let i = 0; i < 7; i += 1) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return pwd;
  };

  const handleCreateDeliveryPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingDp(true);
    try {
      const created = await api.adminCreateDeliveryPartner({
        name: dpName,
        phone: dpPhone,
        email: dpEmail,
        password: dpPassword,
        loginId: dpLoginId || undefined,
        profileImage: dpProfileImage || undefined,
        address: dpAddress,
        vehicleType: dpVehicle,
        serviceZone: dpZone,
        isActive: dpIsActive,
      });
      setCreatedDpCredentials({
        name: created.partner.name,
        email: created.partner.email,
        loginId: created.partner.loginId,
        password: dpPassword,
      });
      setDpName('');
      setDpPhone('+91 ');
      setDpEmail('');
      setDpPassword('');
      setDpLoginId('');
      setDpProfileImage('');
      setDpAddress('');
      setDpZone('');
      setDpIsActive(true);
      showToast(`Delivery partner "${created.partner.name}" added.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add delivery partner.', 'error');
    } finally {
      setCreatingDp(false);
    }
  };

  const startEditingPartner = (dp: DeliveryPartner) => {
    if (editingDpId === dp.id) {
      setEditingDpId(null);
      return;
    }
    setEditingDpId(dp.id);
    setEditDpName(dp.name);
    setEditDpPhone(dp.phone);
    setEditDpEmail(dp.email);
    setEditDpLoginId(dp.loginId);
    setEditDpNewPassword('');
    setEditDpProfileImage(dp.profileImage);
    setEditDpAddress(dp.address);
    setEditDpVehicle(dp.vehicleType);
    setEditDpZone(dp.serviceZone);
    setEditDpIsActive(dp.isActive);
  };

  const handleUpdateDeliveryPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDpId) return;
    setSavingDpEdit(true);
    try {
      const updated = await api.adminUpdateDeliveryPartner(editingDpId, {
        name: editDpName,
        phone: editDpPhone,
        email: editDpEmail,
        loginId: editDpLoginId,
        newPassword: editDpNewPassword || undefined,
        profileImage: editDpProfileImage,
        address: editDpAddress,
        vehicleType: editDpVehicle,
        serviceZone: editDpZone,
        isActive: editDpIsActive,
      });
      if (viewingPartner?.id === editingDpId) {
        setViewingPartner(updated.partner);
      }
      setEditingDpId(null);
      showToast(`Updated "${updated.partner.name}".`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update partner details.', 'error');
    } finally {
      setSavingDpEdit(false);
    }
  };

  const handleToggleDeliveryPartner = async (dp: DeliveryPartner) => {
    try {
      const updated = await api.adminToggleDeliveryPartner(dp.id, !dp.isActive);
      if (viewingPartner?.id === dp.id) {
        setViewingPartner(updated.partner);
      }
      showToast(`${dp.name} marked ${!dp.isActive ? 'active' : 'inactive'}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update delivery partner.', 'error');
    }
  };

  const handleDeleteDeliveryPartner = async (dp: DeliveryPartner) => {
    try {
      await api.adminDeleteDeliveryPartner(dp.id);
      if (viewingPartner?.id === dp.id) {
        setViewingPartner(null);
        setViewingPartnerOrders([]);
      }
      if (editingDpId === dp.id) setEditingDpId(null);
      showToast(`Removed delivery partner "${dp.name}".`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete delivery partner.', 'error');
    }
  };

  const openPartnerProfile = async (dp: DeliveryPartner) => {
    setLoadingPartnerProfile(true);
    setViewingPartner(dp);
    try {
      const res = await api.adminGetDeliveryPartnerProfile(dp.id);
      setViewingPartner(res.partner);
      setViewingPartnerOrders(res.orders);
      setAssignOrderId('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load partner profile.', 'error');
    } finally {
      setLoadingPartnerProfile(false);
    }
  };

  const handleOrderDeliveryUpdate = async (
    orderId: string,
    payload: { deliveryPartnerId?: string | null; deliveryStatus?: DeliveryTrackingStatus; deliveryTrackingNote?: string },
  ) => {
    try {
      const res = await api.adminUpdateOrderDelivery(orderId, payload);
      showToast(`Updated delivery tracking for #${res.order.orderNumber}.`, 'success');
      await loadAll();
      if (viewingPartner) {
        const prof = await api.adminGetDeliveryPartnerProfile(viewingPartner.id);
        setViewingPartner(prof.partner);
        setViewingPartnerOrders(prof.orders);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order delivery.', 'error');
    }
  };

  const handleToggleProductActive = async (prod: Product) => {
    try {
      await api.adminToggleProductActive(prod.id, !prod.isActive);
      showToast(`${prod.name} ${!prod.isActive ? 'activated' : 'deactivated'}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to change status.', 'error');
    }
  };

  const handleSaveStock = async (variantId: string) => {
    const stock = stockEdits[variantId] ?? 0;
    try {
      await api.adminUpdateVariantStock(variantId, stock);
      showToast('Variant stock updated.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Stock update failed.', 'error');
    }
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    try {
      const res = await api.adminDeleteProduct(id);
      showToast(
        res.archivedStockZeroed
          ? `"${name}" has order history — deactivated & stock zeroed.`
          : `Removed "${name}".`,
      );
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleCreateSizeChart = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.adminCreateSizeChart({
        category: chartCategory,
        size: newChartSize.trim().toUpperCase(),
        minHeightCm: Number(newChartMinH),
        maxHeightCm: Number(newChartMaxH),
        minWeightKg: Number(newChartMinW),
        maxWeightKg: Number(newChartMaxW),
        chestCm: Number(newChartChest),
        waistCm: Number(newChartWaist),
        hipCm: Number(newChartHip),
        lengthCm: Number(newChartLen),
        fitNotes: 'Admin-added grading row.',
      });
      showToast(`Added ${chartCategory} Size ${newChartSize.toUpperCase()}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add size chart row.', 'error');
    }
  };

  const handleSaveChartRow = async (rowId: string, overrideActive?: boolean) => {
    const row = chartEdits[rowId];
    if (!row) return;
    try {
      await api.adminUpdateSizeChart(rowId, {
        ...row,
        isActive: overrideActive !== undefined ? overrideActive : row.isActive,
      });
      showToast(`Saved ${row.category} Size ${row.size} grading.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save size chart.', 'error');
    }
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await api.adminUpdateOrderStatus(orderId, status);
      showToast(`Order status updated to ${status}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order.', 'error');
    }
  };

  const handleToggleCustomer = async (c: AdminCustomerRecord) => {
    try {
      await api.adminSetCustomerStatus(c.id, !c.isActive);
      showToast(`${c.name} ${!c.isActive ? 'activated' : 'deactivated'}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update customer.', 'error');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.adminCreateCoupon({
        code: couponCode,
        discountType: couponType,
        discountValue: Number(couponVal),
        minSubtotal: Number(couponMin || 0),
        expiryDate: couponExpiry || undefined,
        usageLimit: couponLimit ? Number(couponLimit) : undefined,
      });
      setCouponCode('');
      showToast('Coupon saved.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save coupon.', 'error');
    }
  };

  const handleToggleCoupon = async (c: CouponRecord) => {
    try {
      await api.adminToggleCoupon(c.code, !c.active);
      showToast(`${c.code} ${!c.active ? 'activated' : 'deactivated'}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to toggle coupon.', 'error');
    }
  };

  const filteredCharts = charts.filter((c) => c.category === chartCategory);
  const filteredProducts = products.filter((p) => {
    const q = prodSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.color.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    const matchDept = prodDeptFilter === 'All' || p.department === prodDeptFilter;
    const matchAvail =
      prodAvailFilter === 'all' ||
      (prodAvailFilter === 'active' && p.isActive) ||
      (prodAvailFilter === 'inactive' && !p.isActive);
    const quality = getStockQuality(p).level;
    const matchStock = prodStockFilter === 'all' || quality === prodStockFilter;
    return matchQ && matchDept && matchAvail && matchStock;
  });

  const filteredOrders = orders.filter((o) => {
    const matchStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
    const q = orderSearch.trim().toLowerCase();
    const matchQuery =
      !q ||
      o.orderNumber.toLowerCase().includes(q) ||
      (o.customerName || o.shippingName).toLowerCase().includes(q) ||
      (o.customerEmail || '').toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });
  const filteredPartners = deliveryPartners.filter((dp) => {
    const q = dpSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      dp.name.toLowerCase().includes(q) ||
      dp.email.toLowerCase().includes(q) ||
      dp.phone.toLowerCase().includes(q) ||
      dp.loginId.toLowerCase().includes(q) ||
      dp.serviceZone.toLowerCase().includes(q) ||
      dp.address.toLowerCase().includes(q);
    const matchStatus =
      dpStatusFilter === 'all' ||
      (dpStatusFilter === 'active' && dp.isActive) ||
      (dpStatusFilter === 'inactive' && !dp.isActive);
    return matchQ && matchStatus;
  });

  const filteredCustomers = customers.filter((c) => {
    const q = customerSearch.trim().toLowerCase();
    return (
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.city || '').toLowerCase().includes(q)
    );
  });

  return (
    <main className="w-full px-4 sm:px-6 lg:px-8 py-10">
      <div className="pb-6 border-b border-[#D8C7B2] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
            StyleSense Management Console
          </p>
          <h1 className="mt-1 font-serif text-4xl font-semibold text-[#171717]">Admin Dashboard</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'summary', label: 'Analytics & Reports', icon: BarChart3 },
              { id: 'products', label: 'Product Management', icon: Box },
              { id: 'partners', label: 'Delivery Partners', icon: Truck },
              { id: 'orders', label: 'Orders & Tracking', icon: ClipboardList },
              { id: 'charts', label: 'Size Charts', icon: Ruler },
              { id: 'customers', label: 'Customers', icon: Users },
              { id: 'coupons', label: 'Coupons', icon: Tag },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#171717] text-white border-[#171717]'
                    : 'bg-white text-[#333333] border-[#E9DDCD] hover:border-[#9C765A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="mt-8 h-64 bg-[#FAF7F2] animate-pulse border border-[#E9DDCD] rounded-xl" />
      ) : (
        <>
          {/* TAB 1: ANALYTICS & REPORTS */}
          {tab === 'summary' && summary && (
            <div className="mt-8 space-y-8">
              {/* 8 Core Requested KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#6B625A] font-semibold">
                      Total Customers
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#171717]">
                      {summary.totalCustomers}
                    </div>
                    <div className="mt-1 text-[11px] text-[#777777]">Registered client profiles</div>
                  </div>
                  <div className="p-2.5 bg-[#EFE6D8] border border-[#D8C7B2] rounded-lg text-[#8F684C]">
                    <Users className="w-4 h-4" />
                  </div>
                </div>

                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#6B625A] font-semibold">
                      Total Products
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#171717]">
                      {summary.totalProducts}
                    </div>
                    <div className="mt-1 text-[11px] text-[#777777]">
                      {summary.lowStockCount} low · {summary.outOfStockCount} out
                    </div>
                  </div>
                  <div className="p-2.5 bg-[#EFE6D8] border border-[#D8C7B2] rounded-lg text-[#8F684C]">
                    <Box className="w-4 h-4" />
                  </div>
                </div>

                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#6B625A] font-semibold">
                      Total Orders
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#171717]">
                      {summary.totalOrders}
                    </div>
                    <div className="mt-1 text-[11px] font-mono tabular-nums text-[#777777]">
                      Avg {formatInr(summary.averageOrderValue)}
                    </div>
                  </div>
                  <div className="p-2.5 bg-[#EFE6D8] border border-[#D8C7B2] rounded-lg text-[#8F684C]">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                </div>

                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#6B625A] font-semibold">
                      Pending Orders
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-amber-900">
                      {summary.pendingOrders}
                    </div>
                    <div className="mt-1 text-[11px] text-[#777777]">Placed &amp; packed awaiting dispatch</div>
                  </div>
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-800">
                    <Clock className="w-4 h-4" />
                  </div>
                </div>

                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#6B625A] font-semibold">
                      Complete Deliveries
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-emerald-900">
                      {summary.deliveredOrders}
                    </div>
                    <div className="mt-1 text-[11px] text-[#777777]">Successfully fulfilled orders</div>
                  </div>
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800">
                    <PackageCheck className="w-4 h-4" />
                  </div>
                </div>

                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#6B625A] font-semibold">
                      Cancelled Orders
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-rose-900">
                      {summary.cancelledOrders}
                    </div>
                    <div className="mt-1 text-[11px] text-[#777777]">Stock automatically restored</div>
                  </div>
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800">
                    <XCircle className="w-4 h-4" />
                  </div>
                </div>

                <div className="bg-[#1C1917] text-[#FAF6EE] border border-[#3B332C] rounded-xl p-5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#D1A983] font-semibold">
                      Total Revenue
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-white">
                      {formatInr(summary.totalRevenue)}
                    </div>
                    <div className="mt-1 text-[11px] text-[#CFC3B4]">Verified paid orders</div>
                  </div>
                  <div className="p-2.5 bg-[#2A241F] border border-[#443A32] rounded-lg text-[#D1A983]">
                    <DollarSign className="w-4 h-4" />
                  </div>
                </div>

                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#6B625A] font-semibold">
                      Active Delivery Partners
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#171717]">
                      {summary.activeDeliveryPartners}
                    </div>
                    <div className="mt-1 text-[11px] text-[#777777]">
                      Of {deliveryPartners.length} registered couriers
                    </div>
                  </div>
                  <div className="p-2.5 bg-[#EFE6D8] border border-[#D8C7B2] rounded-lg text-[#8F684C]">
                    <Truck className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {/* Payment & Stock Quick Operational Strip */}
              <div className="bg-[#FAF7F2] border border-[#D8C7B2] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="font-semibold text-[#171717]">Fulfillment Breakdown:</span>
                  {Object.entries(summary.ordersByStatus).map(([st, count]) => (
                    <span
                      key={st}
                      className="px-2.5 py-1 bg-[#FAF6EE] border border-[#D8C7B2] rounded font-mono capitalize"
                    >
                      {st}: <strong>{count}</strong>
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[#6B625A]">Cash on Delivery:</span>
                  <button
                    type="button"
                    onClick={handleToggleCod}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      codEnabled
                        ? 'bg-[#171717] text-white'
                        : 'bg-[#FAF6EE] border border-[#D8C7B2] text-[#777777]'
                    }`}
                  >
                    {codEnabled ? 'COD Enabled' : 'COD Disabled'}
                  </button>
                </div>
              </div>

              {/* Primary Graph: Receive Order & Sales Revenue Graph */}
              <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#E9DDCD]">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
                      Live Daily Telemetry
                    </p>
                    <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[#171717]">
                      Received Orders &amp; Sales Revenue Graph
                    </h2>
                  </div>
                  <span className="text-xs font-mono text-[#777777]">
                    Orders Count vs Sales (₹) over recent days
                  </span>
                </div>
                <div className="mt-5 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={summary.dailyOrders}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E9DDCD" />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#524941' }} />
                      <YAxis
                        yAxisId="revenue"
                        tick={{ fontSize: 11, fill: '#524941' }}
                        tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                      />
                      <YAxis
                        yAxisId="orders"
                        orientation="right"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#171717' }}
                      />
                      <Tooltip
                        formatter={(val, name) =>
                          name === 'Sales Revenue (₹)'
                            ? [formatInr(Number(val ?? 0)), name]
                            : [Number(val ?? 0), name]
                        }
                        contentStyle={{ borderColor: '#D8C7B2', backgroundColor: '#FAF6EE', fontSize: '12px' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        yAxisId="revenue"
                        dataKey="revenue"
                        name="Sales Revenue (₹)"
                        fill="#9C765A"
                        radius={[4, 4, 0, 0]}
                        barSize={36}
                      />
                      <Line
                        yAxisId="orders"
                        type="monotone"
                        dataKey="orders"
                        name="Received Orders"
                        stroke="#171717"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#171717' }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Category & Monthly Revenue Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6">
                  <h2 className="font-serif text-2xl font-semibold text-[#171717]">
                    Category Revenue (₹)
                  </h2>
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary.revenueByCategory}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E9DDCD" />
                        <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#777777' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#777777' }} />
                        <Tooltip
                          formatter={(val) => [formatInr(Number(val ?? 0)), 'Revenue']}
                          contentStyle={{ borderColor: '#E9DDCD', fontSize: '12px' }}
                        />
                        <Bar dataKey="revenue" fill="#171717" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6">
                  <h2 className="font-serif text-2xl font-semibold text-[#171717]">
                    Monthly Revenue Trend (₹)
                  </h2>
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary.monthlyRevenue}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E9DDCD" />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#777777' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#777777' }} />
                        <Tooltip
                          formatter={(val) => [formatInr(Number(val ?? 0)), 'Revenue']}
                          contentStyle={{ borderColor: '#E9DDCD', fontSize: '12px' }}
                        />
                        <Bar dataKey="revenue" fill="#9C765A" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Active Delivery Partners Overview Card */}
              <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#E9DDCD]">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#9C765A] font-semibold">
                      Logistics &amp; Fleet Status
                    </p>
                    <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[#171717]">
                      Delivery Partners ({summary.activeDeliveryPartners} Active)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('partners')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer self-start sm:self-auto"
                  >
                    <Truck className="w-3.5 h-3.5 text-[#D1A983]" />
                    <span>+ Add / Manage Partners &amp; Tracking →</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF7F2] border-b border-[#E9DDCD] text-[#777777]">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Partner</th>
                        <th className="py-2.5 px-3 font-semibold">Credentials</th>
                        <th className="py-2.5 px-3 font-semibold">Service Area</th>
                        <th className="py-2.5 px-3 font-semibold">Active Orders</th>
                        <th className="py-2.5 px-3 font-semibold">On-Time SLA</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E9DDCD]/60">
                      {deliveryPartners.map((dp) => (
                        <tr key={dp.id}>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              {dp.profileImage ? (
                                <img
                                  src={dp.profileImage}
                                  alt={dp.name}
                                  className="w-8 h-8 rounded-full object-cover border border-[#D8C7B2]"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-[#1C1917] text-[#D1A983] flex items-center justify-center text-[11px] font-bold">
                                  {dp.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div className="font-semibold text-[#171717]">{dp.name}</div>
                                <div className="text-[#777777] font-mono text-[11px]">{dp.phone}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono font-semibold text-[#171717]">{dp.loginId}</div>
                            <div className="text-[11px] text-[#777777]">{dp.email}</div>
                          </td>
                          <td className="py-3 px-3 text-[#524941]">
                            <div>{dp.serviceZone}</div>
                            <div className="text-[11px] text-[#777777]">{dp.vehicleType}</div>
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums font-semibold">
                            {dp.activeOrders}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-emerald-900 font-semibold">
                            {dp.onTimeRate.toFixed(1)}%
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setTab('partners');
                                  openPartnerProfile(dp);
                                }}
                                className="px-2.5 py-1 rounded text-[11px] font-semibold border border-[#D8C7B2] bg-white text-[#171717] cursor-pointer"
                              >
                                View Orders
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleDeliveryPartner(dp)}
                                className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                  dp.isActive
                                    ? 'bg-emerald-900 text-white'
                                    : 'bg-[#FAF7F2] border border-[#D8C7B2] text-[#777777]'
                                }`}
                              >
                                {dp.isActive ? 'Active' : 'Inactive'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Top Selling Products */}
                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6">
                  <h2 className="font-serif text-2xl font-semibold text-[#171717]">
                    Top Selling Products
                  </h2>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E9DDCD] text-[#777777]">
                        <tr>
                          <th className="py-2 font-semibold">Product</th>
                          <th className="py-2 font-semibold">Units</th>
                          <th className="py-2 font-semibold text-right">Revenue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E9DDCD]/60 font-mono tabular-nums">
                        {summary.topSellingProducts.map((row) => (
                          <tr key={row.productId}>
                            <td className="py-2.5 font-sans font-medium text-[#171717]">
                              {row.productName}
                            </td>
                            <td className="py-2.5">{row.units}</td>
                            <td className="py-2.5 text-right">{formatInr(row.revenue)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Low Stock Alerts */}
                <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6">
                  <h2 className="font-serif text-2xl font-semibold text-[#171717]">
                    Low Stock Variants (≤ 2 left)
                  </h2>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E9DDCD] text-[#777777]">
                        <tr>
                          <th className="py-2 font-semibold">Product</th>
                          <th className="py-2 font-semibold">Size</th>
                          <th className="py-2 font-semibold text-right">Remaining</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E9DDCD]/60 font-mono tabular-nums">
                        {summary.lowStockProducts.map((row, idx) => (
                          <tr key={`${row.id}-${row.size}-${idx}`}>
                            <td className="py-2.5 font-sans font-medium text-[#171717]">
                              {row.name}
                            </td>
                            <td className="py-2.5">{row.size}</td>
                            <td className="py-2.5 text-right text-rose-900 font-semibold">
                              {row.stock}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRODUCT MANAGEMENT */}
          {tab === 'products' && (
            <div className="mt-8 space-y-6">
              {/* Top Toolbar: Counts + Catalog/Stock Filters + Add New Product CTA */}
              <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-[#171717]">
                      Catalog &amp; Product Management
                    </h2>
                    <p className="text-xs text-[#6B625A] font-mono tabular-nums mt-0.5">
                      Showing {filteredProducts.length} of {products.length} products ·{' '}
                      {products.filter((p) => p.isActive).length} available ·{' '}
                      {products.filter((p) => !p.isActive).length} unavailable
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreate((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer self-start md:self-auto"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showCreate ? 'Close Product Form' : '+ Add New Product'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                  <div className="lg:col-span-2 relative">
                    <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={prodSearch}
                      onChange={(e) => setProdSearch(e.target.value)}
                      placeholder="Search product name, color, brand, or category..."
                      className="w-full pl-9 pr-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                    />
                  </div>
                  <select
                    aria-label="Filter catalog department"
                    value={prodDeptFilter}
                    onChange={(e) => setProdDeptFilter(e.target.value as 'All' | DepartmentType)}
                    className="px-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                  >
                    <option value="All">All Catalogs</option>
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d} Catalog
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter product availability"
                    value={prodAvailFilter}
                    onChange={(e) =>
                      setProdAvailFilter(e.target.value as 'all' | 'active' | 'inactive')
                    }
                    className="px-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                  >
                    <option value="all">All Availability</option>
                    <option value="active">Available Only</option>
                    <option value="inactive">Unavailable / Hidden</option>
                  </select>
                  <select
                    aria-label="Filter stock quality"
                    value={prodStockFilter}
                    onChange={(e) => setProdStockFilter(e.target.value as 'all' | StockQualityLevel)}
                    className="px-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                  >
                    <option value="all">All Stock Quality</option>
                    <option value="healthy">Healthy Stock</option>
                    <option value="low">Low Stock Alert</option>
                    <option value="out">Out of Stock</option>
                  </select>
                </div>
              </div>

              {showCreate && (
                <form
                  onSubmit={handleCreateProduct}
                  className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E9DDCD]">
                    <div>
                      <h2 className="font-serif text-2xl font-semibold text-[#171717]">
                        Add New Product
                      </h2>
                      <p className="text-xs text-[#6B625A]">
                        Set catalog, price, discount %, description, sizes (XS–XXL), colors, stock, and photos.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#171717] cursor-pointer bg-white px-3 py-1.5 border border-[#D8C7B2] rounded-md">
                      <input
                        type="checkbox"
                        checked={newIsActive}
                        onChange={(e) => setNewIsActive(e.target.checked)}
                        className="accent-[#171717]"
                      />
                      <span>Available Immediately</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#333333] mb-1">
                        Product Name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Tailored Double-Breasted Velvet Blazer"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E9DDCD] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#333333] mb-1">
                        Catalog (Section)
                      </label>
                      <select
                        value={newDepartment}
                        onChange={(e) => setNewDepartment(e.target.value as DepartmentType)}
                        className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md bg-white"
                      >
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#333333] mb-1">
                        Category
                      </label>
                      <select
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md bg-white"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#333333] mb-1">
                        Price (₹)
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E9DDCD] rounded-md font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#333333] mb-1">
                        Discount (%) — Sale{' '}
                        <span className="font-mono text-[#8F684C]">
                          {formatInr(
                            Math.max(0, Number(newPrice || 0) * (1 - Number(newDiscount || 0) / 100)),
                          )}
                        </span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="90"
                        value={newDiscount}
                        onChange={(e) => setNewDiscount(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E9DDCD] rounded-md font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#333333] mb-1">Brand</label>
                      <input
                        type="text"
                        value={newBrand}
                        onChange={(e) => setNewBrand(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E9DDCD] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#333333] mb-1">
                        Fit Type
                      </label>
                      <select
                        value={newFit}
                        onChange={(e) => setNewFit(e.target.value as FitType)}
                        className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md bg-white"
                      >
                        <option value="slim">Slim</option>
                        <option value="regular">Regular</option>
                        <option value="relaxed">Relaxed</option>
                        <option value="oversized">Oversized</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#333333] mb-1">
                        Color Name
                      </label>
                      <input
                        type="text"
                        value={newColor}
                        onChange={(e) => setNewColor(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E9DDCD] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#333333] mb-1">
                        Color Swatch &amp; Quick Presets
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={newColorHex}
                          onChange={(e) => setNewColorHex(e.target.value)}
                          className="w-11 h-9 p-0.5 border border-[#E9DDCD] rounded-md bg-white shrink-0"
                        />
                        <div className="flex flex-wrap gap-1">
                          {COLOR_PRESETS.map((cp) => (
                            <button
                              key={cp.name}
                              type="button"
                              title={cp.name}
                              onClick={() => {
                                setNewColor(cp.name);
                                setNewColorHex(cp.hex);
                              }}
                              className="w-5 h-5 rounded-full border border-[#8F684C]/50 cursor-pointer"
                              style={{ backgroundColor: cp.hex }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#333333] mb-1">
                        Silhouette
                      </label>
                      <select
                        value={newSilhouette}
                        onChange={(e) => setNewSilhouette(e.target.value as SilhouetteType)}
                        className="w-full px-3 py-2 text-sm border border-[#E9DDCD] rounded-md bg-white"
                      >
                        {['coat', 'blazer', 'sweater', 'shirt', 'trousers', 'jeans', 'dress', 'suit', 'boots', 'bag'].map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#333333] mb-1">
                        Tags (comma separated)
                      </label>
                      <input
                        type="text"
                        value={newTags}
                        onChange={(e) => setNewTags(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E9DDCD] rounded-md"
                      />
                    </div>
                  </div>

                  {/* Sizes XS–XXL & Stock Quantities */}
                  <div className="p-4 bg-[#FAF7F2] border border-[#E9DDCD] rounded-lg space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#171717]">
                        Sizes &amp; Initial Stock (XS, S, M, L, XL, XXL)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setNewSizeStocks({ XS: 4, S: 6, M: 8, L: 6, XL: 4, XXL: 3 })
                        }
                        className="text-xs font-semibold text-[#9C765A] hover:underline cursor-pointer"
                      >
                        Enable All XS–XXL
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                      {ALL_STANDARD_SIZES.map((sz) => {
                        const enabled = sz in newSizeStocks;
                        return (
                          <div
                            key={sz}
                            className={`p-2.5 rounded-md border text-xs transition-colors ${
                              enabled
                                ? 'bg-white border-[#171717]'
                                : 'bg-[#FAF6EE]/60 border-[#E9DDCD] opacity-65'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 mb-1.5">
                              <button
                                type="button"
                                onClick={() => toggleCreateSize(sz)}
                                className="font-mono font-bold text-[#171717] cursor-pointer"
                              >
                                {sz}
                              </button>
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={() => toggleCreateSize(sz)}
                                aria-label={`Enable size ${sz}`}
                                className="accent-[#171717]"
                              />
                            </div>
                            {enabled && (
                              <input
                                type="number"
                                min={0}
                                value={newSizeStocks[sz]}
                                onChange={(e) =>
                                  setNewSizeStocks((prev) => ({
                                    ...prev,
                                    [sz]: Math.max(0, Number(e.target.value)),
                                  }))
                                }
                                aria-label={`Stock for size ${sz}`}
                                className="w-full px-2 py-1 border border-[#E9DDCD] rounded font-mono tabular-nums text-xs"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Product Images Upload & Live Thumbnails */}
                  <div className="p-4 bg-[#FAF7F2] border border-[#E9DDCD] rounded-lg space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#171717]">
                        Product Images (Upload File or Add Asset Path)
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#171717] bg-[#171717] text-white rounded cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploadingImg ? 'Uploading...' : 'Upload Photo'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleImageFile}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {newImages.map((imgUrl, idx) => (
                        <div
                          key={`${imgUrl}-${idx}`}
                          className="relative w-20 h-20 border border-[#D8C7B2] rounded-md overflow-hidden bg-white"
                        >
                          <img
                            src={imgUrl}
                            alt={`Preview ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          {newImages.length > 1 && (
                            <button
                              type="button"
                              aria-label="Remove image"
                              onClick={() =>
                                setNewImages((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="absolute top-1 right-1 p-0.5 bg-black/70 text-white rounded-full cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                      <div className="flex-1 min-w-[220px] flex gap-2">
                        <input
                          type="text"
                          value={newImageUrlInput}
                          onChange={(e) => setNewImageUrlInput(e.target.value)}
                          placeholder="/src/assets/images/... or /uploads/..."
                          className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#E9DDCD] rounded-md font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = newImageUrlInput.trim();
                            if (!val) return;
                            setNewImages((prev) => [...prev, val]);
                            setNewImageUrlInput('');
                          }}
                          className="px-3 py-1.5 text-xs font-semibold border border-[#E9DDCD] bg-white rounded-md cursor-pointer"
                        >
                          Add URL
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#333333] mb-1">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder="Fabric weight, drape notes, tailoring finish..."
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E9DDCD] rounded-md"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E9DDCD]">
                    <label className="inline-flex items-center gap-2 text-xs text-[#333333] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newIsFeatured}
                        onChange={(e) => setNewIsFeatured(e.target.checked)}
                        className="accent-[#171717]"
                      />
                      <span>Feature in Homepage Lookbook</span>
                    </label>
                    <button
                      type="submit"
                      disabled={creating}
                      className="px-6 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer"
                    >
                      {creating ? 'Saving...' : 'Create Product'}
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-4">
                {filteredProducts.map((prod) => {
                  const quality = getStockQuality(prod);
                  return (
                    <div
                      key={prod.id}
                      className={`bg-white border rounded-xl p-5 ${
                        prod.isActive ? 'border-[#E9DDCD]' : 'border-rose-200 bg-rose-50/30'
                      }`}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E9DDCD]/70">
                        <div className="flex items-center gap-4">
                          <ProductVisual
                            compact
                            src={prod.images[0]}
                            alt={prod.name}
                            silhouette={prod.silhouette}
                            colorHex={prod.colorHex}
                            colorName={prod.color}
                            className="w-16 h-16 border border-[#E9DDCD] rounded shrink-0"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#777777]">
                              <span className="font-semibold text-[#171717]">{prod.department}</span>
                              <span>· {prod.category}</span>
                              <span className="inline-flex items-center gap-1">
                                ·
                                <span
                                  className="inline-block w-2.5 h-2.5 rounded-full border border-[#8F684C]"
                                  style={{ backgroundColor: prod.colorHex }}
                                />
                                {prod.color}
                              </span>
                              <span>· {prod.fitType}</span>
                              <span
                                className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${quality.badgeClass}`}
                              >
                                {quality.label} ({prod.totalStock} pcs)
                              </span>
                              <span
                                className={`px-2 py-0.5 text-[10px] font-semibold rounded border inline-flex items-center gap-1 ${
                                  prod.isActive
                                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                    : 'bg-rose-50 text-rose-900 border-rose-200'
                                }`}
                              >
                                {prod.isActive ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3" /> Available
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3 h-3" /> Unavailable
                                  </>
                                )}
                              </span>
                            </div>
                            <h3 className="text-base font-semibold text-[#171717] mt-1">
                              {prod.name}
                            </h3>
                            <div className="text-xs font-mono tabular-nums text-[#333333]">
                              {formatInr(prod.effectivePrice)} (MRP {formatInr(prod.price)} ·{' '}
                              {prod.discountPercent}% off)
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleProductActive(prod)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E9DDCD] rounded-md hover:border-[#9C765A] cursor-pointer"
                          >
                            {prod.isActive ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            <span>{prod.isActive ? 'Set Unavailable' : 'Set Available'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditing(prod)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#171717] border border-[#E9DDCD] rounded-md hover:border-[#9C765A] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>{editingId === prod.id ? 'Close' : 'Edit Details'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(prod.id, prod.name)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-900 border border-rose-200 rounded-md hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      {editingId === prod.id && (
                        <form
                          onSubmit={handleUpdateProduct}
                          className="mt-4 p-5 bg-[#FAF7F2] border border-[#D8C7B2] rounded-xl space-y-4"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Product Name
                              </label>
                              <input
                                type="text"
                                required
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Catalog (Section)
                              </label>
                              <select
                                value={editDepartment}
                                onChange={(e) =>
                                  setEditDepartment(e.target.value as DepartmentType)
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white"
                              >
                                {DEPARTMENTS.map((d) => (
                                  <option key={d} value={d}>
                                    {d}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Category
                              </label>
                              <select
                                value={editCategory}
                                onChange={(e) => setEditCategory(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white"
                              >
                                {CATEGORIES.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Brand
                              </label>
                              <input
                                type="text"
                                value={editBrand}
                                onChange={(e) => setEditBrand(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Price (₹)
                              </label>
                              <input
                                type="number"
                                required
                                min="1"
                                value={editPrice}
                                onChange={(e) => setEditPrice(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Discount (%) — Sale{' '}
                                <span className="font-mono text-[#8F684C]">
                                  {formatInr(
                                    Math.max(
                                      0,
                                      Number(editPrice || 0) *
                                        (1 - Number(editDiscount || 0) / 100),
                                    ),
                                  )}
                                </span>
                              </label>
                              <input
                                type="number"
                                min="0"
                                max="90"
                                value={editDiscount}
                                onChange={(e) => setEditDiscount(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Fit Type
                              </label>
                              <select
                                value={editFit}
                                onChange={(e) => setEditFit(e.target.value as FitType)}
                                className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white"
                              >
                                <option value="slim">Slim</option>
                                <option value="regular">Regular</option>
                                <option value="relaxed">Relaxed</option>
                                <option value="oversized">Oversized</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Color Name
                              </label>
                              <input
                                type="text"
                                value={editColor}
                                onChange={(e) => setEditColor(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Color Swatch &amp; Presets
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  value={editColorHex}
                                  onChange={(e) => setEditColorHex(e.target.value)}
                                  className="w-10 h-8 p-0.5 border border-[#E9DDCD] rounded bg-white shrink-0"
                                />
                                <div className="flex flex-wrap gap-1">
                                  {COLOR_PRESETS.map((cp) => (
                                    <button
                                      key={cp.name}
                                      type="button"
                                      title={cp.name}
                                      onClick={() => {
                                        setEditColor(cp.name);
                                        setEditColorHex(cp.hex);
                                      }}
                                      className="w-4 h-4 rounded-full border border-[#8F684C]/50 cursor-pointer"
                                      style={{ backgroundColor: cp.hex }}
                                    />
                                  ))}
                                </div>
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Silhouette
                              </label>
                              <select
                                value={editSilhouette}
                                onChange={(e) =>
                                  setEditSilhouette(e.target.value as SilhouetteType)
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white"
                              >
                                {['coat', 'blazer', 'sweater', 'shirt', 'trousers', 'jeans', 'dress', 'suit', 'boots', 'bag'].map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#333333] mb-1">
                                Tags
                              </label>
                              <input
                                type="text"
                                value={editTags}
                                onChange={(e) => setEditTags(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white"
                              />
                            </div>
                          </div>

                          {/* Edit Sizes XS–XXL & Stock */}
                          <div className="p-3.5 bg-white border border-[#E9DDCD] rounded-lg space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#171717]">
                                Manage Sizes (XS, S, M, L, XL, XXL) &amp; Stock
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditSizeStocks((prev) => ({
                                    XS: prev.XS ?? 4,
                                    S: prev.S ?? 5,
                                    M: prev.M ?? 5,
                                    L: prev.L ?? 4,
                                    XL: prev.XL ?? 3,
                                    XXL: prev.XXL ?? 2,
                                  }))
                                }
                                className="text-xs font-semibold text-[#9C765A] hover:underline cursor-pointer"
                              >
                                Enable All XS–XXL
                              </button>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                              {ALL_STANDARD_SIZES.map((sz) => {
                                const enabled = sz in editSizeStocks;
                                return (
                                  <div
                                    key={sz}
                                    className={`p-2 rounded border text-xs ${
                                      enabled
                                        ? 'bg-[#FAF6EE] border-[#171717]'
                                        : 'bg-white border-[#E9DDCD] opacity-65'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1 mb-1">
                                      <button
                                        type="button"
                                        onClick={() => toggleEditSize(sz)}
                                        className="font-mono font-bold text-[#171717] cursor-pointer"
                                      >
                                        {sz}
                                      </button>
                                      <input
                                        type="checkbox"
                                        checked={enabled}
                                        onChange={() => toggleEditSize(sz)}
                                        aria-label={`Toggle size ${sz}`}
                                        className="accent-[#171717]"
                                      />
                                    </div>
                                    {enabled && (
                                      <input
                                        type="number"
                                        min={0}
                                        value={editSizeStocks[sz]}
                                        onChange={(e) =>
                                          setEditSizeStocks((prev) => ({
                                            ...prev,
                                            [sz]: Math.max(0, Number(e.target.value)),
                                          }))
                                        }
                                        aria-label={`Edit stock ${sz}`}
                                        className="w-full px-1.5 py-1 border border-[#E9DDCD] rounded bg-white font-mono tabular-nums"
                                      />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Edit Product Images */}
                          <div className="p-3.5 bg-white border border-[#E9DDCD] rounded-lg space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#171717]">
                                Product Images
                              </span>
                              <div className="flex flex-wrap gap-2">
                                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-[#E9DDCD] rounded bg-[#FAF7F2] cursor-pointer">
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>{uploadingImg ? 'Uploading...' : 'Replace Primary'}</span>
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={(e) => handleEditImageFile(e, true)}
                                    className="hidden"
                                  />
                                </label>
                                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-[#E9DDCD] rounded bg-[#FAF7F2] cursor-pointer">
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add Gallery Photo</span>
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={(e) => handleEditImageFile(e, false)}
                                    className="hidden"
                                  />
                                </label>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                              {editImages.map((imgUrl, idx) => (
                                <div
                                  key={`${imgUrl}-${idx}`}
                                  className="relative w-16 h-16 border border-[#D8C7B2] rounded overflow-hidden bg-[#FAF6EE]"
                                >
                                  <img
                                    src={imgUrl}
                                    alt={`Product ${idx + 1}`}
                                    className="w-full h-full object-cover"
                                  />
                                  {editImages.length > 1 && (
                                    <button
                                      type="button"
                                      aria-label="Remove image"
                                      onClick={() =>
                                        setEditImages((prev) => prev.filter((_, i) => i !== idx))
                                      }
                                      className="absolute top-0.5 right-0.5 p-0.5 bg-black/70 text-white rounded-full cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              ))}
                              <div className="flex-1 min-w-[200px] flex gap-2">
                                <input
                                  type="text"
                                  value={editImageUrlInput}
                                  onChange={(e) => setEditImageUrlInput(e.target.value)}
                                  placeholder="Add image path (/src/assets/... or /uploads/...)"
                                  className="flex-1 px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-[#FAF7F2] font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const val = editImageUrlInput.trim();
                                    if (!val) return;
                                    setEditImages((prev) => [...prev, val]);
                                    setEditImageUrlInput('');
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-semibold border border-[#E9DDCD] rounded bg-white cursor-pointer"
                                >
                                  Add
                                </button>
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-[#333333] mb-1">
                              Description
                            </label>
                            <textarea
                              rows={2}
                              value={editDesc}
                              onChange={(e) => setEditDesc(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs border border-[#E9DDCD] rounded bg-white"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <div className="flex flex-wrap items-center gap-4">
                              <label className="inline-flex items-center gap-2 text-xs text-[#333333] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={editIsActive}
                                  onChange={(e) => setEditIsActive(e.target.checked)}
                                  className="accent-[#171717]"
                                />
                                <span>Available on Storefront</span>
                              </label>
                              <label className="inline-flex items-center gap-2 text-xs text-[#333333] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={editFeatured}
                                  onChange={(e) => setEditFeatured(e.target.checked)}
                                  className="accent-[#171717]"
                                />
                                <span>Featured on Homepage</span>
                              </label>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-3 py-1.5 text-xs font-medium border border-[#E9DDCD] rounded bg-white text-[#333333] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={savingEdit}
                                className="px-4 py-1.5 text-xs font-semibold bg-[#171717] text-white rounded cursor-pointer"
                              >
                                {savingEdit ? 'Saving...' : 'Save Changes'}
                              </button>
                            </div>
                          </div>
                        </form>
                      )}

                      <div className="mt-4 flex flex-wrap gap-3">
                        {prod.variants.map((v) => (
                          <div
                            key={v.id}
                            className={`flex items-center gap-2 px-3 py-1.5 border rounded-md text-xs ${
                              v.stock === 0
                                ? 'bg-rose-50 border-rose-200'
                                : v.stock <= 2
                                  ? 'bg-amber-50 border-amber-200'
                                  : 'bg-[#FAF7F2] border-[#E9DDCD]'
                            }`}
                          >
                            <span className="font-mono font-semibold text-[#171717]">{v.size}</span>
                            <input
                              type="number"
                              min={0}
                              aria-label={`${prod.name} ${v.size} stock`}
                              value={stockEdits[v.id] ?? v.stock}
                              onChange={(e) =>
                                setStockEdits((prev) => ({
                                  ...prev,
                                  [v.id]: Math.max(0, Number(e.target.value)),
                                }))
                              }
                              className="w-14 px-1.5 py-0.5 border border-[#E9DDCD] rounded bg-white font-mono tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveStock(v.id)}
                              className="text-xs font-semibold text-[#9C765A] hover:underline cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB: DELIVERY PARTNERS & TRACKING */}
          {tab === 'partners' && (
            <div className="mt-8 space-y-6">
              {/* Top Toolbar */}
              <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-[#171717]">
                      Delivery Partners &amp; Fleet Operations
                    </h2>
                    <p className="text-xs text-[#6B625A] font-mono tabular-nums mt-0.5">
                      {deliveryPartners.length} registered ·{' '}
                      {deliveryPartners.filter((dp) => dp.isActive).length} active ·{' '}
                      {deliveryPartners.filter((dp) => !dp.isActive).length} inactive
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreateDp((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer self-start md:self-auto"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showCreateDp ? 'Hide Partner Form' : '+ Add Delivery Partner'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="sm:col-span-2 relative">
                    <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={dpSearch}
                      onChange={(e) => setDpSearch(e.target.value)}
                      placeholder="Search by partner name, phone, email, login ID, address, or service area..."
                      className="w-full pl-9 pr-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                    />
                  </div>
                  <select
                    aria-label="Filter delivery partner status"
                    value={dpStatusFilter}
                    onChange={(e) => setDpStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
                    className="px-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active Only</option>
                    <option value="inactive">Inactive Only</option>
                  </select>
                </div>
              </div>

              {/* Newly Created Credentials Banner */}
              {createdDpCredentials && (
                <div className="bg-[#1C1917] text-[#FAF6EE] border border-[#9C765A] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#D1A983]">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Login Credentials Ready · {createdDpCredentials.name}</span>
                    </div>
                    <p className="text-xs font-mono text-[#E7DEC8]">
                      Login ID: <strong>{createdDpCredentials.loginId}</strong> · Email:{' '}
                      <strong>{createdDpCredentials.email}</strong> · Password:{' '}
                      <strong>{createdDpCredentials.password}</strong>
                    </p>
                    <p className="text-[11px] text-[#CFC3B4]">
                      Share these credentials securely—the partner can sign in on the Sign In page to view access orders and update live delivery milestones.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(
                          `StyleSense Delivery Partner Portal\nPartner: ${createdDpCredentials.name}\nLogin ID: ${createdDpCredentials.loginId}\nEmail: ${createdDpCredentials.email}\nPassword: ${createdDpCredentials.password}`,
                        );
                        showToast('Partner login credentials copied.', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#9C765A] text-white rounded-md cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Credentials</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatedDpCredentials(null)}
                      aria-label="Dismiss credentials banner"
                      className="p-1.5 text-[#CFC3B4] hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* ADD DELIVERY PARTNER FORM */}
              {showCreateDp && (
                <form
                  onSubmit={handleCreateDeliveryPartner}
                  className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E9DDCD]">
                    <div>
                      <h3 className="font-serif text-xl font-semibold text-[#171717]">
                        Add Delivery Partner
                      </h3>
                      <p className="text-xs text-[#6B625A]">
                        Configure identity, login credentials, profile photo, service area, and active status.
                      </p>
                    </div>
                    <span className="text-[11px] font-mono px-2.5 py-1 bg-[#EFE6D8] border border-[#D8C7B2] rounded text-[#524941]">
                      Portal Role: PARTNER
                    </span>
                  </div>

                  {/* Row 1: Profile Photo & Primary Identity */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <div className="lg:col-span-3 p-4 bg-[#FAF7F2] border border-[#E9DDCD] rounded-lg flex flex-col items-center text-center gap-3">
                      {dpProfileImage ? (
                        <img
                          src={dpProfileImage}
                          alt="Partner preview"
                          className="w-20 h-20 rounded-full object-cover border-2 border-[#9C765A]"
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-full bg-[#EFE6D8] border border-[#D8C7B2] flex items-center justify-center text-[#8F684C]">
                          <Camera className="w-7 h-7" />
                        </div>
                      )}
                      <div className="space-y-1.5 w-full">
                        <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#D8C7B2] rounded-md bg-white hover:border-[#9C765A] cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploadingDpImg ? 'Uploading...' : 'Upload Partner Photo'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(e) => handleDpPhotoUpload(e, false)}
                            className="hidden"
                          />
                        </label>
                        <input
                          type="text"
                          value={dpProfileImage}
                          onChange={(e) => setDpProfileImage(e.target.value)}
                          placeholder="Or photo URL (/uploads/... or https://)"
                          className="w-full px-2 py-1 text-[11px] bg-white border border-[#E9DDCD] rounded font-mono"
                        />
                      </div>
                    </div>

                    <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                      <div>
                        <label className="block font-semibold text-[#171717] mb-1">
                          Delivery Partner Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={dpName}
                          onChange={(e) => setDpName(e.target.value)}
                          placeholder="e.g. Rohan Deshmukh / Express Hub"
                          className="w-full px-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#171717] mb-1">
                          Phone Number *
                        </label>
                        <input
                          type="tel"
                          required
                          value={dpPhone}
                          onChange={(e) => setDpPhone(e.target.value)}
                          placeholder="+91 98200 12345"
                          className="w-full px-3 py-2 bg-white border border-[#E9DDCD] rounded-md font-mono"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#171717] mb-1">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          required
                          value={dpEmail}
                          onChange={(e) => setDpEmail(e.target.value)}
                          placeholder="partner@stylesense.demo"
                          className="w-full px-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold text-[#171717]">Login ID (Credential)</label>
                          <button
                            type="button"
                            onClick={() =>
                              setDpLoginId(`DP-${Math.random().toString(36).slice(2, 6).toUpperCase()}`)
                            }
                            className="text-[11px] font-semibold text-[#9C765A] hover:underline cursor-pointer"
                          >
                            Auto-generate
                          </button>
                        </div>
                        <input
                          type="text"
                          value={dpLoginId}
                          onChange={(e) => setDpLoginId(e.target.value.toUpperCase())}
                          placeholder="DP-1048 (auto if blank)"
                          className="w-full px-3 py-2 bg-white border border-[#E9DDCD] rounded-md font-mono uppercase"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold text-[#171717]">Password *</label>
                          <button
                            type="button"
                            onClick={() => setDpPassword(generateStrongPassword())}
                            className="text-[11px] font-semibold text-[#9C765A] hover:underline cursor-pointer"
                          >
                            Generate strong
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            type={dpShowPwd ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={dpPassword}
                            onChange={(e) => setDpPassword(e.target.value)}
                            placeholder="Minimum 8 characters"
                            className="w-full pl-3 pr-9 py-2 bg-white border border-[#E9DDCD] rounded-md font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setDpShowPwd((prev) => !prev)}
                            aria-label="Toggle password visibility"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#777777] cursor-pointer"
                          >
                            {dpShowPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold text-[#171717] mb-1">
                          Account Status *
                        </label>
                        <select
                          aria-label="New partner status"
                          value={dpIsActive ? 'active' : 'inactive'}
                          onChange={(e) => setDpIsActive(e.target.value === 'active')}
                          className="w-full px-3 py-2 bg-white border border-[#E9DDCD] rounded-md font-medium"
                        >
                          <option value="active">Active (Ready for Orders)</option>
                          <option value="inactive">Inactive (Paused / Onboarding)</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-[#171717] mb-1">
                          Dispatch / Partner Address *
                        </label>
                        <input
                          type="text"
                          required
                          value={dpAddress}
                          onChange={(e) => setDpAddress(e.target.value)}
                          placeholder="Hub / Street Address, City, PIN"
                          className="w-full px-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#171717] mb-1">
                          Service Area *
                        </label>
                        <input
                          type="text"
                          required
                          value={dpZone}
                          onChange={(e) => setDpZone(e.target.value)}
                          placeholder="e.g. South Mumbai · Bandra · Andheri"
                          className="w-full px-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#171717] mb-1">
                          Vehicle / Fleet Mode
                        </label>
                        <input
                          type="text"
                          value={dpVehicle}
                          onChange={(e) => setDpVehicle(e.target.value)}
                          placeholder="EV Van / Two-Wheeler / Air Cargo"
                          className="w-full px-3 py-2 bg-white border border-[#E9DDCD] rounded-md"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#E9DDCD] flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[11px] text-[#6B625A]">
                      Passwords are salted and hashed with scrypt immediately on save. Partners sign in via Email or Login ID.
                    </span>
                    <button
                      type="submit"
                      disabled={creatingDp}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold bg-[#171717] text-white hover:bg-[#333333] rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-[#D1A983]" />
                      <span>{creatingDp ? 'Saving Partner...' : 'Create Delivery Partner'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* PARTNER PROFILE, ACCESS ORDERS & LIVE DELIVERY TRACKING INSPECTOR */}
              {viewingPartner && (
                <div className="bg-[#FAF6EE] border-2 border-[#9C765A] rounded-xl p-6 space-y-6">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-[#D8C7B2]">
                    <div className="flex items-start gap-4">
                      {viewingPartner.profileImage ? (
                        <img
                          src={viewingPartner.profileImage}
                          alt={viewingPartner.name}
                          className="w-16 h-16 rounded-full object-cover border-2 border-[#9C765A] shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-[#1C1917] text-[#D1A983] flex items-center justify-center text-lg font-bold shrink-0">
                          {viewingPartner.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-serif text-2xl font-semibold text-[#171717]">
                            {viewingPartner.name}
                          </h3>
                          <span
                            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                              viewingPartner.isActive
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : 'bg-rose-100 text-rose-900 border-rose-300'
                            }`}
                          >
                            {viewingPartner.isActive ? 'Active Courier' : 'Inactive'}
                          </span>
                          <span className="text-[11px] font-mono px-2 py-0.5 bg-[#EFE6D8] border border-[#D8C7B2] rounded text-[#171717]">
                            {viewingPartner.loginId}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#524941]">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-[#8F684C]" />
                            {viewingPartner.phone}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-[#8F684C]" />
                            {viewingPartner.email || 'No email'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <KeyRound className="w-3.5 h-3.5 text-[#8F684C]" />
                            Credentials: {viewingPartner.hasPassword ? 'Configured' : 'Not set'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#6B625A]">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#8F684C]" />
                            Address: {viewingPartner.address || '—'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Truck className="w-3.5 h-3.5 text-[#8F684C]" />
                            Service Area: <strong>{viewingPartner.serviceZone}</strong> ({viewingPartner.vehicleType})
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditingPartner(viewingPartner)}
                        className="px-3 py-1.5 text-xs font-semibold border border-[#D8C7B2] bg-white rounded-md cursor-pointer"
                      >
                        Edit Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleDeliveryPartner(viewingPartner)}
                        className="px-3 py-1.5 text-xs font-semibold border border-[#D8C7B2] bg-white rounded-md cursor-pointer"
                      >
                        {viewingPartner.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewingPartner(null)}
                        aria-label="Close partner profile"
                        className="p-1.5 text-[#777777] hover:text-[#171717] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Quick Assign Order to Partner */}
                  <div className="bg-[#FAF7F2] border border-[#E9DDCD] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-[#171717]">
                        Access Orders &amp; Delivery Tracking ({viewingPartnerOrders.length} Assigned)
                      </div>
                      <p className="text-[11px] text-[#6B625A]">
                        Assign an open order to grant this partner portal access and track live milestones.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Assign order to partner"
                        value={assignOrderId}
                        onChange={(e) => setAssignOrderId(e.target.value)}
                        className="px-3 py-1.5 text-xs bg-white border border-[#E9DDCD] rounded-md"
                      >
                        <option value="">Select order to assign...</option>
                        {orders
                          .filter((o) => o.status !== 'cancelled' && o.deliveryPartnerId !== viewingPartner.id)
                          .map((o) => (
                            <option key={o.id} value={o.id}>
                              #{o.orderNumber} · {o.shippingCity} ({o.deliveryPartnerName || 'Unassigned'})
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        disabled={!assignOrderId || !viewingPartner.isActive}
                        onClick={() => {
                          if (!assignOrderId) return;
                          handleOrderDeliveryUpdate(assignOrderId, {
                            deliveryPartnerId: viewingPartner.id,
                            deliveryStatus: 'assigned',
                            deliveryTrackingNote: `Assigned to ${viewingPartner.name}`,
                          });
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#171717] text-white rounded-md cursor-pointer disabled:opacity-40"
                      >
                        Assign Order
                      </button>
                    </div>
                  </div>

                  {/* Assigned Orders & Stepper Tracking */}
                  {loadingPartnerProfile ? (
                    <div className="h-24 bg-[#FAF7F2] animate-pulse rounded-lg" />
                  ) : viewingPartnerOrders.length === 0 ? (
                    <div className="p-6 text-center bg-white border border-[#E9DDCD] rounded-lg text-xs text-[#6B625A]">
                      No orders are currently assigned to {viewingPartner.name}. Use the selector above to dispatch an order.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {viewingPartnerOrders.map((ord) => {
                        const draft = orderTrackingDrafts[ord.id] || {
                          partnerId: ord.deliveryPartnerId || viewingPartner.id,
                          deliveryStatus: ord.deliveryStatus || 'assigned',
                          note: ord.deliveryTrackingNote || '',
                        };
                        const badge = getDeliveryBadge(ord.deliveryStatus);
                        const stepIdx = DELIVERY_TRACKING_STEPS.findIndex((s) => s.key === ord.deliveryStatus);

                        return (
                          <div
                            key={ord.id}
                            className="bg-white border border-[#D8C7B2] rounded-lg p-4 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-sm font-semibold text-[#171717]">
                                    #{ord.orderNumber}
                                  </span>
                                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badge.badgeClass}`}>
                                    {badge.label}
                                  </span>
                                  <span className="text-[11px] font-mono text-[#777777]">
                                    {formatInr(ord.total)} · {ord.paymentMethod.toUpperCase()}
                                  </span>
                                </div>
                                <div className="text-xs text-[#524941] mt-1">
                                  Deliver to: <strong>{ord.shippingName}</strong> ({ord.shippingPhone || 'No phone'}) ·{' '}
                                  {ord.shippingAddress}, {ord.shippingCity} {ord.shippingPostal}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <select
                                  aria-label={`Delivery status for ${ord.orderNumber}`}
                                  value={draft.deliveryStatus}
                                  onChange={(e) =>
                                    setOrderTrackingDrafts((prev) => ({
                                      ...prev,
                                      [ord.id]: {
                                        ...draft,
                                        deliveryStatus: e.target.value as DeliveryTrackingStatus,
                                      },
                                    }))
                                  }
                                  className="px-2.5 py-1.5 border border-[#E9DDCD] rounded bg-[#FAF7F2] font-semibold"
                                >
                                  <option value="assigned">Assigned</option>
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
                                    setOrderTrackingDrafts((prev) => ({
                                      ...prev,
                                      [ord.id]: { ...draft, note: e.target.value },
                                    }))
                                  }
                                  placeholder="Tracking checkpoint note..."
                                  className="px-2.5 py-1.5 border border-[#E9DDCD] rounded bg-[#FAF7F2] w-48"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOrderDeliveryUpdate(ord.id, {
                                      deliveryPartnerId: viewingPartner.id,
                                      deliveryStatus: draft.deliveryStatus,
                                      deliveryTrackingNote: draft.note,
                                    })
                                  }
                                  className="px-3 py-1.5 bg-[#171717] text-white font-semibold rounded cursor-pointer"
                                >
                                  Save Status
                                </button>
                              </div>
                            </div>

                            {/* 5-Stage Visual Delivery Progress */}
                            <div className="grid grid-cols-5 gap-1.5 pt-2">
                              {DELIVERY_TRACKING_STEPS.map((st, idx) => {
                                const reached = stepIdx >= idx;
                                return (
                                  <div key={st.key}>
                                    <div
                                      className={`h-1.5 rounded-full ${
                                        reached ? 'bg-[#9C765A]' : 'bg-[#EAE0D0]'
                                      }`}
                                    />
                                    <div
                                      className={`mt-1 text-[10px] ${
                                        reached ? 'font-semibold text-[#171717]' : 'text-[#777777]'
                                      }`}
                                    >
                                      {st.label}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* PARTNER CARDS GRID */}
              <div className="space-y-4">
                {filteredPartners.map((dp) => (
                  <div
                    key={dp.id}
                    className={`bg-[#FAF6EE] border rounded-xl p-5 ${
                      dp.isActive ? 'border-[#D8C7B2]' : 'border-[#E9DDCD] opacity-85'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-4">
                        {dp.profileImage ? (
                          <img
                            src={dp.profileImage}
                            alt={dp.name}
                            className="w-14 h-14 rounded-full object-cover border border-[#D8C7B2] shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-full bg-[#1C1917] text-[#D1A983] flex items-center justify-center text-base font-bold shrink-0">
                            {dp.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-serif text-xl font-semibold text-[#171717]">
                              {dp.name}
                            </h3>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                dp.isActive
                                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                  : 'bg-rose-100 text-rose-900 border-rose-300'
                              }`}
                            >
                              {dp.isActive ? 'Active' : 'Inactive'}
                            </span>
                            <span className="text-[11px] font-mono px-2 py-0.5 bg-[#FAF7F2] border border-[#E9DDCD] rounded text-[#171717]">
                              {dp.loginId}
                            </span>
                          </div>
                          <div className="text-xs text-[#524941] flex flex-wrap gap-x-4 gap-y-1">
                            <span>📞 {dp.phone}</span>
                            <span>✉ {dp.email || '—'}</span>
                            <span>📍 {dp.serviceZone}</span>
                            <span>🚚 {dp.vehicleType}</span>
                          </div>
                          <div className="text-xs text-[#6B625A]">
                            Hub Address: {dp.address || '—'} · Active Orders:{' '}
                            <strong className="text-[#171717] font-mono">{dp.activeOrders}</strong> ·
                            Delivered:{' '}
                            <strong className="text-emerald-900 font-mono">{dp.deliveredOrders}</strong> ·
                            SLA:{' '}
                            <strong className="text-[#171717] font-mono">
                              {dp.onTimeRate.toFixed(1)}%
                            </strong>
                          </div>
                        </div>
                      </div>

                      {/* Admin Action Controls */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openPartnerProfile(dp)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#171717] text-white rounded cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#D1A983]" />
                          <span>Profile &amp; Access Orders</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditingPartner(dp)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-[#E9DDCD] bg-white rounded hover:border-[#9C765A] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{editingDpId === dp.id ? 'Close Edit' : 'Edit'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleDeliveryPartner(dp)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border rounded cursor-pointer ${
                            dp.isActive
                              ? 'border-amber-200 bg-amber-50 text-amber-900'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          }`}
                        >
                          <span>{dp.isActive ? 'Deactivate' : 'Activate'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDeliveryPartner(dp)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-900 border border-rose-200 bg-white hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    {/* Inline Edit Delivery Partner Form */}
                    {editingDpId === dp.id && (
                      <form
                        onSubmit={handleUpdateDeliveryPartner}
                        className="mt-4 pt-4 border-t border-[#D8C7B2] bg-[#FAF7F2] p-5 rounded-lg space-y-4 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="font-semibold text-[#171717] text-sm">
                            Edit Partner Details · {dp.name}
                          </h4>
                          <span className="font-mono text-[11px] text-[#777777]">{dp.loginId}</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div>
                            <label className="block font-medium text-[#333333] mb-1">Partner Name</label>
                            <input
                              type="text"
                              required
                              value={editDpName}
                              onChange={(e) => setEditDpName(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-[#333333] mb-1">Phone Number</label>
                            <input
                              type="tel"
                              required
                              value={editDpPhone}
                              onChange={(e) => setEditDpPhone(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-[#333333] mb-1">Email Address</label>
                            <input
                              type="email"
                              required
                              value={editDpEmail}
                              onChange={(e) => setEditDpEmail(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-[#333333] mb-1">Login ID</label>
                            <input
                              type="text"
                              required
                              value={editDpLoginId}
                              onChange={(e) => setEditDpLoginId(e.target.value.toUpperCase())}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded font-mono uppercase"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-[#333333] mb-1">
                              Reset Password (Optional)
                            </label>
                            <input
                              type="password"
                              minLength={8}
                              value={editDpNewPassword}
                              onChange={(e) => setEditDpNewPassword(e.target.value)}
                              placeholder="Leave blank to keep existing"
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-[#333333] mb-1">Service Area</label>
                            <input
                              type="text"
                              required
                              value={editDpZone}
                              onChange={(e) => setEditDpZone(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-[#333333] mb-1">Vehicle Mode</label>
                            <input
                              type="text"
                              required
                              value={editDpVehicle}
                              onChange={(e) => setEditDpVehicle(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-[#333333] mb-1">Status</label>
                            <select
                              aria-label="Edit partner status"
                              value={editDpIsActive ? 'active' : 'inactive'}
                              onChange={(e) => setEditDpIsActive(e.target.value === 'active')}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded font-medium"
                            >
                              <option value="active">Active</option>
                              <option value="inactive">Inactive</option>
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block font-medium text-[#333333] mb-1">Address</label>
                            <input
                              type="text"
                              required
                              value={editDpAddress}
                              onChange={(e) => setEditDpAddress(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block font-medium text-[#333333] mb-1">Profile Photo</label>
                            <div className="flex items-center gap-2">
                              <label className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#E9DDCD] rounded bg-white cursor-pointer shrink-0">
                                <Upload className="w-3.5 h-3.5" />
                                <span>{uploadingDpImg ? 'Uploading...' : 'Upload'}</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  onChange={(e) => handleDpPhotoUpload(e, true)}
                                  className="hidden"
                                />
                              </label>
                              <input
                                type="text"
                                value={editDpProfileImage}
                                onChange={(e) => setEditDpProfileImage(e.target.value)}
                                placeholder="Photo URL (/uploads/... or https://)"
                                className="flex-1 px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded font-mono"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingDpId(null)}
                            className="px-3 py-1.5 border border-[#E9DDCD] rounded bg-white text-[#333333] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingDpEdit}
                            className="px-4 py-1.5 font-semibold bg-[#171717] text-white rounded cursor-pointer"
                          >
                            {savingDpEdit ? 'Saving...' : 'Save Partner Details'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: SIZE CHARTS */}
          {tab === 'charts' && (
            <div className="mt-8 space-y-6">
              <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E9DDCD]">
                  <h2 className="font-serif text-2xl font-semibold text-[#171717]">
                    Size Chart Matrix
                  </h2>
                  <select
                    value={chartCategory}
                    onChange={(e) => setChartCategory(e.target.value)}
                    className="px-3 py-2 text-xs font-medium border border-[#E9DDCD] rounded-md bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF7F2] border-b border-[#E9DDCD] text-[#777777]">
                      <tr>
                        <th className="py-2.5 px-3">Size</th>
                        <th className="py-2.5 px-3">Min H</th>
                        <th className="py-2.5 px-3">Max H</th>
                        <th className="py-2.5 px-3">Min W</th>
                        <th className="py-2.5 px-3">Max W</th>
                        <th className="py-2.5 px-3">Chest</th>
                        <th className="py-2.5 px-3">Waist</th>
                        <th className="py-2.5 px-3">Hip</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E9DDCD]/60 font-mono tabular-nums">
                      {filteredCharts.map((row) => {
                        const edit = chartEdits[row.id] || row;
                        const updateField = (field: keyof SizeChartRow, val: number) =>
                          setChartEdits((prev) => ({
                            ...prev,
                            [row.id]: { ...edit, [field]: val },
                          }));

                        return (
                          <tr key={row.id}>
                            <td className="py-2.5 px-3 font-semibold">{row.size}</td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                value={edit.minHeightCm}
                                onChange={(e) => updateField('minHeightCm', Number(e.target.value))}
                                className="w-16 px-2 py-1 border border-[#E9DDCD] rounded"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                value={edit.maxHeightCm}
                                onChange={(e) => updateField('maxHeightCm', Number(e.target.value))}
                                className="w-16 px-2 py-1 border border-[#E9DDCD] rounded"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                value={edit.minWeightKg}
                                onChange={(e) => updateField('minWeightKg', Number(e.target.value))}
                                className="w-16 px-2 py-1 border border-[#E9DDCD] rounded"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                value={edit.maxWeightKg}
                                onChange={(e) => updateField('maxWeightKg', Number(e.target.value))}
                                className="w-16 px-2 py-1 border border-[#E9DDCD] rounded"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                value={edit.chestCm}
                                onChange={(e) => updateField('chestCm', Number(e.target.value))}
                                className="w-16 px-2 py-1 border border-[#E9DDCD] rounded"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                value={edit.waistCm}
                                onChange={(e) => updateField('waistCm', Number(e.target.value))}
                                className="w-16 px-2 py-1 border border-[#E9DDCD] rounded"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                value={edit.hipCm}
                                onChange={(e) => updateField('hipCm', Number(e.target.value))}
                                className="w-16 px-2 py-1 border border-[#E9DDCD] rounded"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <button
                                type="button"
                                onClick={() => handleSaveChartRow(row.id, !(edit.isActive ?? true))}
                                className={`px-2 py-1 text-[11px] rounded cursor-pointer ${
                                  (edit.isActive ?? true)
                                    ? 'bg-[#FAF7F2] border border-[#E9DDCD] text-[#171717]'
                                    : 'bg-rose-50 border border-rose-200 text-rose-800'
                                }`}
                              >
                                {(edit.isActive ?? true) ? 'Active' : 'Disabled'}
                              </button>
                            </td>
                            <td className="py-2.5 px-3">
                              <button
                                type="button"
                                onClick={() => handleSaveChartRow(row.id)}
                                className="px-3 py-1 text-xs font-semibold bg-[#171717] text-white rounded cursor-pointer"
                              >
                                Save
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Add New Size Chart Row */}
                <form
                  onSubmit={handleCreateSizeChart}
                  className="mt-6 pt-5 border-t border-[#E9DDCD] grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2 items-end text-xs"
                >
                  <div>
                    <label className="block text-[11px] text-[#777777] mb-1">New Size</label>
                    <input
                      type="text"
                      required
                      value={newChartSize}
                      onChange={(e) => setNewChartSize(e.target.value)}
                      className="w-full px-2 py-1.5 border border-[#E9DDCD] rounded font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#777777] mb-1">Min H</label>
                    <input
                      type="number"
                      value={newChartMinH}
                      onChange={(e) => setNewChartMinH(e.target.value)}
                      className="w-full px-2 py-1.5 border border-[#E9DDCD] rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#777777] mb-1">Max H</label>
                    <input
                      type="number"
                      value={newChartMaxH}
                      onChange={(e) => setNewChartMaxH(e.target.value)}
                      className="w-full px-2 py-1.5 border border-[#E9DDCD] rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#777777] mb-1">Min W</label>
                    <input
                      type="number"
                      value={newChartMinW}
                      onChange={(e) => setNewChartMinW(e.target.value)}
                      className="w-full px-2 py-1.5 border border-[#E9DDCD] rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#777777] mb-1">Max W</label>
                    <input
                      type="number"
                      value={newChartMaxW}
                      onChange={(e) => setNewChartMaxW(e.target.value)}
                      className="w-full px-2 py-1.5 border border-[#E9DDCD] rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#777777] mb-1">Chest</label>
                    <input
                      type="number"
                      value={newChartChest}
                      onChange={(e) => setNewChartChest(e.target.value)}
                      className="w-full px-2 py-1.5 border border-[#E9DDCD] rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#777777] mb-1">Waist</label>
                    <input
                      type="number"
                      value={newChartWaist}
                      onChange={(e) => setNewChartWaist(e.target.value)}
                      className="w-full px-2 py-1.5 border border-[#E9DDCD] rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#777777] mb-1">Hip</label>
                    <input
                      type="number"
                      value={newChartHip}
                      onChange={(e) => setNewChartHip(e.target.value)}
                      className="w-full px-2 py-1.5 border border-[#E9DDCD] rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#777777] mb-1">Length</label>
                    <input
                      type="number"
                      value={newChartLen}
                      onChange={(e) => setNewChartLen(e.target.value)}
                      className="w-full px-2 py-1.5 border border-[#E9DDCD] rounded font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-[#9C765A] text-white font-semibold rounded cursor-pointer"
                  >
                    + Add Size
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 4: ORDERS */}
          {tab === 'orders' && (
            <div className="mt-8 space-y-4">
              <div className="bg-[#FAF7F2] border border-[#E9DDCD] rounded-xl p-4 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order #, customer name or email..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF6EE] border border-[#D8C7B2] rounded-md"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-3 py-2 text-xs border border-[#E9DDCD] rounded-md bg-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="placed">Placed</option>
                  <option value="packed">Packed</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              {filteredOrders.map((ord) => {
                const draft = orderTrackingDrafts[ord.id] || {
                  partnerId: ord.deliveryPartnerId || '',
                  deliveryStatus: ord.deliveryStatus || 'unassigned',
                  note: ord.deliveryTrackingNote || '',
                };
                const deliveryBadge = getDeliveryBadge(ord.deliveryStatus);

                return (
                  <div key={ord.id} className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E9DDCD]/70">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-[#171717]">
                            #{ord.orderNumber} · {ord.customerName || ord.shippingName}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${deliveryBadge.badgeClass}`}
                          >
                            {deliveryBadge.label}
                          </span>
                        </div>
                        <div className="text-xs text-[#777777] mt-0.5">
                          {ord.customerEmail} · {ord.shippingAddress}, {ord.shippingCity} ·{' '}
                          <span className="uppercase">{ord.paymentMethod}</span> ({ord.paymentStatus})
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums font-semibold text-sm text-[#171717]">
                          {formatInr(ord.total)}
                        </span>
                        <select
                          aria-label={`Update status for ${ord.orderNumber}`}
                          value={ord.status}
                          onChange={(e) => handleOrderStatus(ord.id, e.target.value as OrderStatus)}
                          className="px-3 py-1.5 text-xs font-semibold border border-[#E9DDCD] rounded-md bg-white capitalize"
                        >
                          <option value="placed">Placed</option>
                          <option value="packed">Packed</option>
                          <option value="shipped">Shipped</option>
                          <option value="delivered">Delivered</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs text-[#777777]">
                      {ord.items.map((item) => (
                        <span
                          key={item.id}
                          className="px-2.5 py-1 bg-[#FAF7F2] border border-[#E9DDCD] rounded"
                        >
                          {item.productName} ({item.size} × {item.quantity})
                        </span>
                      ))}
                    </div>

                    {/* Delivery Assignment & Live Tracking Controls */}
                    <div className="pt-3 border-t border-[#E9DDCD]/70 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs">
                      <div>
                        <label className="block font-medium text-[#333333] mb-1">
                          Assigned Delivery Partner
                        </label>
                        <select
                          aria-label={`Assign delivery partner for ${ord.orderNumber}`}
                          value={draft.partnerId}
                          onChange={(e) =>
                            setOrderTrackingDrafts((prev) => ({
                              ...prev,
                              [ord.id]: {
                                ...draft,
                                partnerId: e.target.value,
                                deliveryStatus:
                                  e.target.value && draft.deliveryStatus === 'unassigned'
                                    ? 'assigned'
                                    : !e.target.value
                                      ? 'unassigned'
                                      : draft.deliveryStatus,
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded"
                        >
                          <option value="">Unassigned</option>
                          {deliveryPartners.map((dp) => (
                            <option key={dp.id} value={dp.id} disabled={!dp.isActive}>
                              {dp.name} {!dp.isActive ? '(Inactive)' : `(${dp.serviceZone})`}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-medium text-[#333333] mb-1">
                          Delivery Tracking Status
                        </label>
                        <select
                          aria-label={`Track delivery status for ${ord.orderNumber}`}
                          value={draft.deliveryStatus}
                          onChange={(e) =>
                            setOrderTrackingDrafts((prev) => ({
                              ...prev,
                              [ord.id]: {
                                ...draft,
                                deliveryStatus: e.target.value as DeliveryTrackingStatus,
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded"
                        >
                          <option value="unassigned">Unassigned</option>
                          <option value="assigned">Assigned to Courier</option>
                          <option value="picked_up">Picked Up</option>
                          <option value="in_transit">In Transit</option>
                          <option value="out_for_delivery">Out for Delivery</option>
                          <option value="delivered">Delivered</option>
                          <option value="failed">Delivery Issue</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-medium text-[#333333] mb-1">
                          Live Tracking Note
                        </label>
                        <input
                          type="text"
                          value={draft.note}
                          onChange={(e) =>
                            setOrderTrackingDrafts((prev) => ({
                              ...prev,
                              [ord.id]: { ...draft, note: e.target.value },
                            }))
                          }
                          placeholder="e.g. Dispatched from BKC hub"
                          className="w-full px-2.5 py-1.5 bg-white border border-[#E9DDCD] rounded"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleOrderDeliveryUpdate(ord.id, {
                            deliveryPartnerId: draft.partnerId || null,
                            deliveryStatus: draft.deliveryStatus,
                            deliveryTrackingNote: draft.note,
                          })
                        }
                        className="px-4 py-1.5 bg-[#171717] text-white font-semibold rounded cursor-pointer"
                      >
                        Update Tracking
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 5: CUSTOMERS */}
          {tab === 'customers' && (
            <div className="mt-8 space-y-4">
              <div className="bg-[#FAF7F2] border border-[#E9DDCD] rounded-xl p-4 relative max-w-md">
                <Search className="w-4 h-4 text-[#777777] absolute left-7 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search customers by name, email, or city..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF6EE] border border-[#D8C7B2] rounded-md"
                />
              </div>

              <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF7F2] border-b border-[#E9DDCD] text-[#777777]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Customer</th>
                      <th className="py-3 px-4 font-semibold">Phone / City</th>
                      <th className="py-3 px-4 font-semibold">Orders</th>
                      <th className="py-3 px-4 font-semibold">Total Spend</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9DDCD]/60">
                    {filteredCustomers.map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#171717]">{c.name}</div>
                          <div className="text-[#777777]">{c.email}</div>
                        </td>
                        <td className="py-3 px-4 text-[#777777]">
                          {c.phone || '—'} · {c.city || '—'}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">{c.orderCount}</td>
                        <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#171717]">
                          {formatInr(c.totalSpent)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold ${
                              c.isActive ? 'text-emerald-800' : 'text-rose-800'
                            }`}
                          >
                            {c.isActive ? 'Active' : 'Deactivated'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleCustomer(c)}
                            className="px-3 py-1.5 text-xs font-medium border border-[#E9DDCD] rounded hover:border-[#9C765A] cursor-pointer"
                          >
                            {c.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: COUPONS */}
          {tab === 'coupons' && (
            <div className="mt-8 space-y-6">
              <form
                onSubmit={handleCreateCoupon}
                className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end text-xs"
              >
                <div>
                  <label className="block font-medium text-[#333333] mb-1">Coupon Code</label>
                  <input
                    type="text"
                    required
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="FESTIVE500"
                    className="w-full px-3 py-2 border border-[#E9DDCD] rounded-md font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#333333] mb-1">Discount Type</label>
                  <select
                    value={couponType}
                    onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')}
                    className="w-full px-3 py-2 border border-[#E9DDCD] rounded-md bg-white"
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="fixed">Flat Amount (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#333333] mb-1">
                    {couponType === 'percent' ? 'Percent (%)' : 'Amount (₹)'}
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={couponVal}
                    onChange={(e) => setCouponVal(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E9DDCD] rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#333333] mb-1">Min Order (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={couponMin}
                    onChange={(e) => setCouponMin(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E9DDCD] rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#333333] mb-1">Expiry (Optional)</label>
                  <input
                    type="date"
                    value={couponExpiry}
                    onChange={(e) => setCouponExpiry(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E9DDCD] rounded-md"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    placeholder="Usage limit"
                    value={couponLimit}
                    onChange={(e) => setCouponLimit(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E9DDCD] rounded-md font-mono"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#171717] text-white font-semibold rounded-md whitespace-nowrap cursor-pointer"
                  >
                    + Create
                  </button>
                </div>
              </form>

              <div className="bg-[#FAF6EE] border border-[#D8C7B2] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF7F2] border-b border-[#E9DDCD] text-[#777777]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Code</th>
                      <th className="py-3 px-4 font-semibold">Discount</th>
                      <th className="py-3 px-4 font-semibold">Min Order</th>
                      <th className="py-3 px-4 font-semibold">Usage</th>
                      <th className="py-3 px-4 font-semibold">Expiry</th>
                      <th className="py-3 px-4 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9DDCD]/60 font-mono">
                    {coupons.map((c) => (
                      <tr key={c.code}>
                        <td className="py-3 px-4 font-semibold text-[#171717]">{c.code}</td>
                        <td className="py-3 px-4">
                          {c.discountType === 'fixed'
                            ? `${formatInr(c.discountValue)} off`
                            : `${c.discountValue}% off`}
                        </td>
                        <td className="py-3 px-4">{formatInr(c.minSubtotal)}</td>
                        <td className="py-3 px-4">
                          {c.usedCount} / {c.usageLimit ?? '∞'}
                        </td>
                        <td className="py-3 px-4">{c.expiryDate || 'No expiry'}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleCoupon(c)}
                            className={`px-3 py-1 rounded text-[11px] font-sans font-semibold cursor-pointer ${
                              c.active
                                ? 'bg-[#171717] text-white'
                                : 'bg-[#FAF7F2] border border-[#E9DDCD] text-[#777777]'
                            }`}
                          >
                            {c.active ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}
