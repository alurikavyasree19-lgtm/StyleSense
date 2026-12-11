import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import { db, FREE_SHIPPING_THRESHOLD, getSetting, hydrateProduct, initSchema, seedDatabaseIfEmpty, setSetting, STANDARD_SHIPPING_FEE } from './server/db.ts';
import {
  clearSessionCookie,
  createRateLimiter,
  extractAuth,
  hashPassword,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  chatWithStylist,
  generateOutfitSuggestion,
  recommendSizeWithAI,
  visualStyleSearch,
} from './server/ai.ts';
import type {
  AdminCustomerRecord,
  AdminSalesSummary,
  BuildType,
  CouponRecord,
  DeliveryPartner,
  DeliveryTrackingStatus,
  DepartmentType,
  FitPreference,
  FitType,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  SavedAddress,
  SilhouetteType,
  UserProfile,
} from './src/types/store.ts';

dotenv.config();

initSchema();
seedDatabaseIfEmpty();

const UPLOADS_DIR = path.resolve(
  process.env.UPLOADS_DIR || (process.env.VERCEL ? '/tmp/uploads' : './uploads'),
);
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const app = express();
const PORT = Number(process.env.PORT || 3000);

// Security headers (preserve iframe embedding in preview without X-Frame-Options)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

function isAllowedCorsOrigin(origin: string, reqHost: string): boolean {
  const configuredClient = process.env.CLIENT_URL || process.env.APP_URL || '';
  if (configuredClient && origin === configuredClient) return true;
  if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) return true;
  try {
    const parsed = new URL(origin);
    if (reqHost && parsed.host === reqHost) return true;
    if (parsed.hostname.endsWith('.vercel.app')) return true;
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const reqHost = typeof req.headers.host === 'string' ? req.headers.host : '';
  if (origin && isAllowedCorsOrigin(origin, reqHost)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.use(express.json({ limit: '6mb' }));
app.use(extractAuth);
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/src/assets', express.static(path.resolve('src/assets')));

const aiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 20,
  message: 'Too many AI requests right now. Please wait a minute before trying again.',
});

const authLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 25,
  message: 'Too many authentication attempts. Please wait a minute.',
});

function formatUser(row: Record<string, unknown>): UserProfile {
  let addresses: SavedAddress[] = [];
  try {
    addresses = JSON.parse(String(row.addresses_json || '[]')) as SavedAddress[];
  } catch {
    addresses = [];
  }
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: String(row.role) as 'customer' | 'admin',
    phone: row.phone ? String(row.phone) : null,
    address: row.address ? String(row.address) : null,
    city: row.city ? String(row.city) : null,
    state: row.state ? String(row.state) : null,
    postalCode: row.postal_code ? String(row.postal_code) : null,
    addresses,
    heightCm: row.height_cm !== null && row.height_cm !== undefined ? Number(row.height_cm) : null,
    weightKg: row.weight_kg !== null && row.weight_kg !== undefined ? Number(row.weight_kg) : null,
    chestCm: row.chest_cm !== null && row.chest_cm !== undefined ? Number(row.chest_cm) : null,
    waistCm: row.waist_cm !== null && row.waist_cm !== undefined ? Number(row.waist_cm) : null,
    hipCm: row.hip_cm !== null && row.hip_cm !== undefined ? Number(row.hip_cm) : null,
    build: row.build ? (String(row.build) as BuildType) : null,
    fitPreference: row.fit_preference ? (String(row.fit_preference) as FitPreference) : null,
    isActive: row.is_active === undefined ? true : Number(row.is_active) === 1,
    createdAt: String(row.created_at),
  };
}

function formatPartnerAsUser(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    name: String(row.name),
    email: row.email ? String(row.email) : `${String(row.id)}@stylesense.demo`,
    role: 'partner',
    phone: row.phone ? String(row.phone) : null,
    address: row.address ? String(row.address) : null,
    city: row.service_zone ? String(row.service_zone) : null,
    state: row.vehicle_type ? String(row.vehicle_type) : null,
    postalCode: row.login_id ? String(row.login_id) : null,
    addresses: [],
    heightCm: null,
    weightKg: null,
    chestCm: null,
    waistCm: null,
    hipCm: null,
    build: null,
    fitPreference: null,
    isActive: Number(row.is_active ?? 1) === 1,
    createdAt: String(row.created_at),
  };
}

function hydrateOrder(row: Record<string, unknown>, includeCustomer = false): Order {
  const itemRows = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(String(row.id));
  const items: OrderItem[] = itemRows.map((i) => ({
    id: String(i.id),
    orderId: String(i.order_id),
    productId: String(i.product_id),
    productName: String(i.product_name),
    productImage: String(i.product_image),
    size: String(i.size),
    quantity: Number(i.quantity),
    unitPrice: Number(i.unit_price),
  }));

  const dpId = row.delivery_partner_id ? String(row.delivery_partner_id) : null;
  let dpName: string | null = null;
  let dpPhone: string | null = null;
  if (dpId) {
    const dpRow = db.prepare('SELECT name, phone FROM delivery_partners WHERE id = ?').get(dpId);
    if (dpRow) {
      dpName = String(dpRow.name);
      dpPhone = String(dpRow.phone);
    }
  }

  const order: Order = {
    id: String(row.id),
    orderNumber: String(row.order_number),
    userId: String(row.user_id),
    status: String(row.status) as OrderStatus,
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount),
    couponCode: row.coupon_code ? String(row.coupon_code) : null,
    shippingFee: Number(row.shipping_fee),
    total: Number(row.total),
    paymentStatus: String(row.payment_status) as PaymentStatus,
    paymentMethod: (row.payment_method ? String(row.payment_method) : 'card') as PaymentMethod,
    paymentReference: row.payment_reference ? String(row.payment_reference) : null,
    paymentLast4: String(row.payment_last4),
    shippingName: String(row.shipping_name),
    shippingPhone: row.shipping_phone ? String(row.shipping_phone) : null,
    shippingEmail: row.shipping_email ? String(row.shipping_email) : null,
    shippingAddress: String(row.shipping_address),
    shippingCity: String(row.shipping_city),
    shippingState: row.shipping_state ? String(row.shipping_state) : null,
    shippingPostal: String(row.shipping_postal),
    deliveryPartnerId: dpId,
    deliveryPartnerName: dpName,
    deliveryPartnerPhone: dpPhone,
    deliveryStatus: (row.delivery_status ? String(row.delivery_status) : 'unassigned') as DeliveryTrackingStatus,
    deliveryTrackingNote: row.delivery_tracking_note ? String(row.delivery_tracking_note) : null,
    deliveryUpdatedAt: row.delivery_updated_at ? String(row.delivery_updated_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    items,
  };

  if (includeCustomer) {
    const customer = db.prepare('SELECT name, email FROM users WHERE id = ?').get(String(row.user_id));
    if (customer) {
      order.customerName = String(customer.name);
      order.customerEmail = String(customer.email);
    }
  }

  return order;
}

function computeCouponDiscount(coupon: Record<string, unknown>, subtotal: number): { valid: boolean; reason?: string; discountAmount: number; couponRecord: CouponRecord } {
  const discountType = (String(coupon.discount_type || 'percent') === 'fixed' ? 'fixed' : 'percent') as 'percent' | 'fixed';
  const discountValue = Number(coupon.discount_value ?? coupon.discount_percent ?? 0);
  const minSubtotal = Number(coupon.min_subtotal || 0);
  const expiryDate = coupon.expiry_date ? String(coupon.expiry_date) : null;
  const usageLimit = coupon.usage_limit !== null && coupon.usage_limit !== undefined ? Number(coupon.usage_limit) : null;
  const usedCount = Number(coupon.used_count || 0);
  const active = Number(coupon.active) === 1;

  const couponRecord: CouponRecord = {
    code: String(coupon.code),
    discountType,
    discountValue,
    discountPercent: Number(coupon.discount_percent || discountValue),
    minSubtotal,
    expiryDate,
    usageLimit,
    usedCount,
    active,
  };

  if (!active) {
    return { valid: false, reason: 'This coupon is no longer active.', discountAmount: 0, couponRecord };
  }
  if (expiryDate && new Date(expiryDate).getTime() < Date.now()) {
    return { valid: false, reason: `Coupon ${couponRecord.code} expired on ${expiryDate}.`, discountAmount: 0, couponRecord };
  }
  if (usageLimit !== null && usedCount >= usageLimit) {
    return { valid: false, reason: `Coupon ${couponRecord.code} has reached its usage limit.`, discountAmount: 0, couponRecord };
  }
  if (subtotal < minSubtotal) {
    return {
      valid: false,
      reason: `Code ${couponRecord.code} requires a minimum order subtotal of ₹${minSubtotal.toLocaleString('en-IN')}.`,
      discountAmount: 0,
      couponRecord,
    };
  }

  const discountAmount =
    discountType === 'fixed'
      ? Math.min(subtotal, Number(discountValue.toFixed(2)))
      : Number(((subtotal * discountValue) / 100).toFixed(2));

  return { valid: true, discountAmount, couponRecord };
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'StyleSense', timestamp: new Date().toISOString() });
});

app.get('/api/settings/checkout', (_req: Request, res: Response) => {
  res.json({
    codEnabled: getSetting('cod_enabled', 'true') === 'true',
    freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
    standardShippingFee: STANDARD_SHIPPING_FEE,
  });
});

// ================= AUTH =================
app.post('/api/auth/register', authLimiter, (req: AuthenticatedRequest, res: Response) => {
  const { name, email, phone, password, confirmPassword } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    return;
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 100) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (confirmPassword !== undefined && confirmPassword !== password) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const cleanPhone = typeof phone === 'string' && phone.trim() ? phone.trim().slice(0, 32) : null;
  const userId = `user-${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, role, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, 'customer', 1, ?)
  `).run(userId, name.trim(), normalizedEmail, cleanPhone, hashPassword(password), now);

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)!;
  const token = signSessionToken(userId, 'customer');
  setSessionCookie(res, token);
  res.status(201).json({ user: formatUser(userRow), token });
});

app.post('/api/auth/login', authLimiter, (req: AuthenticatedRequest, res: Response) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email / Login ID and password are required.' });
    return;
  }

  const identifier = email.trim();
  const userRow = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(identifier.toLowerCase());
  if (userRow) {
    if (!verifyPassword(password, String(userRow.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (userRow.is_active !== undefined && Number(userRow.is_active) === 0) {
      res.status(403).json({ error: 'This customer account is currently deactivated. Contact support.' });
      return;
    }
    const user = formatUser(userRow);
    const token = signSessionToken(user.id, user.role);
    setSessionCookie(res, token);
    res.json({ user, token });
    return;
  }

  const partnerRow = db
    .prepare('SELECT * FROM delivery_partners WHERE LOWER(email) = ? OR UPPER(login_id) = ?')
    .get(identifier.toLowerCase(), identifier.toUpperCase());

  if (!partnerRow || !partnerRow.password_hash || !verifyPassword(password, String(partnerRow.password_hash))) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (Number(partnerRow.is_active ?? 1) === 0) {
    res.status(403).json({ error: 'This delivery partner account is currently inactive. Contact operations admin.' });
    return;
  }

  const partnerUser = formatPartnerAsUser(partnerRow);
  const token = signSessionToken(partnerUser.id, 'partner');
  setSessionCookie(res, token);
  res.json({ user: partnerUser, token });
});

app.post('/api/auth/forgot-password', authLimiter, (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  res.json({
    ok: true,
    message:
      'If an account matches this email, password reset instructions have been queued. In test/demo environments, sign in with a demo account or update your password from Profile.',
  });
});

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req: AuthenticatedRequest, res: Response) => {
  if (!req.auth) {
    res.json({ user: null });
    return;
  }
  if (req.auth.role === 'partner') {
    const partnerRow = db.prepare('SELECT * FROM delivery_partners WHERE id = ?').get(req.auth.userId);
    if (!partnerRow || Number(partnerRow.is_active ?? 1) === 0) {
      res.json({ user: null });
      return;
    }
    res.json({ user: formatPartnerAsUser(partnerRow) });
    return;
  }
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth.userId);
  if (!userRow || (userRow.is_active !== undefined && Number(userRow.is_active) === 0)) {
    res.json({ user: null });
    return;
  }
  res.json({ user: formatUser(userRow) });
});

// ================= PROFILE =================
app.put('/api/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { name, phone, address, city, state, postalCode, addresses, heightCm, weightKg, chestCm, waistCm, hipCm, build, fitPreference } =
    req.body || {};
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId);
  if (!existing) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const nextName =
    name !== undefined
      ? typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 80
        ? name.trim()
        : null
      : String(existing.name);
  if (!nextName) {
    res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    return;
  }

  const nextPhone = phone !== undefined ? (typeof phone === 'string' ? phone.trim().slice(0, 32) : '') : existing.phone;
  const nextAddress = address !== undefined ? (typeof address === 'string' ? address.trim().slice(0, 160) : '') : existing.address;
  const nextCity = city !== undefined ? (typeof city === 'string' ? city.trim().slice(0, 80) : '') : existing.city;
  const nextState = state !== undefined ? (typeof state === 'string' ? state.trim().slice(0, 80) : '') : existing.state;
  const nextPostal = postalCode !== undefined ? (typeof postalCode === 'string' ? postalCode.trim().slice(0, 24) : '') : existing.postal_code;

  let nextAddressesJson = String(existing.addresses_json || '[]');
  if (Array.isArray(addresses)) {
    const cleanAddresses = addresses
      .filter((a) => a && typeof a.address === 'string' && a.address.trim().length > 2)
      .slice(0, 6)
      .map((a, i) => ({
        id: typeof a.id === 'string' && a.id ? a.id : `addr-${i + 1}`,
        label: typeof a.label === 'string' && a.label.trim() ? a.label.trim().slice(0, 30) : 'Address',
        fullName: typeof a.fullName === 'string' ? a.fullName.trim().slice(0, 80) : nextName,
        phone: typeof a.phone === 'string' ? a.phone.trim().slice(0, 32) : String(nextPhone || ''),
        address: String(a.address).trim().slice(0, 160),
        city: typeof a.city === 'string' ? a.city.trim().slice(0, 80) : '',
        state: typeof a.state === 'string' ? a.state.trim().slice(0, 80) : '',
        postalCode: typeof a.postalCode === 'string' ? a.postalCode.trim().slice(0, 24) : '',
        isDefault: Boolean(a.isDefault),
      }));
    nextAddressesJson = JSON.stringify(cleanAddresses);
  }

  let nextH = existing.height_cm;
  let nextW = existing.weight_kg;
  let nextChest = existing.chest_cm;
  let nextWaist = existing.waist_cm;
  let nextHip = existing.hip_cm;
  let nextBuild = existing.build;
  let nextFit = existing.fit_preference;

  if (heightCm !== undefined && heightCm !== null && heightCm !== '') {
    const h = Number(heightCm);
    if (!Number.isFinite(h) || h < 120 || h > 235) {
      res.status(400).json({ error: 'Height must be between 120 cm and 235 cm.' });
      return;
    }
    nextH = h;
  }
  if (weightKg !== undefined && weightKg !== null && weightKg !== '') {
    const w = Number(weightKg);
    if (!Number.isFinite(w) || w < 30 || w > 220) {
      res.status(400).json({ error: 'Weight must be between 30 kg and 220 kg.' });
      return;
    }
    nextW = w;
  }
  if (chestCm !== undefined) nextChest = chestCm ? Number(chestCm) : null;
  if (waistCm !== undefined) nextWaist = waistCm ? Number(waistCm) : null;
  if (hipCm !== undefined) nextHip = hipCm ? Number(hipCm) : null;
  if (build !== undefined && build !== null && build !== '') {
    if (!['lean', 'average', 'athletic', 'broad'].includes(String(build))) {
      res.status(400).json({ error: 'Please select a valid build type.' });
      return;
    }
    nextBuild = String(build);
  }
  if (fitPreference !== undefined && fitPreference !== null && fitPreference !== '') {
    if (!['fitted', 'regular', 'loose'].includes(String(fitPreference))) {
      res.status(400).json({ error: 'Please select a valid fit preference.' });
      return;
    }
    nextFit = String(fitPreference);
  }

  db.prepare(`
    UPDATE users
    SET name = ?, phone = ?, address = ?, city = ?, state = ?, postal_code = ?, addresses_json = ?,
        height_cm = ?, weight_kg = ?, chest_cm = ?, waist_cm = ?, hip_cm = ?, build = ?, fit_preference = ?
    WHERE id = ?
  `).run(
    nextName,
    nextPhone || null,
    nextAddress || null,
    nextCity || null,
    nextState || null,
    nextPostal || null,
    nextAddressesJson,
    nextH,
    nextW,
    nextChest,
    nextWaist,
    nextHip,
    nextBuild,
    nextFit,
    req.auth!.userId,
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId)!;
  res.json({ user: formatUser(updated) });
});

app.put('/api/profile/measurements', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { heightCm, weightKg, chestCm, waistCm, hipCm, build, fitPreference } = req.body || {};
  const h = Number(heightCm);
  const w = Number(weightKg);
  const validBuilds = ['lean', 'average', 'athletic', 'broad'];
  const validFits = ['fitted', 'regular', 'loose'];

  if (!Number.isFinite(h) || h < 120 || h > 235) {
    res.status(400).json({ error: 'Height must be between 120 cm and 235 cm.' });
    return;
  }
  if (!Number.isFinite(w) || w < 30 || w > 220) {
    res.status(400).json({ error: 'Weight must be between 30 kg and 220 kg.' });
    return;
  }
  if (!validBuilds.includes(String(build))) {
    res.status(400).json({ error: 'Please select a valid build type.' });
    return;
  }
  if (!validFits.includes(String(fitPreference))) {
    res.status(400).json({ error: 'Please select a valid fit preference.' });
    return;
  }

  db.prepare(`
    UPDATE users SET height_cm = ?, weight_kg = ?, chest_cm = ?, waist_cm = ?, hip_cm = ?, build = ?, fit_preference = ? WHERE id = ?
  `).run(
    h,
    w,
    chestCm ? Number(chestCm) : null,
    waistCm ? Number(waistCm) : null,
    hipCm ? Number(hipCm) : null,
    String(build),
    String(fitPreference),
    req.auth!.userId,
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId)!;
  res.json({ user: formatUser(updated) });
});

app.put('/api/profile/password', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and new password (min 8 chars) are required.' });
    return;
  }
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId);
  if (!userRow || !verifyPassword(currentPassword, String(userRow.password_hash))) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), req.auth!.userId);
  res.json({ ok: true });
});

// ================= WISHLIST & NEWSLETTER =================
app.get('/api/wishlist', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const rows = db
    .prepare(`
      SELECT p.* FROM wishlists w
      JOIN products p ON p.id = w.product_id
      WHERE w.user_id = ? AND COALESCE(p.is_active, 1) = 1
      ORDER BY w.created_at DESC
    `)
    .all(req.auth!.userId);
  res.json({ products: rows.map((r) => hydrateProduct(r)) });
});

app.post('/api/wishlist', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const productId = typeof req.body?.productId === 'string' ? req.body.productId : '';
  const prod = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
  if (!prod) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const existing = db
    .prepare('SELECT id FROM wishlists WHERE user_id = ? AND product_id = ?')
    .get(req.auth!.userId, productId);

  let saved = true;
  if (existing) {
    db.prepare('DELETE FROM wishlists WHERE id = ?').run(String(existing.id));
    saved = false;
  } else {
    db.prepare('INSERT INTO wishlists (id, user_id, product_id, created_at) VALUES (?, ?, ?, ?)').run(
      `wl-${crypto.randomUUID().slice(0, 10)}`,
      req.auth!.userId,
      productId,
      new Date().toISOString(),
    );
  }

  const rows = db
    .prepare(`
      SELECT p.* FROM wishlists w
      JOIN products p ON p.id = w.product_id
      WHERE w.user_id = ? AND COALESCE(p.is_active, 1) = 1
      ORDER BY w.created_at DESC
    `)
    .all(req.auth!.userId);
  res.json({ saved, products: rows.map((r) => hydrateProduct(r)) });
});

app.delete('/api/wishlist/:productId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  db.prepare('DELETE FROM wishlists WHERE user_id = ? AND product_id = ?').run(
    req.auth!.userId,
    req.params.productId,
  );
  const rows = db
    .prepare(`
      SELECT p.* FROM wishlists w
      JOIN products p ON p.id = w.product_id
      WHERE w.user_id = ? AND COALESCE(p.is_active, 1) = 1
      ORDER BY w.created_at DESC
    `)
    .all(req.auth!.userId);
  res.json({ products: rows.map((r) => hydrateProduct(r)) });
});

app.post('/api/newsletter', (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM newsletter_subscribers WHERE email = ?').get(email);
  if (existing) {
    res.json({ ok: true, message: 'You are already subscribed to StyleSense Atelier updates.' });
    return;
  }
  db.prepare('INSERT INTO newsletter_subscribers (id, email, created_at) VALUES (?, ?, ?)').run(
    `nl-${crypto.randomUUID().slice(0, 10)}`,
    email,
    new Date().toISOString(),
  );
  res.status(201).json({ ok: true, message: 'Subscribed to seasonal edits and private releases.' });
});

// ================= PRODUCTS & CATALOG =================
app.get('/api/products', (req: AuthenticatedRequest, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
  const brand = typeof req.query.brand === 'string' ? req.query.brand.trim().toLowerCase() : '';
  const styleTag = typeof req.query.styleTag === 'string' ? req.query.styleTag.trim().toLowerCase() : '';
  const size = typeof req.query.size === 'string' ? req.query.size.trim() : '';
  const color = typeof req.query.color === 'string' ? req.query.color.trim().toLowerCase() : '';
  const fit = typeof req.query.fit === 'string' ? req.query.fit.trim().toLowerCase() : '';
  const minPrice = req.query.minPrice ? Number(req.query.minPrice) : 0;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : Number.POSITIVE_INFINITY;
  const minRating = req.query.minRating ? Number(req.query.minRating) : 0;
  const discountedOnly = req.query.discounted === 'true';
  const inStockOnly = req.query.inStock === 'true';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';
  const featuredOnly = req.query.featured === 'true';
  const includeInactive = req.query.includeInactive === 'true' && req.auth?.role === 'admin';

  const productRows = db.prepare('SELECT * FROM products').all();
  const variantRows = db
    .prepare(
      "SELECT * FROM product_variants ORDER BY CASE size WHEN 'XS' THEN 1 WHEN 'S' THEN 2 WHEN 'M' THEN 3 WHEN 'L' THEN 4 WHEN 'XL' THEN 5 ELSE 6 END",
    )
    .all();

  const variantsByProduct = new Map<string, Record<string, unknown>[]>();
  for (const v of variantRows) {
    const pid = String(v.product_id);
    const list = variantsByProduct.get(pid) || [];
    list.push(v);
    variantsByProduct.set(pid, list);
  }

  let products = productRows.map((row) => hydrateProduct(row, variantsByProduct.get(String(row.id)) || []));

  if (!includeInactive) {
    products = products.filter((p) => p.isActive);
  }
  if (featuredOnly) {
    products = products.filter((p) => p.isFeatured);
  }
  if (department && department !== 'All') {
    products = products.filter((p) => p.department.toLowerCase() === department.toLowerCase());
  }
  if (category && category !== 'All') {
    products = products.filter((p) => p.category === category);
  }
  if (styleTag && styleTag !== 'all') {
    products = products.filter(
      (p) =>
        p.tags.some((t) => t.toLowerCase() === styleTag || t.toLowerCase().includes(styleTag)) ||
        p.name.toLowerCase().includes(styleTag),
    );
  }
  if (brand && brand !== 'all') {
    products = products.filter((p) => p.brand.toLowerCase() === brand);
  }
  if (color && color !== 'all') {
    products = products.filter((p) => p.color.toLowerCase() === color);
  }
  if (fit && fit !== 'all') {
    products = products.filter((p) => p.fitType === fit);
  }
  if (size && size !== 'all') {
    products = products.filter((p) => p.variants.some((v) => v.size === size && v.stock > 0));
  }
  if (Number.isFinite(minPrice) && minPrice > 0) {
    products = products.filter((p) => p.effectivePrice >= minPrice);
  }
  if (Number.isFinite(maxPrice) && maxPrice < Number.POSITIVE_INFINITY) {
    products = products.filter((p) => p.effectivePrice <= maxPrice);
  }
  if (Number.isFinite(minRating) && minRating > 0) {
    products = products.filter((p) => p.ratingAvg >= minRating);
  }
  if (discountedOnly) {
    products = products.filter((p) => p.discountPercent > 0);
  }
  if (inStockOnly) {
    products = products.filter((p) => p.totalStock > 0);
  }
  if (q) {
    products = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }

  if (sort === 'price_asc') {
    products.sort((a, b) => a.effectivePrice - b.effectivePrice);
  } else if (sort === 'price_desc') {
    products.sort((a, b) => b.effectivePrice - a.effectivePrice);
  } else if (sort === 'rating') {
    products.sort((a, b) => b.ratingAvg - a.ratingAvg);
  } else if (sort === 'popular') {
    products.sort((a, b) => b.reviewCount - a.reviewCount || b.ratingAvg - a.ratingAvg);
  } else if (sort === 'newest') {
    products.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else {
    products.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.ratingAvg - a.ratingAvg);
  }

  res.json({ products });
});

app.get('/api/products/:idOrSlug', (req: Request, res: Response) => {
  const key = req.params.idOrSlug;
  const row = db.prepare('SELECT * FROM products WHERE id = ? OR slug = ?').get(key, key);
  if (!row) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  res.json({ product: hydrateProduct(row) });
});

app.post('/api/products/visual-search', aiLimiter, async (req: Request, res: Response) => {
  const { imageDataUrl, description } = req.body || {};
  const hasImage = typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/');
  const hasText = typeof description === 'string' && description.trim().length > 0;
  if (!hasImage && !hasText) {
    res.status(400).json({ error: 'Please upload a reference photo or enter a style description.' });
    return;
  }
  if (hasImage && imageDataUrl.length > 5_500_000) {
    res.status(400).json({ error: 'Reference image is too large (max 4 MB).' });
    return;
  }

  try {
    const result = await visualStyleSearch(
      hasImage ? imageDataUrl : undefined,
      hasText ? String(description).slice(0, 240) : undefined,
    );
    res.json({ result });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Visual search failed.' });
  }
});

// ================= REVIEWS =================
function getProductReviews(productId: string) {
  const rows = db.prepare('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC').all(productId);
  return rows.map((r) => ({
    id: String(r.id),
    productId: String(r.product_id),
    userId: String(r.user_id),
    userName: String(r.user_name),
    rating: Number(r.rating),
    fitFeedback: String(r.fit_feedback),
    comment: String(r.comment),
    createdAt: String(r.created_at),
  }));
}

app.get('/api/products/:id/reviews', (req: Request, res: Response) => {
  res.json({ reviews: getProductReviews(req.params.id) });
});

app.get('/api/reviews/:productId', (req: Request, res: Response) => {
  res.json({ reviews: getProductReviews(req.params.productId) });
});

function handlePostReview(req: AuthenticatedRequest, res: Response, productId: string): void {
  const productRow = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
  if (!productRow) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const { rating, fitFeedback, comment } = req.body || {};
  const numRating = Number(rating);
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    return;
  }
  const cleanFit = ['runs_small', 'true_to_size', 'runs_large'].includes(String(fitFeedback))
    ? String(fitFeedback)
    : 'true_to_size';

  if (typeof comment !== 'string' || comment.trim().length < 5 || comment.trim().length > 600) {
    res.status(400).json({ error: 'Review comment must be between 5 and 600 characters.' });
    return;
  }

  const userRow = db.prepare('SELECT name FROM users WHERE id = ?').get(req.auth!.userId);
  const reviewId = `rev-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO reviews (id, product_id, user_id, user_name, rating, fit_feedback, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    reviewId,
    productId,
    req.auth!.userId,
    userRow ? String(userRow.name) : 'Customer',
    numRating,
    cleanFit,
    comment.trim(),
    now,
  );

  db.prepare(`
    UPDATE products
    SET
      rating_avg = COALESCE((SELECT ROUND(AVG(rating), 2) FROM reviews WHERE product_id = ?), 0),
      review_count = (SELECT COUNT(*) FROM reviews WHERE product_id = ?)
    WHERE id = ?
  `).run(productId, productId, productId);

  const created = db.prepare('SELECT * FROM reviews WHERE id = ?').get(reviewId)!;
  res.status(201).json({
    review: {
      id: String(created.id),
      productId: String(created.product_id),
      userId: String(created.user_id),
      userName: String(created.user_name),
      rating: Number(created.rating),
      fitFeedback: String(created.fit_feedback),
      comment: String(created.comment),
      createdAt: String(created.created_at),
    },
  });
}

app.post('/api/products/:id/reviews', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  handlePostReview(req, res, req.params.id);
});

app.post('/api/reviews', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const pid = typeof req.body?.productId === 'string' ? req.body.productId : '';
  handlePostReview(req, res, pid);
});

// ================= SIZE CHARTS & AI RECOMMENDER =================
app.get('/api/size-charts', (req: Request, res: Response) => {
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const includeInactive = req.query.includeInactive === 'true';
  const rows = category
    ? db
        .prepare(
          `SELECT * FROM size_charts WHERE category = ? ${
            includeInactive ? '' : 'AND COALESCE(is_active, 1) = 1'
          } ORDER BY CASE size WHEN 'XS' THEN 1 WHEN 'S' THEN 2 WHEN 'M' THEN 3 WHEN 'L' THEN 4 WHEN 'XL' THEN 5 ELSE 6 END`,
        )
        .all(category)
    : db
        .prepare(
          `SELECT * FROM size_charts ${
            includeInactive ? '' : 'WHERE COALESCE(is_active, 1) = 1'
          } ORDER BY category, CASE size WHEN 'XS' THEN 1 WHEN 'S' THEN 2 WHEN 'M' THEN 3 WHEN 'L' THEN 4 WHEN 'XL' THEN 5 ELSE 6 END`,
        )
        .all();

  res.json({
    sizeCharts: rows.map((r) => ({
      id: String(r.id),
      category: String(r.category),
      size: String(r.size),
      minHeightCm: Number(r.min_height_cm),
      maxHeightCm: Number(r.max_height_cm),
      minWeightKg: Number(r.min_weight_kg),
      maxWeightKg: Number(r.max_weight_kg),
      chestCm: Number(r.chest_cm),
      waistCm: Number(r.waist_cm),
      hipCm: Number(r.hip_cm ?? 94),
      lengthCm: Number(r.length_cm ?? 72),
      fitNotes: String(r.fit_notes),
      isActive: r.is_active === undefined ? true : Number(r.is_active) === 1,
    })),
  });
});

async function handleSizeRecommend(req: Request, res: Response): Promise<void> {
  const { productId, category, heightCm, weightKg, chestCm, waistCm, hipCm, build, fitPreference } = req.body || {};
  const validBuilds = ['lean', 'average', 'athletic', 'broad'];
  const validFits = ['fitted', 'regular', 'loose'];

  try {
    const recommendation = await recommendSizeWithAI({
      productId: typeof productId === 'string' ? productId : undefined,
      category: typeof category === 'string' ? category : undefined,
      heightCm: heightCm !== undefined && heightCm !== '' ? Number(heightCm) : undefined,
      weightKg: weightKg !== undefined && weightKg !== '' ? Number(weightKg) : undefined,
      chestCm: chestCm !== undefined && chestCm !== '' ? Number(chestCm) : undefined,
      waistCm: waistCm !== undefined && waistCm !== '' ? Number(waistCm) : undefined,
      hipCm: hipCm !== undefined && hipCm !== '' ? Number(hipCm) : undefined,
      build: validBuilds.includes(String(build)) ? (String(build) as BuildType) : 'average',
      fitPreference: validFits.includes(String(fitPreference))
        ? (String(fitPreference) as FitPreference)
        : 'regular',
    });
    res.json({ recommendation });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to calculate size.' });
  }
}

app.post('/api/ai/size-recommendation', aiLimiter, handleSizeRecommend);
app.post('/api/size-recommend', aiLimiter, handleSizeRecommend);
app.post('/api/size/recommend', aiLimiter, handleSizeRecommend);

// ================= AI OUTFIT SUGGESTIONS & CHATBOT =================
async function handleOutfitSuggest(req: Request, res: Response): Promise<void> {
  const { productId, occasion, refresh } = req.body || {};
  if (typeof productId !== 'string' || !productId.trim()) {
    res.status(400).json({ error: 'Product ID is required for outfit suggestions.' });
    return;
  }
  const cleanOccasion =
    typeof occasion === 'string' && occasion.trim() ? occasion.trim().slice(0, 60) : 'Office';

  try {
    const outfit = await generateOutfitSuggestion(productId.trim(), cleanOccasion, Boolean(refresh));
    res.json({ outfit });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to generate outfit suggestion.' });
  }
}

app.post('/api/ai/outfit-suggestions', aiLimiter, handleOutfitSuggest);
app.post('/api/outfits/suggest', aiLimiter, handleOutfitSuggest);

app.post('/api/ai/chat', aiLimiter, async (req: Request, res: Response) => {
  const { message, history } = req.body || {};
  if (typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'Please type a fashion question to ask the StyleSense AI Stylist.' });
    return;
  }
  if (message.trim().length > 600) {
    res.status(400).json({ error: 'Message is too long (maximum 600 characters).' });
    return;
  }

  const safeHistory = Array.isArray(history)
    ? history
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string')
        .slice(-6)
        .map((h) => ({ role: h.role as 'user' | 'assistant', text: String(h.text).slice(0, 300) }))
    : [];

  try {
    const result = await chatWithStylist(message.trim(), safeHistory);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'AI Stylist is temporarily unavailable.' });
  }
});

// ================= CART & COUPONS =================
function getUserCart(userId: string) {
  const rows = db
    .prepare(`
      SELECT
        ci.id as cart_item_id,
        ci.product_id,
        ci.size,
        ci.quantity,
        p.name as product_name,
        p.slug as product_slug,
        p.category as product_category,
        p.images as product_images,
        p.color,
        p.color_hex,
        p.price,
        p.discount_percent,
        COALESCE(pv.stock, 0) as available_stock
      FROM cart_items ci
      JOIN products p ON p.id = ci.product_id
      LEFT JOIN product_variants pv ON pv.product_id = ci.product_id AND pv.size = ci.size
      WHERE ci.user_id = ?
      ORDER BY ci.created_at DESC
    `)
    .all(userId);

  return rows.map((r) => {
    const originalPrice = Number(r.price);
    const discountPercent = Number(r.discount_percent || 0);
    const unitPrice = Number((originalPrice * (1 - discountPercent / 100)).toFixed(2));
    let image = '';
    try {
      const parsed = JSON.parse(String(r.product_images || '[]')) as string[];
      image = parsed[0] || '';
    } catch {
      image = '';
    }
    return {
      id: String(r.cart_item_id),
      productId: String(r.product_id),
      size: String(r.size),
      quantity: Number(r.quantity),
      productName: String(r.product_name),
      productSlug: String(r.product_slug),
      productCategory: String(r.product_category),
      productImage: image,
      color: String(r.color),
      colorHex: String(r.color_hex),
      unitPrice,
      originalPrice,
      discountPercent,
      availableStock: Number(r.available_stock),
    };
  });
}

app.get('/api/cart', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ items: getUserCart(req.auth!.userId) });
});

app.post('/api/cart', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { productId, size, quantity } = req.body || {};
  const qty = Number(quantity ?? 1);
  if (typeof productId !== 'string' || typeof size !== 'string' || !Number.isInteger(qty) || qty < 1 || qty > 20) {
    res.status(400).json({ error: 'Valid product, size, and quantity (1-20) are required.' });
    return;
  }

  const prod = db.prepare('SELECT COALESCE(is_active, 1) as is_active FROM products WHERE id = ?').get(productId);
  if (!prod || Number(prod.is_active) === 0) {
    res.status(404).json({ error: 'This product is currently unavailable.' });
    return;
  }

  const variant = db
    .prepare('SELECT stock FROM product_variants WHERE product_id = ? AND size = ?')
    .get(productId, size);
  if (!variant) {
    res.status(404).json({ error: 'Selected size variant was not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ? AND size = ?')
    .get(req.auth!.userId, productId, size);

  const desiredQty = existing ? Number(existing.quantity) + qty : qty;
  if (desiredQty > Number(variant.stock)) {
    res.status(409).json({
      error: `Only ${Number(variant.stock)} unit(s) left in stock for size ${size}.`,
    });
    return;
  }

  if (existing) {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(desiredQty, String(existing.id));
  } else {
    db.prepare(`
      INSERT INTO cart_items (id, user_id, product_id, size, quantity, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(`ci-${crypto.randomUUID().slice(0, 10)}`, req.auth!.userId, productId, size, qty, new Date().toISOString());
  }

  res.status(201).json({ items: getUserCart(req.auth!.userId) });
});

app.post('/api/cart/batch', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { entries } = req.body || {};
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > 10) {
    res.status(400).json({ error: 'Provide 1 to 10 items to add to cart.' });
    return;
  }

  const added: string[] = [];
  const skipped: string[] = [];

  for (const entry of entries) {
    const productId = String(entry?.productId || '');
    const size = String(entry?.size || '');
    const qty = Number(entry?.quantity ?? 1);
    if (!productId || !size || !Number.isInteger(qty) || qty < 1) {
      skipped.push(productId || 'item');
      continue;
    }

    const variant = db
      .prepare('SELECT stock FROM product_variants WHERE product_id = ? AND size = ?')
      .get(productId, size);
    if (!variant || Number(variant.stock) < qty) {
      skipped.push(productId);
      continue;
    }

    const existing = db
      .prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ? AND size = ?')
      .get(req.auth!.userId, productId, size);
    const desiredQty = existing ? Number(existing.quantity) + qty : qty;

    if (desiredQty > Number(variant.stock)) {
      skipped.push(productId);
      continue;
    }

    if (existing) {
      db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(desiredQty, String(existing.id));
    } else {
      db.prepare(`
        INSERT INTO cart_items (id, user_id, product_id, size, quantity, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(`ci-${crypto.randomUUID().slice(0, 10)}`, req.auth!.userId, productId, size, qty, new Date().toISOString());
    }
    added.push(productId);
  }

  res.json({ items: getUserCart(req.auth!.userId), addedCount: added.length, skippedCount: skipped.length });
});

function handleUpdateCartItem(req: AuthenticatedRequest, res: Response): void {
  const { quantity } = req.body || {};
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 0 || qty > 20) {
    res.status(400).json({ error: 'Quantity must be between 0 and 20.' });
    return;
  }

  const cartRow = db
    .prepare('SELECT * FROM cart_items WHERE id = ? AND user_id = ?')
    .get(req.params.itemId, req.auth!.userId);
  if (!cartRow) {
    res.status(404).json({ error: 'Cart item not found.' });
    return;
  }

  if (qty === 0) {
    db.prepare('DELETE FROM cart_items WHERE id = ?').run(req.params.itemId);
    res.json({ items: getUserCart(req.auth!.userId) });
    return;
  }

  const variant = db
    .prepare('SELECT stock FROM product_variants WHERE product_id = ? AND size = ?')
    .get(String(cartRow.product_id), String(cartRow.size));
  const available = variant ? Number(variant.stock) : 0;
  if (qty > available) {
    res.status(409).json({ error: `Only ${available} unit(s) available in size ${String(cartRow.size)}.` });
    return;
  }

  db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(qty, req.params.itemId);
  res.json({ items: getUserCart(req.auth!.userId) });
}

app.patch('/api/cart/:itemId', requireAuth, handleUpdateCartItem);
app.put('/api/cart/:itemId', requireAuth, handleUpdateCartItem);

app.delete('/api/cart/:itemId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  db.prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?').run(req.params.itemId, req.auth!.userId);
  res.json({ items: getUserCart(req.auth!.userId) });
});

app.post('/api/coupons/validate', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const subtotal = Number(req.body?.subtotal || 0);
  if (!code) {
    res.status(400).json({ error: 'Please enter a coupon code.' });
    return;
  }
  const coupon = db.prepare('SELECT * FROM coupons WHERE code = ?').get(code);
  if (!coupon) {
    res.status(404).json({ error: 'Coupon code is invalid.' });
    return;
  }
  const check = computeCouponDiscount(coupon, subtotal);
  if (!check.valid) {
    res.status(400).json({ error: check.reason || 'Coupon cannot be applied.' });
    return;
  }
  res.json({
    coupon: {
      ...check.couponRecord,
      discountAmount: check.discountAmount,
    },
  });
});

// ================= PAYMENTS (TEST MODE VERIFICATION) =================
app.post('/api/payments/create', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { couponCode, provider } = req.body || {};
  const userId = req.auth!.userId;
  const items = getUserCart(userId);
  if (items.length === 0) {
    res.status(400).json({ error: 'Your shopping bag is empty.' });
    return;
  }

  for (const item of items) {
    if (item.availableStock < item.quantity) {
      res.status(409).json({
        error: `"${item.productName}" (Size ${item.size}) only has ${item.availableStock} remaining in stock.`,
      });
      return;
    }
  }

  const subtotal = Number(items.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0).toFixed(2));
  let discountAmount = 0;
  if (typeof couponCode === 'string' && couponCode.trim()) {
    const coupon = db.prepare('SELECT * FROM coupons WHERE code = ?').get(couponCode.trim().toUpperCase());
    if (coupon) {
      const check = computeCouponDiscount(coupon, subtotal);
      if (check.valid) discountAmount = check.discountAmount;
    }
  }
  const netSubtotal = Math.max(0, subtotal - discountAmount);
  const shippingFee = netSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const total = Number((netSubtotal + shippingFee).toFixed(2));

  const intentId = `pi_${crypto.randomUUID().slice(0, 12)}`;
  const reference = `rzp_test_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`
    INSERT INTO payment_intents (id, user_id, provider, amount, currency, status, reference, created_at)
    VALUES (?, ?, ?, ?, 'INR', 'created', ?, ?)
  `).run(intentId, userId, String(provider || 'razorpay_test'), total, reference, new Date().toISOString());

  res.status(201).json({
    paymentIntent: {
      id: intentId,
      amount: total,
      currency: 'INR',
      reference,
      provider: String(provider || 'razorpay_test'),
    },
  });
});

app.post('/api/payments/verify', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { paymentIntentId, cardNumber, simulateFailure } = req.body || {};
  const intent = db
    .prepare('SELECT * FROM payment_intents WHERE id = ? AND user_id = ?')
    .get(String(paymentIntentId || ''), req.auth!.userId);

  if (!intent) {
    res.status(404).json({ error: 'Payment session not found or expired.' });
    return;
  }

  const digits = String(cardNumber || '').replace(/\D/g, '');
  if (simulateFailure || digits.endsWith('0002')) {
    db.prepare("UPDATE payment_intents SET status = 'failed' WHERE id = ?").run(String(intent.id));
    res.status(402).json({
      verified: false,
      error: 'Test-mode payment declined by issuing bank (card ending in 0002). Please retry with Visa test 4242 or choose Cash on Delivery.',
    });
    return;
  }

  if (digits.length < 4) {
    res.status(400).json({ error: 'Valid test payment card details are required.' });
    return;
  }

  const signature = crypto
    .createHmac('sha256', process.env.PAYMENT_KEY_SECRET || 'stylesense_test_secret')
    .update(`${String(intent.id)}|${String(intent.reference)}`)
    .digest('hex');

  db.prepare("UPDATE payment_intents SET status = 'verified' WHERE id = ?").run(String(intent.id));

  res.json({
    verified: true,
    paymentIntentId: String(intent.id),
    paymentReference: String(intent.reference),
    signature,
    last4: digits.slice(-4),
  });
});

// ================= ORDERS & ATOMIC CHECKOUT =================
function handleListMyOrders(req: AuthenticatedRequest, res: Response): void {
  const rows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.auth!.userId);
  res.json({ orders: rows.map((r) => hydrateOrder(r)) });
}

app.get('/api/orders', requireAuth, handleListMyOrders);
app.get('/api/orders/my', requireAuth, handleListMyOrders);
app.get('/api/orders/my-orders', requireAuth, handleListMyOrders);

app.get('/api/orders/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!row) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (String(row.user_id) !== req.auth!.userId && req.auth!.role !== 'admin') {
    res.status(403).json({ error: 'Not authorized to view this order.' });
    return;
  }
  res.json({ order: hydrateOrder(row, true) });
});

app.post('/api/orders', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const {
    shippingName,
    shippingPhone,
    shippingEmail,
    shippingAddress,
    shippingCity,
    shippingState,
    shippingPostal,
    couponCode,
    paymentMethod,
    paymentIntentId,
    cardNumber,
  } = req.body || {};

  if (
    typeof shippingName !== 'string' ||
    shippingName.trim().length < 2 ||
    typeof shippingAddress !== 'string' ||
    shippingAddress.trim().length < 4 ||
    typeof shippingCity !== 'string' ||
    shippingCity.trim().length < 2 ||
    typeof shippingPostal !== 'string' ||
    shippingPostal.trim().length < 3
  ) {
    res.status(400).json({ error: 'Please complete all required shipping address fields.' });
    return;
  }

  const userId = req.auth!.userId;
  const method: PaymentMethod = ['card', 'razorpay_test', 'stripe_test', 'cod'].includes(String(paymentMethod))
    ? (String(paymentMethod) as PaymentMethod)
    : 'card';

  if (method === 'cod' && getSetting('cod_enabled', 'true') !== 'true') {
    res.status(400).json({ error: 'Cash on Delivery is currently disabled by store administration.' });
    return;
  }

  let paymentStatus: PaymentStatus = 'paid';
  let paymentLast4 = 'COD';
  let paymentReference: string | null = null;

  if (method === 'cod') {
    paymentStatus = 'pending';
    paymentLast4 = 'COD';
    paymentReference = `cod_${crypto.randomBytes(4).toString('hex')}`;
  } else {
    if (typeof paymentIntentId === 'string' && paymentIntentId.trim()) {
      const intent = db
        .prepare('SELECT * FROM payment_intents WHERE id = ? AND user_id = ?')
        .get(paymentIntentId.trim(), userId);
      if (!intent || String(intent.status) !== 'verified') {
        res.status(402).json({
          error: 'Payment has not been verified yet. Please complete payment verification first.',
          paymentFailed: true,
        });
        return;
      }
      paymentReference = String(intent.reference);
    }

    const digits = String(cardNumber || '').replace(/\D/g, '');
    if (digits.length < 4) {
      res.status(400).json({ error: 'Please enter a valid test payment card number.' });
      return;
    }
    if (digits.endsWith('0002')) {
      res.status(402).json({
        error: 'Test-mode payment declined by issuing bank (card ending in 0002). Please retry with Visa test 4242.',
        paymentFailed: true,
      });
      return;
    }
    paymentLast4 = digits.slice(-4);
    if (!paymentReference) {
      paymentReference = `pay_${crypto.randomBytes(6).toString('hex')}`;
    }
  }

  try {
    db.exec('BEGIN IMMEDIATE');

    const cartRows = db
      .prepare(`
        SELECT ci.id, ci.product_id, ci.size, ci.quantity, p.name, p.price, p.discount_percent, p.images, COALESCE(p.is_active, 1) as is_active
        FROM cart_items ci
        JOIN products p ON p.id = ci.product_id
        WHERE ci.user_id = ?
      `)
      .all(userId);

    if (cartRows.length === 0) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'Your shopping bag is empty.' });
      return;
    }

    let subtotal = 0;
    const verifiedItems: Array<{
      productId: string;
      productName: string;
      productImage: string;
      size: string;
      quantity: number;
      unitPrice: number;
    }> = [];

    for (const item of cartRows) {
      const pid = String(item.product_id);
      const size = String(item.size);
      const qty = Number(item.quantity);
      const name = String(item.name);

      if (Number(item.is_active) === 0) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: `"${name}" is no longer available.` });
        return;
      }

      const variant = db
        .prepare('SELECT stock FROM product_variants WHERE product_id = ? AND size = ?')
        .get(pid, size);
      const currentStock = variant ? Number(variant.stock) : 0;

      if (currentStock < qty) {
        db.exec('ROLLBACK');
        res.status(409).json({
          error:
            currentStock === 0
              ? `"${name}" (Size ${size}) sold out before checkout completed. Please remove it from your bag.`
              : `Stock changed for "${name}" (Size ${size}): only ${currentStock} remaining, but your bag has ${qty}.`,
        });
        return;
      }

      const updateRes = db
        .prepare('UPDATE product_variants SET stock = stock - ? WHERE product_id = ? AND size = ? AND stock >= ?')
        .run(qty, pid, size, qty);

      if (Number(updateRes.changes) !== 1) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: `Inventory changed for "${name}" (Size ${size}). Please review your bag.` });
        return;
      }

      const price = Number(item.price);
      const disc = Number(item.discount_percent || 0);
      const unitPrice = Number((price * (1 - disc / 100)).toFixed(2));
      subtotal += unitPrice * qty;

      let img = '';
      try {
        img = (JSON.parse(String(item.images || '[]')) as string[])[0] || '';
      } catch {
        img = '';
      }

      verifiedItems.push({
        productId: pid,
        productName: name,
        productImage: img,
        size,
        quantity: qty,
        unitPrice,
      });
    }

    subtotal = Number(subtotal.toFixed(2));
    let discountAmount = 0;
    let appliedCoupon: string | null = null;

    if (typeof couponCode === 'string' && couponCode.trim()) {
      const cleanCode = couponCode.trim().toUpperCase();
      const coupon = db.prepare('SELECT * FROM coupons WHERE code = ?').get(cleanCode);
      if (!coupon) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: `Coupon ${cleanCode} is invalid.` });
        return;
      }
      const check = computeCouponDiscount(coupon, subtotal);
      if (!check.valid) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: check.reason || `Coupon ${cleanCode} cannot be applied.` });
        return;
      }
      discountAmount = check.discountAmount;
      appliedCoupon = cleanCode;
      db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?').run(cleanCode);
    }

    const netSubtotal = Math.max(0, subtotal - discountAmount);
    const shippingFee = netSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
    const total = Number((netSubtotal + shippingFee).toFixed(2));
    const orderId = `ord-${crypto.randomUUID().slice(0, 10)}`;
    const orderNumber = `SS-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO orders (
        id, order_number, user_id, status, subtotal, discount_amount, coupon_code,
        shipping_fee, total, payment_status, payment_method, payment_reference, payment_last4,
        shipping_name, shipping_phone, shipping_email, shipping_address, shipping_city, shipping_state, shipping_postal,
        created_at, updated_at
      ) VALUES (?, ?, ?, 'placed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId,
      orderNumber,
      userId,
      subtotal,
      discountAmount,
      appliedCoupon,
      shippingFee,
      total,
      paymentStatus,
      method,
      paymentReference,
      paymentLast4,
      shippingName.trim(),
      typeof shippingPhone === 'string' ? shippingPhone.trim() : null,
      typeof shippingEmail === 'string' ? shippingEmail.trim() : null,
      shippingAddress.trim(),
      shippingCity.trim(),
      typeof shippingState === 'string' ? shippingState.trim() : null,
      shippingPostal.trim(),
      now,
      now,
    );

    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (id, order_id, product_id, product_name, product_image, size, quantity, unit_price)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const vi of verifiedItems) {
      insertOrderItem.run(
        `oi-${crypto.randomUUID().slice(0, 10)}`,
        orderId,
        vi.productId,
        vi.productName,
        vi.productImage,
        vi.size,
        vi.quantity,
        vi.unitPrice,
      );
    }

    if (typeof paymentIntentId === 'string' && paymentIntentId.trim()) {
      db.prepare("UPDATE payment_intents SET status = 'consumed' WHERE id = ?").run(paymentIntentId.trim());
    }

    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
    db.exec('COMMIT');

    const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)!;
    res.status(201).json({ order: hydrateOrder(createdOrder) });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Checkout failed.' });
  }
});

app.post('/api/orders/:id/cancel', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!orderRow) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (String(orderRow.user_id) !== req.auth!.userId && req.auth!.role !== 'admin') {
    res.status(403).json({ error: 'Not authorized to cancel this order.' });
    return;
  }
  const currentStatus = String(orderRow.status);
  if (!['placed', 'packed'].includes(currentStatus)) {
    res.status(400).json({
      error: `Orders in "${currentStatus}" status cannot be cancelled online.`,
    });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(String(orderRow.id));
    const restoreStock = db.prepare('UPDATE product_variants SET stock = stock + ? WHERE product_id = ? AND size = ?');
    for (const item of items) {
      restoreStock.run(Number(item.quantity), String(item.product_id), String(item.size));
    }

    const nextPaymentStatus = String(orderRow.payment_status) === 'paid' ? 'refunded' : String(orderRow.payment_status);
    db.prepare('UPDATE orders SET status = ?, payment_status = ?, updated_at = ? WHERE id = ?').run(
      'cancelled',
      nextPaymentStatus,
      new Date().toISOString(),
      String(orderRow.id),
    );
    db.exec('COMMIT');
    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(String(orderRow.id))!;
    res.json({ order: hydrateOrder(updated) });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to cancel order.' });
  }
});

// ================= ADMIN ROUTES =================
function handleAdminSummary(_req: AuthenticatedRequest, res: Response): void {
  const allOrders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  const paidOrders = allOrders.filter((o) => String(o.payment_status) === 'paid');
  const activeRevenueOrders = allOrders.filter(
    (o) => String(o.status) !== 'cancelled' && String(o.payment_status) !== 'failed',
  );

  const totalRevenue = Number(
    paidOrders.reduce((acc, o) => acc + Number(o.total), 0).toFixed(2),
  );
  const totalOrders = allOrders.length;
  const pendingOrders = allOrders.filter((o) => ['placed', 'packed'].includes(String(o.status))).length;
  const averageOrderValue =
    paidOrders.length > 0 ? Number((totalRevenue / paidOrders.length).toFixed(2)) : 0;

  const ordersByStatus: Record<string, number> = {
    placed: 0,
    packed: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
  };
  for (const o of allOrders) {
    const st = String(o.status);
    ordersByStatus[st] = (ordersByStatus[st] || 0) + 1;
  }

  const lowStockRows = db
    .prepare(`
      SELECT p.id, p.name, p.category, pv.size, pv.stock
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      WHERE pv.stock <= 2
      ORDER BY pv.stock ASC, p.name ASC
      LIMIT 15
    `)
    .all();

  const variants = db.prepare('SELECT stock FROM product_variants').all();
  const lowStockCount = variants.filter((v) => Number(v.stock) > 0 && Number(v.stock) <= 2).length;
  const outOfStockCount = variants.filter((v) => Number(v.stock) === 0).length;
  const totalProducts = Number((db.prepare('SELECT COUNT(*) as cnt FROM products').get() || { cnt: 0 }).cnt);
  const totalCustomers = Number(
    (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'customer'").get() || { cnt: 0 }).cnt,
  );
  const recentOrderRows = allOrders.slice(0, 6);

  const catRows = db
    .prepare(`
      SELECT p.category, SUM(oi.quantity * oi.unit_price) as revenue, SUM(oi.quantity) as units
      FROM order_items oi
      JOIN products p ON p.id = oi.product_id
      JOIN orders o ON o.id = oi.order_id
      WHERE o.status != 'cancelled'
      GROUP BY p.category
      ORDER BY revenue DESC
    `)
    .all();

  const deliveredOrders = ordersByStatus.delivered || 0;
  const cancelledOrders = ordersByStatus.cancelled || 0;
  const activeDeliveryPartners = Number(
    (db.prepare('SELECT COUNT(*) as cnt FROM delivery_partners WHERE is_active = 1').get() || { cnt: 0 }).cnt,
  );

  // Monthly revenue & continuous 7-day daily orders aggregation
  const monthBuckets = new Map<string, { revenue: number; orders: number }>();
  const dayBuckets = new Map<string, { revenue: number; orders: number }>();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(Date.now() - offset * 86400000);
    const key = dt.toISOString().slice(5, 10);
    dayBuckets.set(key, { revenue: 0, orders: 0 });
  }

  for (const ord of activeRevenueOrders) {
    const d = new Date(String(ord.created_at));
    const mKey = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
    const dKey = d.toISOString().slice(5, 10);
    const mPrev = monthBuckets.get(mKey) || { revenue: 0, orders: 0 };
    monthBuckets.set(mKey, {
      revenue: Number((mPrev.revenue + Number(ord.total)).toFixed(2)),
      orders: mPrev.orders + 1,
    });
    const dPrev = dayBuckets.get(dKey) || { revenue: 0, orders: 0 };
    dayBuckets.set(dKey, {
      revenue: Number((dPrev.revenue + Number(ord.total)).toFixed(2)),
      orders: dPrev.orders + 1,
    });
  }

  const topProdRows = db
    .prepare(`
      SELECT oi.product_id, oi.product_name, SUM(oi.quantity) as units, SUM(oi.quantity * oi.unit_price) as revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE o.status != 'cancelled'
      GROUP BY oi.product_id, oi.product_name
      ORDER BY units DESC, revenue DESC
      LIMIT 6
    `)
    .all();

  const summary: AdminSalesSummary = {
    totalRevenue,
    totalOrders,
    pendingOrders,
    deliveredOrders,
    cancelledOrders,
    activeDeliveryPartners,
    averageOrderValue,
    lowStockCount,
    outOfStockCount,
    totalProducts,
    totalCustomers,
    ordersByStatus,
    revenueByCategory: catRows.map((c) => ({
      category: String(c.category),
      revenue: Number(Number(c.revenue).toFixed(2)),
      units: Number(c.units),
    })),
    monthlyRevenue: Array.from(monthBuckets.entries()).map(([month, v]) => ({ month, ...v })),
    dailyOrders: Array.from(dayBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, v]) => ({ day, ...v }))
      .slice(-10),
    topSellingProducts: topProdRows.map((t) => ({
      productId: String(t.product_id),
      productName: String(t.product_name),
      units: Number(t.units),
      revenue: Number(Number(t.revenue).toFixed(2)),
    })),
    lowStockProducts: lowStockRows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      category: String(r.category),
      size: String(r.size),
      stock: Number(r.stock),
    })),
    recentOrders: recentOrderRows.map((r) => hydrateOrder(r, true)),
  };

  res.json({ summary, codEnabled: getSetting('cod_enabled', 'true') === 'true' });
}

app.get('/api/admin/summary', requireAdmin, handleAdminSummary);
app.get('/api/admin/dashboard', requireAdmin, handleAdminSummary);
app.get('/api/admin/reports', requireAdmin, handleAdminSummary);

app.patch('/api/admin/settings', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  if (typeof req.body?.codEnabled === 'boolean') {
    setSetting('cod_enabled', req.body.codEnabled ? 'true' : 'false');
  }
  res.json({ codEnabled: getSetting('cod_enabled', 'true') === 'true' });
});

app.post('/api/admin/upload', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { dataUrl } = req.body || {};
  if (typeof dataUrl !== 'string') {
    res.status(400).json({ error: 'Image data is required.' });
    return;
  }
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Unsupported image format. Use PNG, JPEG, or WebP.' });
    return;
  }
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 4 * 1024 * 1024) {
    res.status(400).json({ error: 'Uploaded image must be smaller than 4 MB.' });
    return;
  }

  const filename = `prod-${crypto.randomUUID()}.${ext}`;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid file path.' });
    return;
  }

  fs.writeFileSync(resolved, buffer);
  res.status(201).json({ url: `/uploads/${filename}` });
});

app.post('/api/admin/products', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const {
    name,
    category,
    department,
    brand,
    description,
    price,
    discountPercent,
    fitType,
    color,
    colorHex,
    tags,
    images,
    silhouette,
    isFeatured,
    isActive,
    variants,
  } = req.body || {};

  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Product name is required.' });
    return;
  }
  const numPrice = Number(price);
  const numDisc = Number(discountPercent || 0);
  if (!Number.isFinite(numPrice) || numPrice <= 0) {
    res.status(400).json({ error: 'Valid positive price is required.' });
    return;
  }
  if (!Number.isFinite(numDisc) || numDisc < 0 || numDisc > 90) {
    res.status(400).json({ error: 'Discount must be between 0% and 90%.' });
    return;
  }

  const id = `prod-${crypto.randomUUID().slice(0, 8)}`;
  const slug = `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${id.slice(-4)}`;
  const now = new Date().toISOString();
  const safeImages =
    Array.isArray(images) && images.length > 0
      ? images.filter((u) => typeof u === 'string' && (u.startsWith('/uploads/') || u.startsWith('/src/assets/')))
      : [];

  const safeTags = Array.isArray(tags)
    ? tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
    : ['minimalist'];

  const validDept: DepartmentType = ['Women', 'Girls', 'Men', 'Kids', 'Footwear', 'Accessories'].includes(String(department))
    ? (String(department) as DepartmentType)
    : 'Women';

  const validFit: FitType = ['slim', 'regular', 'relaxed', 'oversized'].includes(String(fitType))
    ? (String(fitType) as FitType)
    : 'regular';

  const validSilhouette: SilhouetteType = [
    'coat',
    'blazer',
    'sweater',
    'shirt',
    'trousers',
    'jeans',
    'dress',
    'suit',
    'boots',
    'bag',
  ].includes(String(silhouette))
    ? (String(silhouette) as SilhouetteType)
    : 'coat';

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO products (
        id, slug, name, category, department, brand, description, price, discount_percent,
        fit_type, color, color_hex, tags, images, silhouette, rating_avg, review_count, is_featured, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
    `).run(
      id,
      slug,
      name.trim(),
      String(category || 'Outerwear'),
      validDept,
      String(brand || 'StyleSense Atelier'),
      String(description || 'Tailored atelier garment.'),
      numPrice,
      numDisc,
      validFit,
      String(color || 'Obsidian'),
      String(colorHex || '#171717'),
      JSON.stringify(safeTags),
      JSON.stringify(safeImages),
      validSilhouette,
      isFeatured ? 1 : 0,
      isActive !== undefined ? (isActive ? 1 : 0) : 1,
      now,
    );

    const variantList =
      Array.isArray(variants) && variants.length > 0
        ? variants
        : [
            { size: 'XS', stock: 3 },
            { size: 'S', stock: 5 },
            { size: 'M', stock: 5 },
            { size: 'L', stock: 4 },
            { size: 'XL', stock: 2 },
            { size: 'XXL', stock: 2 },
          ];

    const insertVar = db.prepare(`
      INSERT INTO product_variants (id, product_id, size, stock, sku)
      VALUES (?, ?, ?, ?, ?)
    `);
    const seenSizes = new Set<string>();
    for (const v of variantList) {
      const sz = String(v.size || 'M').trim().toUpperCase();
      if (!sz || seenSizes.has(sz)) continue;
      seenSizes.add(sz);
      const st = Math.max(0, Math.floor(Number(v.stock ?? 0)));
      insertVar.run(`var-${id}-${sz}`, id, sz, st, `${id.toUpperCase()}-${sz}`);
    }

    db.exec('COMMIT');
    const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id)!;
    res.status(201).json({ product: hydrateProduct(created) });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create product.' });
  }
});

app.put('/api/admin/products/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const {
    name,
    category,
    department,
    brand,
    description,
    price,
    discountPercent,
    fitType,
    color,
    colorHex,
    tags,
    images,
    silhouette,
    isFeatured,
    isActive,
    variants,
  } = req.body || {};

  const numPrice = price !== undefined ? Number(price) : Number(existing.price);
  const numDisc = discountPercent !== undefined ? Number(discountPercent) : Number(existing.discount_percent);
  if (!Number.isFinite(numPrice) || numPrice <= 0 || !Number.isFinite(numDisc) || numDisc < 0 || numDisc > 90) {
    res.status(400).json({ error: 'Invalid price or discount value.' });
    return;
  }

  const safeImages =
    Array.isArray(images) && images.length > 0
      ? JSON.stringify(images.filter((u) => typeof u === 'string' && (u.startsWith('/uploads/') || u.startsWith('/src/assets/'))))
      : String(existing.images);

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      UPDATE products
      SET name = ?, category = ?, department = ?, brand = ?, description = ?, price = ?, discount_percent = ?,
          fit_type = ?, color = ?, color_hex = ?, tags = ?, images = ?, silhouette = ?, is_featured = ?, is_active = ?
      WHERE id = ?
    `).run(
      typeof name === 'string' && name.trim() ? name.trim() : String(existing.name),
      typeof category === 'string' && category ? category : String(existing.category),
      ['Women', 'Girls', 'Men', 'Kids', 'Footwear', 'Accessories'].includes(String(department))
        ? String(department)
        : String(existing.department || 'Women'),
      typeof brand === 'string' && brand ? brand : String(existing.brand),
      typeof description === 'string' && description ? description : String(existing.description),
      numPrice,
      numDisc,
      ['slim', 'regular', 'relaxed', 'oversized'].includes(String(fitType)) ? String(fitType) : String(existing.fit_type),
      typeof color === 'string' && color ? color : String(existing.color),
      typeof colorHex === 'string' && colorHex ? colorHex : String(existing.color_hex),
      Array.isArray(tags) ? JSON.stringify(tags.map((t) => String(t).trim()).filter(Boolean)) : String(existing.tags),
      safeImages,
      typeof silhouette === 'string' && silhouette ? silhouette : String(existing.silhouette),
      isFeatured !== undefined ? (isFeatured ? 1 : 0) : Number(existing.is_featured),
      isActive !== undefined ? (isActive ? 1 : 0) : Number(existing.is_active ?? 1),
      req.params.id,
    );

    if (Array.isArray(variants) && variants.length > 0) {
      const normalized = new Map<string, number>();
      for (const v of variants) {
        const sz = String(v?.size || '').trim().toUpperCase();
        if (!sz) continue;
        normalized.set(sz, Math.max(0, Math.floor(Number(v?.stock ?? 0))));
      }
      if (normalized.size > 0) {
        const existingVars = db
          .prepare('SELECT id, size FROM product_variants WHERE product_id = ?')
          .all(req.params.id);
        for (const ev of existingVars) {
          if (!normalized.has(String(ev.size).toUpperCase())) {
            db.prepare('DELETE FROM product_variants WHERE id = ?').run(String(ev.id));
          }
        }
        const upsertVar = db.prepare(`
          INSERT INTO product_variants (id, product_id, size, stock, sku)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(product_id, size) DO UPDATE SET stock = excluded.stock
        `);
        for (const [sz, st] of normalized.entries()) {
          upsertVar.run(
            `var-${req.params.id}-${sz}`,
            req.params.id,
            sz,
            st,
            `${String(req.params.id).toUpperCase()}-${sz}`,
          );
        }
      }
    }

    db.exec('COMMIT');
    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id)!;
    res.json({ product: hydrateProduct(updated) });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update product.' });
  }
});

app.patch('/api/admin/products/:id/active', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const active = Boolean(req.body?.isActive);
  db.prepare('UPDATE products SET is_active = ? WHERE id = ?').run(active ? 1 : 0, req.params.id);
  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id)!;
  res.json({ product: hydrateProduct(updated) });
});

app.delete('/api/admin/products/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const referencedInOrders = db
    .prepare('SELECT COUNT(*) as cnt FROM order_items WHERE product_id = ?')
    .get(req.params.id);
  if (referencedInOrders && Number(referencedInOrders.cnt) > 0) {
    db.prepare('UPDATE product_variants SET stock = 0 WHERE product_id = ?').run(req.params.id);
    db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(req.params.id);
    res.json({ ok: true, archivedStockZeroed: true });
    return;
  }
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.put('/api/admin/variants/:id/stock', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const stock = Number(req.body?.stock);
  if (!Number.isInteger(stock) || stock < 0 || stock > 10000) {
    res.status(400).json({ error: 'Stock must be a non-negative integer.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM product_variants WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Variant not found.' });
    return;
  }
  db.prepare('UPDATE product_variants SET stock = ? WHERE id = ?').run(stock, req.params.id);
  res.json({ ok: true, stock });
});

app.post('/api/admin/size-charts', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { category, size, minHeightCm, maxHeightCm, minWeightKg, maxWeightKg, chestCm, waistCm, hipCm, lengthCm, fitNotes } =
    req.body || {};
  if (!category || !size) {
    res.status(400).json({ error: 'Category and size label are required.' });
    return;
  }
  const id = `sc-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO size_charts (id, category, size, min_height_cm, max_height_cm, min_weight_kg, max_weight_kg, chest_cm, waist_cm, hip_cm, length_cm, fit_notes, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(category, size) DO UPDATE SET
      min_height_cm = excluded.min_height_cm,
      max_height_cm = excluded.max_height_cm,
      min_weight_kg = excluded.min_weight_kg,
      max_weight_kg = excluded.max_weight_kg,
      chest_cm = excluded.chest_cm,
      waist_cm = excluded.waist_cm,
      hip_cm = excluded.hip_cm,
      length_cm = excluded.length_cm,
      fit_notes = excluded.fit_notes,
      is_active = 1
  `).run(
    id,
    String(category),
    String(size).toUpperCase(),
    Number(minHeightCm || 160),
    Number(maxHeightCm || 175),
    Number(minWeightKg || 55),
    Number(maxWeightKg || 70),
    Number(chestCm || 96),
    Number(waistCm || 80),
    Number(hipCm || 98),
    Number(lengthCm || 72),
    typeof fitNotes === 'string' ? fitNotes : 'Standard atelier fit.',
  );
  const row = db
    .prepare('SELECT * FROM size_charts WHERE category = ? AND size = ?')
    .get(String(category), String(size).toUpperCase())!;
  res.status(201).json({
    sizeChart: {
      id: String(row.id),
      category: String(row.category),
      size: String(row.size),
      minHeightCm: Number(row.min_height_cm),
      maxHeightCm: Number(row.max_height_cm),
      minWeightKg: Number(row.min_weight_kg),
      maxWeightKg: Number(row.max_weight_kg),
      chestCm: Number(row.chest_cm),
      waistCm: Number(row.waist_cm),
      hipCm: Number(row.hip_cm),
      lengthCm: Number(row.length_cm),
      fitNotes: String(row.fit_notes),
      isActive: Number(row.is_active ?? 1) === 1,
    },
  });
});

app.put('/api/admin/size-charts/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const existing = db.prepare('SELECT * FROM size_charts WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Size chart row not found.' });
    return;
  }
  const { minHeightCm, maxHeightCm, minWeightKg, maxWeightKg, chestCm, waistCm, hipCm, lengthCm, fitNotes, isActive } =
    req.body || {};
  db.prepare(`
    UPDATE size_charts
    SET min_height_cm = ?, max_height_cm = ?, min_weight_kg = ?, max_weight_kg = ?,
        chest_cm = ?, waist_cm = ?, hip_cm = ?, length_cm = ?, fit_notes = ?, is_active = ?
    WHERE id = ?
  `).run(
    Number(minHeightCm ?? existing.min_height_cm),
    Number(maxHeightCm ?? existing.max_height_cm),
    Number(minWeightKg ?? existing.min_weight_kg),
    Number(maxWeightKg ?? existing.max_weight_kg),
    Number(chestCm ?? existing.chest_cm),
    Number(waistCm ?? existing.waist_cm),
    Number(hipCm ?? existing.hip_cm ?? 94),
    Number(lengthCm ?? existing.length_cm ?? 72),
    typeof fitNotes === 'string' ? fitNotes : String(existing.fit_notes),
    isActive !== undefined ? (isActive ? 1 : 0) : Number(existing.is_active ?? 1),
    req.params.id,
  );
  const updated = db.prepare('SELECT * FROM size_charts WHERE id = ?').get(req.params.id)!;
  res.json({
    sizeChart: {
      id: String(updated.id),
      category: String(updated.category),
      size: String(updated.size),
      minHeightCm: Number(updated.min_height_cm),
      maxHeightCm: Number(updated.max_height_cm),
      minWeightKg: Number(updated.min_weight_kg),
      maxWeightKg: Number(updated.max_weight_kg),
      chestCm: Number(updated.chest_cm),
      waistCm: Number(updated.waist_cm),
      hipCm: Number(updated.hip_cm ?? 94),
      lengthCm: Number(updated.length_cm ?? 72),
      fitNotes: String(updated.fit_notes),
      isActive: Number(updated.is_active ?? 1) === 1,
    },
  });
});

app.get('/api/admin/orders', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  let orders = rows.map((r) => hydrateOrder(r, true));
  if (statusFilter && statusFilter !== 'all') {
    orders = orders.filter((o) => o.status === statusFilter);
  }
  if (q) {
    orders = orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        (o.customerName || o.shippingName).toLowerCase().includes(q) ||
        (o.customerEmail || '').toLowerCase().includes(q),
    );
  }
  res.json({ orders });
});

function handleUpdateOrderStatus(req: AuthenticatedRequest, res: Response): void {
  const status = String(req.body?.status || '');
  if (!['placed', 'packed', 'shipped', 'delivered', 'cancelled'].includes(status)) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const prevStatus = String(existing.status);
    if (status === 'cancelled' && prevStatus !== 'cancelled') {
      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(String(existing.id));
      const restoreStock = db.prepare('UPDATE product_variants SET stock = stock + ? WHERE product_id = ? AND size = ?');
      for (const item of items) {
        restoreStock.run(Number(item.quantity), String(item.product_id), String(item.size));
      }
    }
    // If COD order is delivered, payment is collected upon delivery
    let nextPayStatus = String(existing.payment_status);
    if (status === 'delivered' && String(existing.payment_method) === 'cod' && nextPayStatus === 'pending') {
      nextPayStatus = 'paid';
    } else if (status === 'cancelled' && nextPayStatus === 'paid') {
      nextPayStatus = 'refunded';
    }

    db.prepare('UPDATE orders SET status = ?, payment_status = ?, updated_at = ? WHERE id = ?').run(
      status,
      nextPayStatus,
      new Date().toISOString(),
      req.params.id,
    );
    db.exec('COMMIT');
    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)!;
    res.json({ order: hydrateOrder(updated, true) });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update order.' });
  }
}

app.patch('/api/admin/orders/:id/status', requireAdmin, handleUpdateOrderStatus);
app.put('/api/admin/orders/:id/status', requireAdmin, handleUpdateOrderStatus);
app.put('/api/admin/orders/:id', requireAdmin, handleUpdateOrderStatus);

// ================= ADMIN CUSTOMERS & COUPONS =================
app.get('/api/admin/customers', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const rows = db
    .prepare(`
      SELECT
        u.id, u.name, u.email, u.phone, u.city, COALESCE(u.is_active, 1) as is_active, u.created_at,
        COUNT(o.id) as order_count,
        COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total ELSE 0 END), 0) as total_spent
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE u.role = 'customer'
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `)
    .all();

  let customers: AdminCustomerRecord[] = rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    email: String(r.email),
    phone: r.phone ? String(r.phone) : null,
    city: r.city ? String(r.city) : null,
    isActive: Number(r.is_active) === 1,
    orderCount: Number(r.order_count || 0),
    totalSpent: Number(Number(r.total_spent || 0).toFixed(2)),
    createdAt: String(r.created_at),
  }));

  if (q) {
    customers = customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q),
    );
  }
  res.json({ customers });
});

app.patch('/api/admin/customers/:id/status', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }
  if (String(target.role) === 'admin') {
    res.status(400).json({ error: 'Cannot deactivate an administrator account.' });
    return;
  }
  const isActive = Boolean(req.body?.isActive);
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, req.params.id);
  res.json({ ok: true, isActive });
});

app.get('/api/admin/coupons', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM coupons ORDER BY code ASC').all();
  res.json({
    coupons: rows.map((c) => ({
      code: String(c.code),
      discountType: (String(c.discount_type || 'percent') === 'fixed' ? 'fixed' : 'percent') as 'percent' | 'fixed',
      discountValue: Number(c.discount_value ?? c.discount_percent ?? 0),
      discountPercent: Number(c.discount_percent || 0),
      minSubtotal: Number(c.min_subtotal || 0),
      expiryDate: c.expiry_date ? String(c.expiry_date) : null,
      usageLimit: c.usage_limit !== null && c.usage_limit !== undefined ? Number(c.usage_limit) : null,
      usedCount: Number(c.used_count || 0),
      active: Number(c.active) === 1,
    })),
  });
});

app.post('/api/admin/coupons', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { code, discountType, discountValue, minSubtotal, expiryDate, usageLimit } = req.body || {};
  const cleanCode = typeof code === 'string' ? code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') : '';
  const type = discountType === 'fixed' ? 'fixed' : 'percent';
  const val = Number(discountValue);

  if (cleanCode.length < 3) {
    res.status(400).json({ error: 'Coupon code must be at least 3 alphanumeric characters.' });
    return;
  }
  if (!Number.isFinite(val) || val <= 0 || (type === 'percent' && val > 90)) {
    res.status(400).json({ error: 'Invalid discount value.' });
    return;
  }

  db.prepare(`
    INSERT INTO coupons (code, discount_percent, discount_type, discount_value, min_subtotal, expiry_date, usage_limit, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(code) DO UPDATE SET
      discount_percent = excluded.discount_percent,
      discount_type = excluded.discount_type,
      discount_value = excluded.discount_value,
      min_subtotal = excluded.min_subtotal,
      expiry_date = excluded.expiry_date,
      usage_limit = excluded.usage_limit,
      active = 1
  `).run(
    cleanCode,
    type === 'percent' ? val : 0,
    type,
    val,
    Math.max(0, Number(minSubtotal || 0)),
    typeof expiryDate === 'string' && expiryDate.trim() ? expiryDate.trim() : null,
    usageLimit ? Math.max(1, Math.floor(Number(usageLimit))) : null,
  );

  const saved = db.prepare('SELECT * FROM coupons WHERE code = ?').get(cleanCode)!;
  res.status(201).json({
    coupon: {
      code: String(saved.code),
      discountType: String(saved.discount_type) as 'percent' | 'fixed',
      discountValue: Number(saved.discount_value),
      discountPercent: Number(saved.discount_percent),
      minSubtotal: Number(saved.min_subtotal),
      expiryDate: saved.expiry_date ? String(saved.expiry_date) : null,
      usageLimit: saved.usage_limit ? Number(saved.usage_limit) : null,
      usedCount: Number(saved.used_count || 0),
      active: Number(saved.active) === 1,
    },
  });
});

app.patch('/api/admin/coupons/:code', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const cleanCode = req.params.code.toUpperCase();
  const existing = db.prepare('SELECT * FROM coupons WHERE code = ?').get(cleanCode);
  if (!existing) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  const active = Boolean(req.body?.active);
  db.prepare('UPDATE coupons SET active = ? WHERE code = ?').run(active ? 1 : 0, cleanCode);
  res.json({ ok: true, active });
});

function sanitizePartnerImage(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const val = raw.trim();
  if (!val) return '';
  if (val.startsWith('/uploads/') || val.startsWith('/src/assets/')) return val;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:') return val;
  } catch {
    return '';
  }
  return '';
}

function mapDeliveryPartner(row: Record<string, unknown>): DeliveryPartner {
  const dpId = String(row.id);
  const counts = db
    .prepare(`
      SELECT
        SUM(CASE WHEN status != 'cancelled' AND COALESCE(delivery_status, 'unassigned') NOT IN ('delivered', 'failed') THEN 1 ELSE 0 END) as live_active,
        SUM(CASE WHEN status = 'delivered' OR delivery_status = 'delivered' THEN 1 ELSE 0 END) as live_delivered
      FROM orders
      WHERE delivery_partner_id = ?
    `)
    .get(dpId);

  const liveActive = Number(counts?.live_active || 0);
  const liveDelivered = Number(counts?.live_delivered || 0);

  return {
    id: dpId,
    name: String(row.name),
    phone: String(row.phone),
    email: row.email ? String(row.email) : '',
    loginId: row.login_id ? String(row.login_id) : dpId.toUpperCase(),
    profileImage: row.profile_image ? String(row.profile_image) : '',
    address: row.address ? String(row.address) : '',
    vehicleType: String(row.vehicle_type),
    serviceZone: String(row.service_zone),
    activeOrders: liveActive > 0 ? liveActive : Number(row.active_orders || 0),
    deliveredOrders: liveDelivered,
    onTimeRate: Number(row.on_time_rate || 98),
    isActive: Number(row.is_active) === 1,
    hasPassword: Boolean(row.password_hash),
    createdAt: String(row.created_at),
  };
}

app.get('/api/admin/delivery-partners', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM delivery_partners ORDER BY is_active DESC, created_at DESC, name ASC')
    .all();
  res.json({ partners: rows.map((r) => mapDeliveryPartner(r)) });
});

app.get('/api/admin/delivery-partners/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const row = db.prepare('SELECT * FROM delivery_partners WHERE id = ?').get(req.params.id);
  if (!row) {
    res.status(404).json({ error: 'Delivery partner not found.' });
    return;
  }
  const orderRows = db
    .prepare('SELECT * FROM orders WHERE delivery_partner_id = ? ORDER BY created_at DESC')
    .all(req.params.id);
  res.json({
    partner: mapDeliveryPartner(row),
    orders: orderRows.map((o) => hydrateOrder(o, true)),
  });
});

app.post('/api/admin/delivery-partners', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const {
    name,
    phone,
    email,
    password,
    loginId,
    profileImage,
    address,
    vehicleType,
    serviceZone,
    isActive,
  } = req.body || {};

  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Delivery partner name must be at least 2 characters.' });
    return;
  }
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
  if (cleanPhone.replace(/\D/g, '').length < 7) {
    res.status(400).json({ error: 'Please provide a valid phone number.' });
    return;
  }
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid partner email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Partner login password must be at least 8 characters.' });
    return;
  }
  const cleanAddress = typeof address === 'string' ? address.trim() : '';
  if (cleanAddress.length < 4) {
    res.status(400).json({ error: 'Please provide the partner dispatch or home address.' });
    return;
  }
  const cleanZone = typeof serviceZone === 'string' ? serviceZone.trim() : '';
  if (cleanZone.length < 2) {
    res.status(400).json({ error: 'Please specify a service area / delivery zone.' });
    return;
  }

  const emailTaken = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ? UNION SELECT id FROM delivery_partners WHERE LOWER(email) = ?')
    .get(cleanEmail, cleanEmail);
  if (emailTaken) {
    res.status(409).json({ error: 'A user or delivery partner account with this email already exists.' });
    return;
  }

  const cleanLoginId =
    typeof loginId === 'string' && loginId.trim()
      ? loginId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
      : `DP-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const loginTaken = db.prepare('SELECT id FROM delivery_partners WHERE UPPER(login_id) = ?').get(cleanLoginId);
  if (loginTaken) {
    res.status(409).json({ error: `Login ID "${cleanLoginId}" is already assigned to another partner.` });
    return;
  }

  const id = `dp-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const safePhoto = sanitizePartnerImage(profileImage);
  const activeFlag = isActive !== undefined ? (Boolean(isActive) ? 1 : 0) : 1;

  db.prepare(`
    INSERT INTO delivery_partners (
      id, name, phone, email, password_hash, login_id, profile_image, address,
      vehicle_type, service_zone, active_orders, on_time_rate, is_active, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 99.0, ?, ?)
  `).run(
    id,
    name.trim(),
    cleanPhone,
    cleanEmail,
    hashPassword(password),
    cleanLoginId,
    safePhoto,
    cleanAddress,
    typeof vehicleType === 'string' && vehicleType.trim() ? vehicleType.trim() : 'Priority Courier Van',
    cleanZone,
    activeFlag,
    now,
  );

  const created = db.prepare('SELECT * FROM delivery_partners WHERE id = ?').get(id)!;
  res.status(201).json({ partner: mapDeliveryPartner(created) });
});

function handleUpdateDeliveryPartner(req: AuthenticatedRequest, res: Response): void {
  const existing = db.prepare('SELECT * FROM delivery_partners WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Delivery partner not found.' });
    return;
  }

  const {
    name,
    phone,
    email,
    password,
    newPassword,
    loginId,
    profileImage,
    address,
    vehicleType,
    serviceZone,
    isActive,
  } = req.body || {};

  const nextName = typeof name === 'string' && name.trim().length >= 2 ? name.trim() : String(existing.name);
  const nextPhone =
    typeof phone === 'string' && phone.trim().replace(/\D/g, '').length >= 7
      ? phone.trim()
      : String(existing.phone);

  let nextEmail = existing.email ? String(existing.email) : '';
  if (email !== undefined) {
    const cleanEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please provide a valid partner email address.' });
      return;
    }
    const taken = db
      .prepare('SELECT id FROM delivery_partners WHERE LOWER(email) = ? AND id != ?')
      .get(cleanEmail, req.params.id);
    if (taken) {
      res.status(409).json({ error: 'Another delivery partner already uses this email.' });
      return;
    }
    nextEmail = cleanEmail;
  }

  let nextLoginId = existing.login_id ? String(existing.login_id) : String(existing.id).toUpperCase();
  if (typeof loginId === 'string' && loginId.trim()) {
    const cleanLogin = loginId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const taken = db
      .prepare('SELECT id FROM delivery_partners WHERE UPPER(login_id) = ? AND id != ?')
      .get(cleanLogin, req.params.id);
    if (taken) {
      res.status(409).json({ error: `Login ID "${cleanLogin}" is already in use.` });
      return;
    }
    nextLoginId = cleanLogin;
  }

  const pwdCandidate = typeof newPassword === 'string' && newPassword ? newPassword : typeof password === 'string' ? password : '';
  let nextPasswordHash = existing.password_hash ? String(existing.password_hash) : null;
  if (pwdCandidate) {
    if (pwdCandidate.length < 8) {
      res.status(400).json({ error: 'Updated partner password must be at least 8 characters.' });
      return;
    }
    nextPasswordHash = hashPassword(pwdCandidate);
  }

  const nextPhoto =
    profileImage !== undefined ? sanitizePartnerImage(profileImage) : String(existing.profile_image || '');
  const nextAddress =
    typeof address === 'string' && address.trim() ? address.trim() : String(existing.address || '');
  const nextVehicle =
    typeof vehicleType === 'string' && vehicleType.trim() ? vehicleType.trim() : String(existing.vehicle_type);
  const nextZone =
    typeof serviceZone === 'string' && serviceZone.trim() ? serviceZone.trim() : String(existing.service_zone);
  const nextActive =
    isActive !== undefined ? (Boolean(isActive) ? 1 : 0) : Number(existing.is_active ?? 1);

  db.prepare(`
    UPDATE delivery_partners
    SET name = ?, phone = ?, email = ?, password_hash = ?, login_id = ?, profile_image = ?,
        address = ?, vehicle_type = ?, service_zone = ?, is_active = ?
    WHERE id = ?
  `).run(
    nextName,
    nextPhone,
    nextEmail || null,
    nextPasswordHash,
    nextLoginId,
    nextPhoto,
    nextAddress,
    nextVehicle,
    nextZone,
    nextActive,
    req.params.id,
  );

  const updated = db.prepare('SELECT * FROM delivery_partners WHERE id = ?').get(req.params.id)!;
  res.json({ partner: mapDeliveryPartner(updated) });
}

app.put('/api/admin/delivery-partners/:id', requireAdmin, handleUpdateDeliveryPartner);
app.patch('/api/admin/delivery-partners/:id', requireAdmin, handleUpdateDeliveryPartner);

app.delete('/api/admin/delivery-partners/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const existing = db.prepare('SELECT id FROM delivery_partners WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Delivery partner not found.' });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      UPDATE orders
      SET delivery_partner_id = NULL,
          delivery_status = CASE WHEN delivery_status = 'delivered' THEN 'delivered' ELSE 'unassigned' END,
          delivery_tracking_note = CASE WHEN delivery_status = 'delivered' THEN delivery_tracking_note ELSE 'Pending courier reassignment' END
      WHERE delivery_partner_id = ?
    `).run(req.params.id);

    db.prepare('DELETE FROM delivery_partners WHERE id = ?').run(req.params.id);
    db.exec('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete partner.' });
  }
});

function handleAdminOrderDelivery(req: AuthenticatedRequest, res: Response): void {
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const { deliveryPartnerId, deliveryStatus, deliveryTrackingNote } = req.body || {};
  const validDeliveryStatuses: DeliveryTrackingStatus[] = [
    'unassigned',
    'assigned',
    'picked_up',
    'in_transit',
    'out_for_delivery',
    'delivered',
    'failed',
  ];

  let nextPartnerId = existing.delivery_partner_id ? String(existing.delivery_partner_id) : null;
  if (deliveryPartnerId !== undefined) {
    if (deliveryPartnerId === null || deliveryPartnerId === '') {
      nextPartnerId = null;
    } else {
      const partner = db.prepare('SELECT id, is_active FROM delivery_partners WHERE id = ?').get(String(deliveryPartnerId));
      if (!partner) {
        res.status(404).json({ error: 'Selected delivery partner does not exist.' });
        return;
      }
      if (Number(partner.is_active) === 0) {
        res.status(400).json({ error: 'Cannot assign an inactive delivery partner. Activate the partner first.' });
        return;
      }
      nextPartnerId = String(partner.id);
    }
  }

  let nextDeliveryStatus: DeliveryTrackingStatus = existing.delivery_status
    ? (String(existing.delivery_status) as DeliveryTrackingStatus)
    : 'unassigned';

  if (deliveryStatus !== undefined) {
    if (!validDeliveryStatuses.includes(String(deliveryStatus) as DeliveryTrackingStatus)) {
      res.status(400).json({ error: 'Invalid delivery tracking status.' });
      return;
    }
    nextDeliveryStatus = String(deliveryStatus) as DeliveryTrackingStatus;
  } else if (nextPartnerId && nextDeliveryStatus === 'unassigned') {
    nextDeliveryStatus = 'assigned';
  } else if (!nextPartnerId) {
    nextDeliveryStatus = 'unassigned';
  }

  const nextNote =
    deliveryTrackingNote !== undefined
      ? typeof deliveryTrackingNote === 'string'
        ? deliveryTrackingNote.trim().slice(0, 200)
        : null
      : existing.delivery_tracking_note
        ? String(existing.delivery_tracking_note)
        : null;

  const now = new Date().toISOString();
  let nextOrderStatus = String(existing.status);
  let nextPayStatus = String(existing.payment_status);

  if (['picked_up', 'in_transit', 'out_for_delivery'].includes(nextDeliveryStatus) && ['placed', 'packed'].includes(nextOrderStatus)) {
    nextOrderStatus = 'shipped';
  } else if (nextDeliveryStatus === 'delivered' && nextOrderStatus !== 'cancelled') {
    nextOrderStatus = 'delivered';
    if (String(existing.payment_method) === 'cod' && nextPayStatus === 'pending') {
      nextPayStatus = 'paid';
    }
  }

  db.prepare(`
    UPDATE orders
    SET delivery_partner_id = ?, delivery_status = ?, delivery_tracking_note = ?, delivery_updated_at = ?,
        status = ?, payment_status = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nextPartnerId,
    nextDeliveryStatus,
    nextNote,
    now,
    nextOrderStatus,
    nextPayStatus,
    now,
    req.params.id,
  );

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)!;
  res.json({ order: hydrateOrder(updated, true) });
}

app.patch('/api/admin/orders/:id/delivery', requireAdmin, handleAdminOrderDelivery);
app.put('/api/admin/orders/:id/delivery', requireAdmin, handleAdminOrderDelivery);

// ================= DELIVERY PARTNER PORTAL =================
function requirePartner(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.auth || req.auth.role !== 'partner') {
      res.status(403).json({ error: 'Delivery partner access is required.' });
      return;
    }
    next();
  });
}

app.get('/api/partner/orders', requirePartner, (req: AuthenticatedRequest, res: Response) => {
  const partnerRow = db.prepare('SELECT * FROM delivery_partners WHERE id = ?').get(req.auth!.userId);
  if (!partnerRow || Number(partnerRow.is_active ?? 1) === 0) {
    res.status(403).json({ error: 'Partner account is inactive or unavailable.' });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM orders WHERE delivery_partner_id = ? ORDER BY updated_at DESC')
    .all(req.auth!.userId);
  res.json({
    partner: mapDeliveryPartner(partnerRow),
    orders: rows.map((r) => hydrateOrder(r, true)),
  });
});

app.patch('/api/partner/orders/:id/status', requirePartner, (req: AuthenticatedRequest, res: Response) => {
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (String(existing.delivery_partner_id || '') !== req.auth!.userId) {
    res.status(403).json({ error: 'Not authorized to update deliveries outside your assigned queue.' });
    return;
  }

  const nextDeliveryStatus = String(req.body?.deliveryStatus || '') as DeliveryTrackingStatus;
  if (!['picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'failed'].includes(nextDeliveryStatus)) {
    res.status(400).json({ error: 'Please select a valid delivery tracking milestone.' });
    return;
  }

  const note =
    typeof req.body?.trackingNote === 'string' && req.body.trackingNote.trim()
      ? req.body.trackingNote.trim().slice(0, 200)
      : existing.delivery_tracking_note
        ? String(existing.delivery_tracking_note)
        : null;

  const now = new Date().toISOString();
  let nextOrderStatus = String(existing.status);
  let nextPayStatus = String(existing.payment_status);
  if (['picked_up', 'in_transit', 'out_for_delivery'].includes(nextDeliveryStatus) && ['placed', 'packed'].includes(nextOrderStatus)) {
    nextOrderStatus = 'shipped';
  } else if (nextDeliveryStatus === 'delivered' && nextOrderStatus !== 'cancelled') {
    nextOrderStatus = 'delivered';
    if (String(existing.payment_method) === 'cod' && nextPayStatus === 'pending') {
      nextPayStatus = 'paid';
    }
  }

  db.prepare(`
    UPDATE orders
    SET delivery_status = ?, delivery_tracking_note = ?, delivery_updated_at = ?,
        status = ?, payment_status = ?, updated_at = ?
    WHERE id = ?
  `).run(nextDeliveryStatus, note, now, nextOrderStatus, nextPayStatus, now, req.params.id);

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id)!;
  res.json({ order: hydrateOrder(updated, true) });
});

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith('/api')) {
    next(err);
    return;
  }
  const message = err instanceof Error ? err.message : 'Internal server error.';
  res.status(500).json({ error: message });
});

// ================= VITE / STATIC FRONTEND =================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = await import(vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StyleSense server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
