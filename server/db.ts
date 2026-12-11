import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.ts';
import type {
  DepartmentType,
  FitType,
  Product,
  ProductVariant,
  SilhouetteType,
  SizeChartRow,
} from '../src/types/store.ts';

const DB_PATH = path.resolve(
  process.env.DATABASE_PATH || (process.env.VERCEL ? '/tmp/stylesense.db' : './stylesense.db'),
);

function unlinkSidecars(dbPath: string): void {
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${dbPath}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.unlinkSync(sidecar);
    }
  }
}

function unlinkAllDbFiles(dbPath: string): void {
  for (const file of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`, `${dbPath}-journal`]) {
    if (fs.existsSync(file)) {
      try {
        fs.unlinkSync(file);
      } catch {
        // ignore unlink errors if locked
      }
    }
  }
}

function openDatabase(dbPath: string): DatabaseSync {
  if (!fs.existsSync(dbPath) || fs.statSync(dbPath).size === 0) {
    unlinkSidecars(dbPath);
  }

  let conn: DatabaseSync | null = null;
  try {
    conn = new DatabaseSync(dbPath);
    conn.exec('PRAGMA journal_mode = DELETE;');
    conn.exec('PRAGMA synchronous = NORMAL;');
    const checks = conn.prepare('PRAGMA integrity_check;').all() as Array<{ integrity_check?: string }>;
    if (checks.length !== 1 || checks[0]?.integrity_check !== 'ok') {
      throw new Error(`database disk image is malformed: ${JSON.stringify(checks.slice(0, 3))}`);
    }
    conn.exec('PRAGMA foreign_keys = ON;');
    return conn;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('malformed') || msg.includes('not a database') || msg.includes('disk image')) {
      try {
        conn?.close();
      } catch {
        // ignore close errors
      }
      console.warn('Recovering from corrupted SQLite state; rebuilding fresh database.');
      unlinkAllDbFiles(dbPath);
      const freshConn = new DatabaseSync(dbPath);
      freshConn.exec('PRAGMA journal_mode = DELETE;');
      freshConn.exec('PRAGMA synchronous = NORMAL;');
      freshConn.exec('PRAGMA foreign_keys = ON;');
      return freshConn;
    }
    throw err;
  }
}

export const db = openDatabase(DB_PATH);

export const FREE_SHIPPING_THRESHOLD = 2999;
export const STANDARD_SHIPPING_FEE = 149;

const CATEGORY_IMAGES: Record<string, string> = {
  Outerwear: '/src/assets/images/cat_outerwear_trench_1796707861117.jpg',
  'Knitwear & Tops': '/src/assets/images/cat_knitwear_cashmere_1796707861342.jpg',
  'Trousers & Denim': '/src/assets/images/cat_tailored_trousers_1796707861908.jpg',
  'Dresses & Suits': '/src/assets/images/cat_structured_dresses_1796707862736.jpg',
  'Footwear & Bags': '/src/assets/images/cat_accessories_footwear_1796707861863.jpg',
};

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer', 'admin')),
      phone TEXT,
      address TEXT,
      city TEXT,
      state TEXT,
      postal_code TEXT,
      addresses_json TEXT NOT NULL DEFAULT '[]',
      height_cm REAL,
      weight_kg REAL,
      chest_cm REAL,
      waist_cm REAL,
      hip_cm REAL,
      build TEXT,
      fit_preference TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'Women',
      brand TEXT NOT NULL,
      description TEXT NOT NULL,
      price REAL NOT NULL CHECK(price >= 0),
      discount_percent REAL NOT NULL DEFAULT 0 CHECK(discount_percent >= 0 AND discount_percent <= 90),
      fit_type TEXT NOT NULL CHECK(fit_type IN ('slim', 'regular', 'relaxed', 'oversized')),
      color TEXT NOT NULL,
      color_hex TEXT NOT NULL,
      tags TEXT NOT NULL,
      images TEXT NOT NULL,
      silhouette TEXT NOT NULL,
      rating_avg REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_variants (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      size TEXT NOT NULL,
      stock INTEGER NOT NULL CHECK(stock >= 0),
      sku TEXT UNIQUE NOT NULL,
      UNIQUE(product_id, size)
    );

    CREATE TABLE IF NOT EXISTS size_charts (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      size TEXT NOT NULL,
      min_height_cm REAL NOT NULL,
      max_height_cm REAL NOT NULL,
      min_weight_kg REAL NOT NULL,
      max_weight_kg REAL NOT NULL,
      chest_cm REAL NOT NULL,
      waist_cm REAL NOT NULL,
      hip_cm REAL NOT NULL DEFAULT 94,
      length_cm REAL NOT NULL DEFAULT 72,
      fit_notes TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(category, size)
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      size TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      created_at TEXT NOT NULL,
      UNIQUE(user_id, product_id, size)
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coupons (
      code TEXT PRIMARY KEY,
      discount_percent REAL NOT NULL,
      discount_type TEXT NOT NULL DEFAULT 'percent',
      discount_value REAL NOT NULL DEFAULT 10,
      min_subtotal REAL NOT NULL DEFAULT 0,
      expiry_date TEXT,
      usage_limit INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS payment_intents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      status TEXT NOT NULL DEFAULT 'created',
      reference TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL CHECK(status IN ('placed', 'packed', 'shipped', 'delivered', 'cancelled')),
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      coupon_code TEXT,
      shipping_fee REAL NOT NULL,
      total REAL NOT NULL,
      payment_status TEXT NOT NULL CHECK(payment_status IN ('pending', 'paid', 'failed', 'refunded')),
      payment_method TEXT NOT NULL DEFAULT 'card',
      payment_reference TEXT,
      payment_last4 TEXT NOT NULL,
      shipping_name TEXT NOT NULL,
      shipping_phone TEXT,
      shipping_email TEXT,
      shipping_address TEXT NOT NULL,
      shipping_city TEXT NOT NULL,
      shipping_state TEXT,
      shipping_postal TEXT NOT NULL,
      delivery_partner_id TEXT REFERENCES delivery_partners(id) ON DELETE SET NULL,
      delivery_status TEXT NOT NULL DEFAULT 'unassigned',
      delivery_tracking_note TEXT,
      delivery_updated_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      product_image TEXT NOT NULL,
      size TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      unit_price REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      fit_feedback TEXT NOT NULL CHECK(fit_feedback IN ('runs_small', 'true_to_size', 'runs_large')),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outfit_cache (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      occasion TEXT NOT NULL,
      stylist_note TEXT NOT NULL,
      item_ids TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(product_id, occasion)
    );

    CREATE TABLE IF NOT EXISTS delivery_partners (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT UNIQUE,
      password_hash TEXT,
      login_id TEXT UNIQUE,
      profile_image TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      vehicle_type TEXT NOT NULL,
      service_zone TEXT NOT NULL,
      active_orders INTEGER NOT NULL DEFAULT 0,
      on_time_rate REAL NOT NULL DEFAULT 98.5,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  // Idempotent column migrations for existing databases
  const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => String(c.name));
  if (!userCols.includes('phone')) db.exec('ALTER TABLE users ADD COLUMN phone TEXT;');
  if (!userCols.includes('address')) db.exec('ALTER TABLE users ADD COLUMN address TEXT;');
  if (!userCols.includes('city')) db.exec('ALTER TABLE users ADD COLUMN city TEXT;');
  if (!userCols.includes('state')) db.exec('ALTER TABLE users ADD COLUMN state TEXT;');
  if (!userCols.includes('postal_code')) db.exec('ALTER TABLE users ADD COLUMN postal_code TEXT;');
  if (!userCols.includes('addresses_json')) db.exec("ALTER TABLE users ADD COLUMN addresses_json TEXT NOT NULL DEFAULT '[]';");
  if (!userCols.includes('chest_cm')) db.exec('ALTER TABLE users ADD COLUMN chest_cm REAL;');
  if (!userCols.includes('waist_cm')) db.exec('ALTER TABLE users ADD COLUMN waist_cm REAL;');
  if (!userCols.includes('hip_cm')) db.exec('ALTER TABLE users ADD COLUMN hip_cm REAL;');
  if (!userCols.includes('is_active')) db.exec('ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;');

  const prodCols = db.prepare('PRAGMA table_info(products)').all().map((c) => String(c.name));
  if (!prodCols.includes('department')) db.exec("ALTER TABLE products ADD COLUMN department TEXT NOT NULL DEFAULT 'Women';");
  if (!prodCols.includes('is_active')) db.exec('ALTER TABLE products ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;');

  const chartCols = db.prepare('PRAGMA table_info(size_charts)').all().map((c) => String(c.name));
  if (!chartCols.includes('hip_cm')) db.exec('ALTER TABLE size_charts ADD COLUMN hip_cm REAL NOT NULL DEFAULT 94;');
  if (!chartCols.includes('length_cm')) db.exec('ALTER TABLE size_charts ADD COLUMN length_cm REAL NOT NULL DEFAULT 72;');
  if (!chartCols.includes('is_active')) db.exec('ALTER TABLE size_charts ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;');

  const couponCols = db.prepare('PRAGMA table_info(coupons)').all().map((c) => String(c.name));
  if (!couponCols.includes('discount_type')) db.exec("ALTER TABLE coupons ADD COLUMN discount_type TEXT NOT NULL DEFAULT 'percent';");
  if (!couponCols.includes('discount_value')) db.exec('ALTER TABLE coupons ADD COLUMN discount_value REAL NOT NULL DEFAULT 10;');
  if (!couponCols.includes('expiry_date')) db.exec('ALTER TABLE coupons ADD COLUMN expiry_date TEXT;');
  if (!couponCols.includes('usage_limit')) db.exec('ALTER TABLE coupons ADD COLUMN usage_limit INTEGER;');
  if (!couponCols.includes('used_count')) db.exec('ALTER TABLE coupons ADD COLUMN used_count INTEGER NOT NULL DEFAULT 0;');

  const orderMaster = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'orders'").get();
  if (orderMaster && typeof orderMaster.sql === 'string' && !orderMaster.sql.includes("'pending'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE orders_new (
          id TEXT PRIMARY KEY,
          order_number TEXT UNIQUE NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id),
          status TEXT NOT NULL CHECK(status IN ('placed', 'packed', 'shipped', 'delivered', 'cancelled')),
          subtotal REAL NOT NULL,
          discount_amount REAL NOT NULL DEFAULT 0,
          coupon_code TEXT,
          shipping_fee REAL NOT NULL,
          total REAL NOT NULL,
          payment_status TEXT NOT NULL CHECK(payment_status IN ('pending', 'paid', 'failed', 'refunded')),
          payment_method TEXT NOT NULL DEFAULT 'card',
          payment_reference TEXT,
          payment_last4 TEXT NOT NULL,
          shipping_name TEXT NOT NULL,
          shipping_phone TEXT,
          shipping_email TEXT,
          shipping_address TEXT NOT NULL,
          shipping_city TEXT NOT NULL,
          shipping_state TEXT,
          shipping_postal TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        INSERT INTO orders_new (
          id, order_number, user_id, status, subtotal, discount_amount, coupon_code, shipping_fee, total,
          payment_status, payment_last4, shipping_name, shipping_address, shipping_city, shipping_postal,
          created_at, updated_at
        )
        SELECT
          id, order_number, user_id, status, subtotal, discount_amount, coupon_code, shipping_fee, total,
          payment_status, payment_last4, shipping_name, shipping_address, shipping_city, shipping_postal,
          created_at, updated_at
        FROM orders;
        DROP TABLE orders;
        ALTER TABLE orders_new RENAME TO orders;
      `);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  } else {
    const orderCols = db.prepare('PRAGMA table_info(orders)').all().map((c) => String(c.name));
    if (!orderCols.includes('payment_method')) db.exec("ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'card';");
    if (!orderCols.includes('payment_reference')) db.exec('ALTER TABLE orders ADD COLUMN payment_reference TEXT;');
    if (!orderCols.includes('shipping_phone')) db.exec('ALTER TABLE orders ADD COLUMN shipping_phone TEXT;');
    if (!orderCols.includes('shipping_email')) db.exec('ALTER TABLE orders ADD COLUMN shipping_email TEXT;');
    if (!orderCols.includes('shipping_state')) db.exec('ALTER TABLE orders ADD COLUMN shipping_state TEXT;');
    if (!orderCols.includes('delivery_partner_id')) db.exec('ALTER TABLE orders ADD COLUMN delivery_partner_id TEXT;');
    if (!orderCols.includes('delivery_status')) db.exec("ALTER TABLE orders ADD COLUMN delivery_status TEXT NOT NULL DEFAULT 'unassigned';");
    if (!orderCols.includes('delivery_tracking_note')) db.exec('ALTER TABLE orders ADD COLUMN delivery_tracking_note TEXT;');
    if (!orderCols.includes('delivery_updated_at')) db.exec('ALTER TABLE orders ADD COLUMN delivery_updated_at TEXT;');
  }

  const dpCols = db.prepare('PRAGMA table_info(delivery_partners)').all().map((c) => String(c.name));
  if (!dpCols.includes('email')) db.exec('ALTER TABLE delivery_partners ADD COLUMN email TEXT;');
  if (!dpCols.includes('password_hash')) db.exec('ALTER TABLE delivery_partners ADD COLUMN password_hash TEXT;');
  if (!dpCols.includes('login_id')) db.exec('ALTER TABLE delivery_partners ADD COLUMN login_id TEXT;');
  if (!dpCols.includes('profile_image')) db.exec("ALTER TABLE delivery_partners ADD COLUMN profile_image TEXT NOT NULL DEFAULT '';");
  if (!dpCols.includes('address')) db.exec("ALTER TABLE delivery_partners ADD COLUMN address TEXT NOT NULL DEFAULT '';");

  // Indexes for fast queries
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category);
    CREATE INDEX IF NOT EXISTS idx_products_dept ON products(department);
    CREATE INDEX IF NOT EXISTS idx_variants_prod ON product_variants(product_id);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_dp ON orders(delivery_partner_id);
    CREATE INDEX IF NOT EXISTS idx_wishlists_user ON wishlists(user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_dp_email ON delivery_partners(email);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_dp_login ON delivery_partners(login_id);
  `);
}

const STUDIO_IMAGES = {
  trench: '/src/assets/images/cat_outerwear_trench_1796707861117.jpg',
  editorialCoat: '/src/assets/images/hero_atelier_editorial_1796707861213.jpg',
  waxedMac: '/src/assets/images/prod_waxed_mac_raincoat_1796802770878.jpg',
  stoneBlazer: '/src/assets/images/prod_stone_blazer_1796735556458.jpg',
  camelCoat: '/src/assets/images/prod_camel_wrap_coat_1796735556932.jpg',
  cashmere: '/src/assets/images/cat_knitwear_cashmere_1796707861342.jpg',
  poplinShirt: '/src/assets/images/prod_crisp_poplin_shirt_1796735556471.jpg',
  womensSilkSet: '/src/assets/images/prod_womens_silk_blouse_set_1796802772262.jpg',
  womensTeeSkirt: '/src/assets/images/prod_womens_tee_skirt_1796828104625.jpg',
  womensBlazerShorts: '/src/assets/images/prod_womens_blazer_shorts_1796828104762.jpg',
  womensShirtPalazzo: '/src/assets/images/prod_womens_shirt_palazzo_1796828104334.jpg',
  trousers: '/src/assets/images/cat_tailored_trousers_1796707861908.jpg',
  denim: '/src/assets/images/prod_indigo_selvedge_denim_1796735555911.jpg',
  skirtsObsidianMidi: '/src/assets/images/prod_skirts_obsidian_midi_1796887028187.jpg',
  oxbloodDress: '/src/assets/images/cat_structured_dresses_1796707862736.jpg',
  womensSculptedDress: '/src/assets/images/prod_womens_sculpted_dress_1796802772651.jpg',
  obsidianSuit: '/src/assets/images/prod_obsidian_tailored_suit_1796735556095.jpg',
  mensCashmereSweater: '/src/assets/images/prod_mens_cashmere_sweater_1796887028120.jpg',
  mensTuxedoLinen: '/src/assets/images/prod_mens_tuxedo_linen_1796887028115.jpg',
  mensFormalLayered: '/src/assets/images/prod_mens_formal_layered_1796828105454.jpg',
  mensBandhgalaDress: '/src/assets/images/prod_mens_bandhgala_dress_1796828105732.jpg',
  girlsMidiDress: '/src/assets/images/prod_girls_midi_dress_1796828106051.jpg',
  skirtsPleatedSatin: '/src/assets/images/prod_skirts_pleated_satin_1796885972221.jpg',
  chelseaBoots: '/src/assets/images/cat_accessories_footwear_1796707861863.jpg',
  courtSneakers: '/src/assets/images/prod_footwear_court_sneakers_1796802772726.jpg',
  footwearDerbyLoafers: '/src/assets/images/prod_footwear_derby_loafers_1796885974401.jpg',
  footwearSuedeLoafers: '/src/assets/images/prod_footwear_suede_loafers_1796887029976.jpg',
  leatherTote: '/src/assets/images/prod_atelier_leather_tote_1796735557641.jpg',
  saddleWatchEdit: '/src/assets/images/prod_accessories_saddle_watch_1796802773683.jpg',
  accessoriesBeltScarf: '/src/assets/images/prod_accessories_belt_scarf_1796885974730.jpg',
  kidsKnitSet: '/src/assets/images/prod_kids_knit_chino_set_1796802773118.jpg',
  kidsFestiveHoodie: '/src/assets/images/prod_kids_festive_hoodie_1796885974572.jpg',
  kidsSneakersDenim: '/src/assets/images/prod_kids_sneakers_denim_1796885974730.jpg',
  kidsCorduroyJacket: '/src/assets/images/prod_kids_corduroy_jacket_1796887028620.jpg',
  kidsLinenKurta: '/src/assets/images/prod_kids_linen_kurta_1796887027596.jpg',
} as const;

const LEGACY_CATEGORY_IMAGES = new Set<string>(Object.values(CATEGORY_IMAGES));

interface SeedProductSpec {
  id: string;
  name: string;
  category: string;
  department: DepartmentType;
  brand: string;
  price: number;
  discountPercent: number;
  fitType: FitType;
  color: string;
  colorHex: string;
  tags: string[];
  silhouette: SilhouetteType;
  image?: string;
  gallery?: string[];
  description: string;
  isFeatured?: boolean;
  sizes: Array<{ size: string; stock: number }>;
}

const SEED_PRODUCTS: SeedProductSpec[] = [
  // OUTERWEAR (7 items)
  {
    id: 'prod-ow-01',
    name: 'Nordic Double-Breasted Wool Trench',
    category: 'Outerwear',
    department: 'Women',
    brand: 'StyleSense Atelier',
    price: 8990,
    discountPercent: 15,
    fitType: 'regular',
    color: 'Charcoal',
    colorHex: '#334155',
    tags: ['office', 'minimalist', 'tailored', 'winter', 'interview', 'layering', 'coats'],
    silhouette: 'coat',
    image: STUDIO_IMAGES.trench,
    description: 'Crafted from 520gsm Italian virgin wool blend with storm-flap lapels, horn buttons, and belted waist definition.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 3 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 1 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-ow-02',
    name: 'Architectural Wool Single Layering Overcoat',
    category: 'Outerwear',
    department: 'Men',
    brand: 'Kanso Studio',
    price: 7990,
    discountPercent: 0,
    fitType: 'relaxed',
    color: 'Obsidian',
    colorHex: '#171717',
    tags: ['evening', 'office', 'minimalist', 'winter', 'date night', 'layering', 'formals'],
    silhouette: 'coat',
    image: STUDIO_IMAGES.editorialCoat,
    description: 'Clean drop-shoulder overcoat built for refined menswear layering over blazers and fine-gauge knits.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 2 },
      { size: 'S', stock: 6 },
      { size: 'M', stock: 8 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 0 },
    ],
  },
  {
    id: 'prod-ow-03',
    name: 'Technical Waxed Mac Layering Raincoat',
    category: 'Outerwear',
    department: 'Men',
    brand: 'Vespera Form',
    price: 6290,
    discountPercent: 10,
    fitType: 'regular',
    color: 'Ink Navy',
    colorHex: '#1E293B',
    tags: ['travel', 'weekend', 'breathable', 'office', 'college', 'layering'],
    silhouette: 'coat',
    image: STUDIO_IMAGES.waxedMac,
    description: 'Water-repellent organic cotton gabardine macintosh with taped interior seams and storm collar tab.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 5 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-ow-04',
    name: 'Structured Linen-Blend Formal Blazer',
    category: 'Outerwear',
    department: 'Men',
    brand: 'StyleSense Atelier',
    price: 5790,
    discountPercent: 0,
    fitType: 'slim',
    color: 'Stone',
    colorHex: '#CBD5E1',
    tags: ['office', 'tailored', 'breathable', 'interview', 'wedding', 'formals', 'blazers', 'layering'],
    silhouette: 'blazer',
    image: STUDIO_IMAGES.stoneBlazer,
    description: 'Half-canvassed blazer cut with sharp notch lapels and breathable linen-wool hopsack weave.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 5 },
      { size: 'S', stock: 4 },
      { size: 'M', stock: 5 },
      { size: 'L', stock: 2 },
      { size: 'XL', stock: 1 },
    ],
  },
  {
    id: 'prod-ow-05',
    name: 'Cropped Bouclé Box Jacket',
    category: 'Outerwear',
    department: 'Women',
    brand: 'Aurelia Line',
    price: 5290,
    discountPercent: 20,
    fitType: 'oversized',
    color: 'Ivory',
    colorHex: '#F1F5F9',
    tags: ['evening', 'birthday party', 'minimalist', 'festival', 'blazers', 'layering'],
    silhouette: 'blazer',
    description: 'Textured cotton-silk bouclé cropped jacket finished with raw-edge French seam binding.',
    sizes: [
      { size: 'XS', stock: 3 },
      { size: 'S', stock: 4 },
      { size: 'M', stock: 3 },
      { size: 'L', stock: 2 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-ow-06',
    name: 'Brushed Twill Chore Overshirt',
    category: 'Outerwear',
    department: 'Men',
    brand: 'Kanso Studio',
    price: 3490,
    discountPercent: 0,
    fitType: 'relaxed',
    color: 'Sage',
    colorHex: '#475569',
    tags: ['weekend', 'casual outing', 'travel', 'college', 'layering', 'shirts'],
    silhouette: 'blazer',
    description: 'Heavyweight 11oz brushed cotton twill overshirt with twin utility chest pockets and corozo buttons.',
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 8 },
      { size: 'M', stock: 7 },
      { size: 'L', stock: 6 },
      { size: 'XL', stock: 3 },
    ],
  },
  {
    id: 'prod-ow-07',
    name: 'Double-Faced Merino Wrap Coat',
    category: 'Outerwear',
    department: 'Women',
    brand: 'StyleSense Atelier',
    price: 9490,
    discountPercent: 10,
    fitType: 'relaxed',
    color: 'Camel',
    colorHex: '#9C765A',
    tags: ['winter', 'evening', 'minimalist', 'tailored', 'date night', 'layering', 'unique'],
    silhouette: 'coat',
    image: STUDIO_IMAGES.camelCoat,
    description: 'Hand-finished unlined double-faced merino wool coat with generous shawl collar and tie belt.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 2 },
      { size: 'S', stock: 3 },
      { size: 'M', stock: 4 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 1 },
    ],
  },

  // KNITWEAR & TOPS (7 items)
  {
    id: 'prod-kn-01',
    name: 'Fine-Gauge Cashmere Turtleneck',
    category: 'Knitwear & Tops',
    department: 'Women',
    brand: 'StyleSense Atelier',
    price: 4490,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Ivory',
    colorHex: '#F8FAFC',
    tags: ['winter', 'office', 'minimalist', 'travel', 'date night', 't-shirts', 'layering'],
    silhouette: 'sweater',
    image: STUDIO_IMAGES.cashmere,
    description: '100% Grade-A Mongolian cashmere knitted in 12-gauge rib with foldover neck and saddle shoulders.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 6 },
      { size: 'S', stock: 9 },
      { size: 'M', stock: 10 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 3 },
    ],
  },
  {
    id: 'prod-kn-02',
    name: 'Crisp Sea-Island Poplin Formal Shirt',
    category: 'Knitwear & Tops',
    department: 'Men',
    brand: 'Vespera Form',
    price: 2790,
    discountPercent: 0,
    fitType: 'slim',
    color: 'Ivory',
    colorHex: '#FFFFFF',
    tags: ['office', 'tailored', 'interview', 'wedding', 'travel', 'formals', 'shirts'],
    silhouette: 'shirt',
    image: STUDIO_IMAGES.poplinShirt,
    description: 'High-twist long-staple cotton poplin shirt with mother-of-pearl buttons and crisp cutaway collar.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 5 },
      { size: 'S', stock: 8 },
      { size: 'M', stock: 9 },
      { size: 'L', stock: 6 },
      { size: 'XL', stock: 4 },
    ],
  },
  {
    id: 'prod-kn-03',
    name: 'Ribbed Merino Mock-Neck Knit',
    category: 'Knitwear & Tops',
    department: 'Men',
    brand: 'Kanso Studio',
    price: 3290,
    discountPercent: 15,
    fitType: 'slim',
    color: 'Obsidian',
    colorHex: '#171717',
    tags: ['evening', 'office', 'minimalist', 'date night', 'layering', 'formals'],
    silhouette: 'sweater',
    description: 'Extra-fine Australian merino wool in an architectural 2x2 rib that layers cleanly beneath tailoring.',
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 5 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-kn-04',
    name: 'Heavyweight Boxy Supima Tee',
    category: 'Knitwear & Tops',
    department: 'Men',
    brand: 'Kanso Studio',
    price: 1490,
    discountPercent: 0,
    fitType: 'oversized',
    color: 'Slate',
    colorHex: '#64748B',
    tags: ['casual outing', 'college', 'travel', 'breathable', 'minimalist', 't-shirts'],
    silhouette: 'shirt',
    description: '290gsm combed Supima cotton jersey tee with structured bound collar and dropped shoulder.',
    sizes: [
      { size: 'XS', stock: 8 },
      { size: 'S', stock: 12 },
      { size: 'M', stock: 14 },
      { size: 'L', stock: 9 },
      { size: 'XL', stock: 6 },
    ],
  },
  {
    id: 'prod-kn-05',
    name: 'Silk-Georgette Draped Blouse & Satin Skirt',
    category: 'Knitwear & Tops',
    department: 'Women',
    brand: 'Aurelia Line',
    price: 4990,
    discountPercent: 10,
    fitType: 'relaxed',
    color: 'Oxblood',
    colorHex: '#881337',
    tags: ['evening', 'office', 'festival', 'birthday party', 'date night', 'shirts', 'skirts', 'unique'],
    silhouette: 'shirt',
    image: STUDIO_IMAGES.womensSilkSet,
    description: 'Fluid 19-momme mulberry silk draped blouse paired with a sleek bias-cut satin column midi skirt.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 3 },
      { size: 'S', stock: 6 },
      { size: 'M', stock: 5 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 1 },
    ],
  },
  {
    id: 'prod-kn-06',
    name: 'Oatmeal Fisherman Merino Sweater & Flannel Trousers',
    category: 'Knitwear & Tops',
    department: 'Men',
    brand: 'StyleSense Atelier',
    price: 3890,
    discountPercent: 0,
    fitType: 'oversized',
    color: 'Stone',
    colorHex: '#CBD5E1',
    tags: ['casual outing', 'winter', 'travel', 'college', 'layering', 'pants & trousers'],
    silhouette: 'sweater',
    image: STUDIO_IMAGES.mensCashmereSweater,
    description: '5-gauge textured oatmeal cable-knit merino crewneck paired cleanly with pressed charcoal wool flannel trousers.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 2 },
      { size: 'S', stock: 5 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 3 },
    ],
  },
  {
    id: 'prod-kn-07',
    name: 'Mandarin Collar Lyocell Shirt',
    category: 'Knitwear & Tops',
    department: 'Men',
    brand: 'Vespera Form',
    price: 1890,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Ink Navy',
    colorHex: '#1E293B',
    tags: ['travel', 'casual outing', 'college', 'festival', 'shirts', 'formals'],
    silhouette: 'shirt',
    description: 'Matte Tencel lyocell woven shirt with architectural mandarin band collar and curved hem.',
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 6 },
      { size: 'M', stock: 8 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },

  // TROUSERS & DENIM (7 items)
  {
    id: 'prod-tr-01',
    name: 'Double-Pleated Wide Wool Trousers',
    category: 'Trousers & Denim',
    department: 'Women',
    brand: 'StyleSense Atelier',
    price: 4690,
    discountPercent: 0,
    fitType: 'relaxed',
    color: 'Ink Navy',
    colorHex: '#1E293B',
    tags: ['office', 'tailored', 'minimalist', 'interview', 'pants & trousers', 'formals'],
    silhouette: 'trousers',
    image: STUDIO_IMAGES.trousers,
    description: 'High-rise drape trousers in Super 110s worsted wool with deep double front pleats and cuffed hem.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 9 },
      { size: 'L', stock: 6 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-tr-02',
    name: 'Raw Selvedge Straight Denim',
    category: 'Trousers & Denim',
    department: 'Men',
    brand: 'Kanso Studio',
    price: 3690,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Ink Navy',
    colorHex: '#172554',
    tags: ['casual outing', 'college', 'travel', 'minimalist', 'pants & trousers'],
    silhouette: 'jeans',
    image: STUDIO_IMAGES.denim,
    description: '13.5oz Japanese shuttle-loom indigo selvedge denim cut in a clean straight-leg silhouette.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 5 },
      { size: 'S', stock: 8 },
      { size: 'M', stock: 7 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 3 },
    ],
  },
  {
    id: 'prod-tr-03',
    name: 'Tapered Technical Travel Chinos',
    category: 'Trousers & Denim',
    department: 'Men',
    brand: 'Vespera Form',
    price: 2290,
    discountPercent: 15,
    fitType: 'slim',
    color: 'Charcoal',
    colorHex: '#334155',
    tags: ['travel', 'office', 'college', 'casual outing', 'pants & trousers', 'formals'],
    silhouette: 'trousers',
    description: 'Crease-resistant stretch cotton-nylon blend with concealed zippered passport pocket.',
    sizes: [
      { size: 'XS', stock: 6 },
      { size: 'S', stock: 9 },
      { size: 'M', stock: 8 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 3 },
    ],
  },
  {
    id: 'prod-tr-04',
    name: 'Obsidian Satin Column Midi Skirt & Bouclé Jacket',
    category: 'Trousers & Denim',
    department: 'Women',
    brand: 'Aurelia Line',
    price: 4290,
    discountPercent: 0,
    fitType: 'slim',
    color: 'Obsidian',
    colorHex: '#171717',
    tags: ['skirts', 'blazers', 'evening', 'date night', 'birthday party', 'minimalist', 'unique'],
    silhouette: 'trousers',
    image: STUDIO_IMAGES.skirtsObsidianMidi,
    description: 'Fluid obsidian silk-satin bias-cut column midi skirt styled alongside a textured ivory cotton-silk cropped bouclé jacket.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 5 },
      { size: 'M', stock: 4 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 1 },
    ],
  },
  {
    id: 'prod-tr-06',
    name: 'Cropped Flannel Cigarette Trousers',
    category: 'Trousers & Denim',
    department: 'Women',
    brand: 'StyleSense Atelier',
    price: 3890,
    discountPercent: 0,
    fitType: 'slim',
    color: 'Obsidian',
    colorHex: '#171717',
    tags: ['office', 'tailored', 'interview', 'winter', 'pants & trousers'],
    silhouette: 'trousers',
    description: 'Ankle-grazing Italian wool flannel trousers with crisp pressed center creases.',
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },

  // DRESSES & SUITS (6 items)
  {
    id: 'prod-dr-01',
    name: 'Draped Mulberry Silk Wrap Dress',
    category: 'Dresses & Suits',
    department: 'Women',
    brand: 'Aurelia Line',
    price: 6890,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Oxblood',
    colorHex: '#881337',
    tags: ['evening', 'wedding', 'birthday party', 'date night', 'festival', 'dresses'],
    silhouette: 'dress',
    image: STUDIO_IMAGES.oxbloodDress,
    description: 'Lustrous heavyweight silk charmeuse midi wrap dress with articulated cuffs and waist sash.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 6 },
      { size: 'M', stock: 5 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 1 },
    ],
  },
  {
    id: 'prod-dr-02',
    name: 'Atelier Tailored Two-Piece Power Suit',
    category: 'Dresses & Suits',
    department: 'Women',
    brand: 'StyleSense Atelier',
    price: 12990,
    discountPercent: 10,
    fitType: 'regular',
    color: 'Obsidian',
    colorHex: '#171717',
    tags: ['office', 'wedding', 'interview', 'tailored', 'evening', 'blazers', 'pants & trousers', 'formals', 'unique'],
    silhouette: 'suit',
    image: STUDIO_IMAGES.obsidianSuit,
    description: 'Matched single-breasted peak-lapel jacket and tailored trousers crafted in 100% Super 120s wool.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 2 },
      { size: 'S', stock: 4 },
      { size: 'M', stock: 4 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 1 },
    ],
  },
  {
    id: 'prod-dr-03',
    name: 'Sculpted Knit Column Midi Dress',
    category: 'Dresses & Suits',
    department: 'Women',
    brand: 'Aurelia Line',
    price: 4990,
    discountPercent: 0,
    fitType: 'slim',
    color: 'Obsidian',
    colorHex: '#18181B',
    tags: ['evening', 'date night', 'birthday party', 'minimalist', 'wedding', 'dresses', 'unique'],
    silhouette: 'dress',
    image: STUDIO_IMAGES.womensSculptedDress,
    description: 'Milano-stitch viscose-merino knit dress with architectural square neckline and sleek side walking vent.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 5 },
      { size: 'S', stock: 6 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-dr-04',
    name: 'Belted Poplin Shirt Dress',
    category: 'Dresses & Suits',
    department: 'Women',
    brand: 'Vespera Form',
    price: 4290,
    discountPercent: 15,
    fitType: 'relaxed',
    color: 'Stone',
    colorHex: '#CBD5E1',
    tags: ['office', 'travel', 'college', 'casual outing'],
    silhouette: 'dress',
    description: 'Crisp cotton poplin midi dress featuring side-seam pockets and removable tonal waist belt.',
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 5 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-dr-05',
    name: 'Warm Sand Belgian Linen Suit & Sage Overshirt',
    category: 'Dresses & Suits',
    department: 'Men',
    brand: 'Kanso Studio',
    price: 8990,
    discountPercent: 0,
    fitType: 'relaxed',
    color: 'Stone',
    colorHex: '#CBD5E1',
    tags: ['wedding', 'festival', 'travel', 'office', 'formals', 'blazers', 'layering'],
    silhouette: 'suit',
    image: STUDIO_IMAGES.mensTuxedoLinen,
    description: 'Unstructured warm sand Belgian linen formal two-piece suit paired cleanly with a brushed sage cotton twill overshirt.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 2 },
      { size: 'S', stock: 4 },
      { size: 'M', stock: 5 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 1 },
    ],
  },
  {
    id: 'prod-dr-06',
    name: 'Asymmetric Crepe Cocktail Dress',
    category: 'Dresses & Suits',
    department: 'Women',
    brand: 'Aurelia Line',
    price: 5890,
    discountPercent: 0,
    fitType: 'slim',
    color: 'Ink Navy',
    colorHex: '#1E293B',
    tags: ['evening', 'birthday party', 'wedding', 'date night'],
    silhouette: 'dress',
    description: 'Japanese triacetate crepe sheath dress with asymmetric pleated shoulder drape.',
    sizes: [
      { size: 'XS', stock: 3 },
      { size: 'S', stock: 5 },
      { size: 'M', stock: 4 },
      { size: 'L', stock: 2 },
      { size: 'XL', stock: 1 },
    ],
  },

  // FOOTWEAR & BAGS (5 existing + 1 Sneakers)
  {
    id: 'prod-fb-01',
    name: 'Full-Grain Leather Chelsea Boots',
    category: 'Footwear & Bags',
    department: 'Footwear',
    brand: 'StyleSense Atelier',
    price: 6490,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Obsidian',
    colorHex: '#171717',
    tags: ['office', 'casual outing', 'winter', 'travel', 'date night'],
    silhouette: 'boots',
    image: STUDIO_IMAGES.chelseaBoots,
    description: 'Goodyear-welted Italian pebble-grain calfskin Chelsea boots with stacked leather sole.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 3 },
      { size: 'S', stock: 5 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 3 },
    ],
  },
  {
    id: 'prod-fb-02',
    name: 'Architectural Calfskin Atelier Tote',
    category: 'Footwear & Bags',
    department: 'Accessories',
    brand: 'StyleSense Atelier',
    price: 7490,
    discountPercent: 10,
    fitType: 'regular',
    color: 'Obsidian',
    colorHex: '#18181B',
    tags: ['office', 'travel', 'college', 'interview'],
    silhouette: 'bag',
    image: STUDIO_IMAGES.leatherTote,
    description: 'Structured smooth calfskin tote sized for a 15-inch laptop with magnetic bridge closure.',
    isFeatured: true,
    sizes: [{ size: 'M', stock: 8 }],
  },
  {
    id: 'prod-fb-03',
    name: 'Minimalist Calfskin Derby Dress Shoes',
    category: 'Footwear & Bags',
    department: 'Footwear',
    brand: 'Vespera Form',
    price: 5490,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Obsidian',
    colorHex: '#171717',
    tags: ['office', 'evening', 'wedding', 'interview', 'formals'],
    silhouette: 'boots',
    image: STUDIO_IMAGES.footwearDerbyLoafers,
    description: 'Hand-burnished box calfskin derbies with subtle storm welt and architectural Vibram micro-lug outsole.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 3 },
      { size: 'S', stock: 5 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 3 },
    ],
  },
  {
    id: 'prod-fb-04',
    name: 'Tuscan Crescent Bag & Dress Watch Set',
    category: 'Footwear & Bags',
    department: 'Accessories',
    brand: 'Aurelia Line',
    price: 5490,
    discountPercent: 10,
    fitType: 'regular',
    color: 'Oxblood',
    colorHex: '#881337',
    tags: ['evening', 'birthday party', 'date night', 'festival', 'office'],
    silhouette: 'bag',
    image: STUDIO_IMAGES.saddleWatchEdit,
    description: 'Sculpted vegetable-tanned Tuscan leather crescent crossbody paired with our minimalist 40mm dress timepiece.',
    isFeatured: true,
    sizes: [{ size: 'M', stock: 7 }],
  },
  {
    id: 'prod-fb-05',
    name: 'Cognac Italian Suede Penny Loafers',
    category: 'Footwear & Bags',
    department: 'Footwear',
    brand: 'Kanso Studio',
    price: 4690,
    discountPercent: 15,
    fitType: 'regular',
    color: 'Camel',
    colorHex: '#9C765A',
    tags: ['casual outing', 'travel', 'office', 'wedding', 'formals'],
    silhouette: 'boots',
    image: STUDIO_IMAGES.footwearSuedeLoafers,
    description: 'Unlined water-repellent cognac Italian suede penny loafers with supple Blake-stitched leather sole.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 3 },
      { size: 'S', stock: 5 },
      { size: 'M', stock: 5 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-fb-06',
    name: 'Heritage Low-Top Court Sneakers',
    category: 'Footwear & Bags',
    department: 'Footwear',
    brand: 'Kanso Studio',
    price: 2990,
    discountPercent: 15,
    fitType: 'regular',
    color: 'Ivory',
    colorHex: '#F8FAFC',
    tags: ['casual outing', 'college', 'travel', 'birthday party'],
    silhouette: 'boots',
    image: STUDIO_IMAGES.courtSneakers,
    description: 'Full-grain Nappa leather court sneakers with tonal cupsole and breathable calfskin lining.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 8 },
      { size: 'L', stock: 6 },
      { size: 'XL', stock: 4 },
    ],
  },

  // KIDS' CLOTHING & WATCHES / ACCESSORIES
  {
    id: 'prod-kd-01',
    name: 'Junior Organic Cotton Knit & Chino Set',
    category: 'Knitwear & Tops',
    department: 'Kids',
    brand: 'StyleSense Junior',
    price: 2290,
    discountPercent: 10,
    fitType: 'regular',
    color: 'Camel',
    colorHex: '#9C765A',
    tags: ['kids', 'birthday party', 'festival', 'casual outing', 'travel', 'layering'],
    silhouette: 'sweater',
    image: STUDIO_IMAGES.kidsKnitSet,
    description: 'Ultra-soft GOTS-certified organic cotton pearl-stitch cardigan paired with dark navy stretch twill kids chinos.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 6 },
      { size: 'S', stock: 8 },
      { size: 'M', stock: 7 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-kd-02',
    name: 'Junior Indigo Denim Overshirt & Breton Tee',
    category: 'Trousers & Denim',
    department: 'Kids',
    brand: 'StyleSense Junior',
    price: 2190,
    discountPercent: 10,
    fitType: 'relaxed',
    color: 'Ink Navy',
    colorHex: '#1E293B',
    tags: ['kids', 'casual outing', 'travel', 'birthday party', 'shirts', 't-shirts', 'layering'],
    silhouette: 'shirt',
    image: STUDIO_IMAGES.kidsSneakersDenim,
    description: 'Soft-wash organic denim overshirt styled over a striped jersey tee, ribbed corduroy joggers, and white kids court shoes.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 5 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-kd-03',
    name: 'Junior Sage Organic Hoodie & Corduroy Shorts Set',
    category: 'Knitwear & Tops',
    department: 'Kids',
    brand: 'StyleSense Junior',
    price: 1890,
    discountPercent: 15,
    fitType: 'relaxed',
    color: 'Sage',
    colorHex: '#64748B',
    tags: ['kids', 'casual outing', 'shorts', 'layering', 'travel', 'festival'],
    silhouette: 'sweater',
    image: STUDIO_IMAGES.kidsFestiveHoodie,
    description: 'Loopback sage organic fleece hoodie paired with caramel fine-wale corduroy shorts and textured knit details.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 5 },
      { size: 'S', stock: 8 },
      { size: 'M', stock: 8 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 3 },
    ],
  },
  {
    id: 'prod-kd-04',
    name: 'Junior Camel Corduroy Chore Jacket & Knit Beanie',
    category: 'Outerwear',
    department: 'Kids',
    brand: 'StyleSense Junior',
    price: 2490,
    discountPercent: 10,
    fitType: 'relaxed',
    color: 'Camel',
    colorHex: '#9C765A',
    tags: ['kids', 'winter', 'layering', 'casual outing', 'birthday party'],
    silhouette: 'coat',
    image: STUDIO_IMAGES.kidsCorduroyJacket,
    description: 'Wide-wale camel cotton corduroy jacket styled over a textured ivory knit sweater and soft ribbed wool beanie.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 6 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-kd-05',
    name: 'Junior Mist-Blue Handloom Linen Kurta & Chino Set',
    category: 'Knitwear & Tops',
    department: 'Kids',
    brand: 'Aurelia Junior',
    price: 1990,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Stone',
    colorHex: '#CBD5E1',
    tags: ['kids', 'festival', 'wedding', 'birthday party', 'shirts', 'formals'],
    silhouette: 'shirt',
    image: STUDIO_IMAGES.kidsLinenKurta,
    description: 'Breathable pastel mist-blue handloom linen mandarin-collar kurta paired with tailored cream cotton-linen trousers.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 5 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-kd-06',
    name: 'Junior Pearl-Cable Ivory Cardigan & Chino Combo',
    category: 'Outerwear',
    department: 'Kids',
    brand: 'Aurelia Junior',
    price: 2490,
    discountPercent: 10,
    fitType: 'regular',
    color: 'Ivory',
    colorHex: '#FAF7F2',
    tags: ['kids', 'winter', 'layering', 'birthday party', 'festival'],
    silhouette: 'sweater',
    description: 'Heirloom merino-cotton cable cardigan finished with natural olive-wood buttons.',
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 6 },
      { size: 'M', stock: 5 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-ac-01',
    name: 'Atelier Minimalist Dress Watch (40mm)',
    category: 'Footwear & Bags',
    department: 'Accessories',
    brand: 'StyleSense Atelier',
    price: 4990,
    discountPercent: 10,
    fitType: 'regular',
    color: 'Camel',
    colorHex: '#9C765A',
    tags: ['office', 'wedding', 'date night', 'interview', 'formals'],
    silhouette: 'bag',
    description: 'Brushed 316L steel slim dress watch with sapphire crystal and interchangeable Italian tan leather strap.',
    sizes: [{ size: 'M', stock: 9 }],
  },
  {
    id: 'prod-ac-02',
    name: 'Reversible Leather Belt, Cashmere Scarf & Case',
    category: 'Footwear & Bags',
    department: 'Accessories',
    brand: 'Vespera Form',
    price: 2490,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Obsidian',
    colorHex: '#171717',
    tags: ['office', 'interview', 'wedding', 'casual outing', 'formals', 'winter', 'travel'],
    silhouette: 'bag',
    image: STUDIO_IMAGES.accessoriesBeltScarf,
    description: 'Reversible full-grain calfskin belt with solid brushed antique brass buckle, brushed cashmere wrap scarf, and tortoiseshell eyewear case.',
    isFeatured: true,
    sizes: [
      { size: 'S', stock: 8 },
      { size: 'M', stock: 10 },
      { size: 'L', stock: 7 },
    ],
  },
  {
    id: 'prod-ac-03',
    name: 'Fine Cashmere Woven Scarf & Eyewear Case',
    category: 'Footwear & Bags',
    department: 'Accessories',
    brand: 'Aurelia Line',
    price: 1890,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Camel',
    colorHex: '#9C765A',
    tags: ['winter', 'travel', 'casual outing', 'date night', 'layering'],
    silhouette: 'bag',
    description: 'Lightweight brushed cashmere-merino wrap scarf paired with an artisanal tortoiseshell eyewear case.',
    sizes: [{ size: 'M', stock: 12 }],
  },

  // NEW EXPANDED COLLECTIONS (Women T-Shirts/Skirts/Blazers/Shorts/Shirts/Palazzos, Men Formals/Layering/Bandhgala, Girls Boutique)
  {
    id: 'prod-wm-01',
    name: 'Sculpted Modal Ribbed Tee & Pleated Midi Skirt',
    category: 'Knitwear & Tops',
    department: 'Women',
    brand: 'Aurelia Line',
    price: 3890,
    discountPercent: 10,
    fitType: 'regular',
    color: 'Ivory',
    colorHex: '#FAF7F2',
    tags: ['t-shirts', 'skirts', 'casual outing', 'office', 'travel', 'unique'],
    silhouette: 'shirt',
    image: STUDIO_IMAGES.womensTeeSkirt,
    description: 'Heavyweight modal-ribbed boxy t-shirt paired cleanly with a knife-pleated bronze satin midi skirt.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 5 },
      { size: 'S', stock: 8 },
      { size: 'M', stock: 7 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 3 },
    ],
  },
  {
    id: 'prod-wm-02',
    name: 'Ivory Double-Breasted Blazer & Tailored Shorts',
    category: 'Outerwear',
    department: 'Women',
    brand: 'StyleSense Atelier',
    price: 6490,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Ivory',
    colorHex: '#F8FAFC',
    tags: ['blazers', 'shorts', 'tailored', 'unique', 'casual outing', 'date night'],
    silhouette: 'blazer',
    image: STUDIO_IMAGES.womensBlazerShorts,
    description: 'Structured ivory linen-blend double-breasted blazer styled with high-waist pleated tailored bermuda shorts.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 6 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-wm-03',
    name: 'Oversized Poplin Studio Shirt & Wide Palazzo Pants',
    category: 'Trousers & Denim',
    department: 'Women',
    brand: 'Vespera Form',
    price: 5290,
    discountPercent: 10,
    fitType: 'relaxed',
    color: 'Espresso',
    colorHex: '#4A3B32',
    tags: ['shirts', 'pants & trousers', 'office', 'travel', 'minimalist'],
    silhouette: 'trousers',
    image: STUDIO_IMAGES.womensShirtPalazzo,
    description: 'Architectural champagne cotton poplin collared shirt tailored to drape over sweeping espresso wool-blend palazzo trousers.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 8 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-mn-01',
    name: 'Charcoal Formal Three-Piece Layered Suit',
    category: 'Dresses & Suits',
    department: 'Men',
    brand: 'StyleSense Atelier',
    price: 11990,
    discountPercent: 10,
    fitType: 'slim',
    color: 'Charcoal',
    colorHex: '#334155',
    tags: ['formals', 'layering', 'blazers', 'pants & trousers', 'office', 'interview', 'evening'],
    silhouette: 'suit',
    image: STUDIO_IMAGES.mensFormalLayered,
    description: 'Bespoke charcoal wool formal blazer layered cleanly over a fine espresso merino turtleneck and pressed wool trousers.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 3 },
      { size: 'S', stock: 6 },
      { size: 'M', stock: 7 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 3 },
    ],
  },
  {
    id: 'prod-mn-02',
    name: 'Midnight Ink-Navy Bandhgala Formal Dress Set',
    category: 'Dresses & Suits',
    department: 'Men',
    brand: 'Vespera Form',
    price: 10490,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Ink Navy',
    colorHex: '#1E293B',
    tags: ['dresses', 'formals', 'wedding', 'festival', 'evening', 'unique'],
    silhouette: 'suit',
    image: STUDIO_IMAGES.mensBandhgalaDress,
    description: 'Structured mandarin-collar ink-navy bandhgala formal jacket with brushed antique bronze buttons and tapered wool trousers.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 2 },
      { size: 'S', stock: 5 },
      { size: 'M', stock: 6 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-gr-01',
    name: "Girls' Dusty-Rose Pleated Dress & Knit Cardigan Set",
    category: 'Dresses & Suits',
    department: 'Girls',
    brand: 'Aurelia Junior',
    price: 2690,
    discountPercent: 10,
    fitType: 'regular',
    color: 'Oxblood',
    colorHex: '#B78487',
    tags: ['girls', 'dresses', 'skirts', 'layering', 'birthday party', 'festival', 'wedding'],
    silhouette: 'dress',
    image: STUDIO_IMAGES.girlsMidiDress,
    description: 'Delicate pleated dusty-rose cotton-silk midi dress layered with a warm ivory pearl-knit cardigan and waist ribbon.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 5 },
      { size: 'S', stock: 7 },
      { size: 'M', stock: 7 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-wm-04',
    name: 'Bronzed Knife-Pleat Satin Midi Skirt',
    category: 'Trousers & Denim',
    department: 'Women',
    brand: 'Aurelia Line',
    price: 3690,
    discountPercent: 10,
    fitType: 'regular',
    color: 'Camel',
    colorHex: '#9C765A',
    tags: ['skirts', 'office', 'festival', 'date night', 'unique'],
    silhouette: 'trousers',
    image: STUDIO_IMAGES.skirtsPleatedSatin,
    description: 'Sunburst knife-pleat bronze silk midi skirt paired effortlessly with knit tops and woven leather belts.',
    isFeatured: true,
    sizes: [
      { size: 'XS', stock: 4 },
      { size: 'S', stock: 6 },
      { size: 'M', stock: 7 },
      { size: 'L', stock: 4 },
      { size: 'XL', stock: 2 },
    ],
  },
  {
    id: 'prod-gr-02',
    name: "Girls' Bronze Champagne Pleated Skirt Edit",
    category: 'Trousers & Denim',
    department: 'Girls',
    brand: 'Aurelia Junior',
    price: 2190,
    discountPercent: 0,
    fitType: 'regular',
    color: 'Camel',
    colorHex: '#9C765A',
    tags: ['girls', 'skirts', 'festival', 'birthday party', 'wedding'],
    silhouette: 'trousers',
    description: 'Lightweight knife-pleated champagne skirt with satin ribbon waistband designed for celebrations.',
    sizes: [
      { size: 'XS', stock: 5 },
      { size: 'S', stock: 6 },
      { size: 'M', stock: 5 },
      { size: 'L', stock: 3 },
      { size: 'XL', stock: 2 },
    ],
  },
];

const SEED_SIZE_CHARTS: Array<Omit<SizeChartRow, 'id'>> = [
  // Outerwear
  { category: 'Outerwear', size: 'XS', minHeightCm: 152, maxHeightCm: 165, minWeightKg: 44, maxWeightKg: 56, chestCm: 92, waistCm: 76, hipCm: 94, lengthCm: 96, fitNotes: 'Close tailored shoulder, ideal for layering light knits.' },
  { category: 'Outerwear', size: 'S', minHeightCm: 160, maxHeightCm: 173, minWeightKg: 54, maxWeightKg: 66, chestCm: 98, waistCm: 82, hipCm: 100, lengthCm: 99, fitNotes: 'Balanced drape with room for fine knitwear.' },
  { category: 'Outerwear', size: 'M', minHeightCm: 168, maxHeightCm: 181, minWeightKg: 64, maxWeightKg: 77, chestCm: 104, waistCm: 88, hipCm: 106, lengthCm: 102, fitNotes: 'Signature atelier cut across chest and shoulders.' },
  { category: 'Outerwear', size: 'L', minHeightCm: 176, maxHeightCm: 189, minWeightKg: 75, maxWeightKg: 90, chestCm: 112, waistCm: 96, hipCm: 114, lengthCm: 105, fitNotes: 'Generous armhole ease for midweight tailoring.' },
  { category: 'Outerwear', size: 'XL', minHeightCm: 182, maxHeightCm: 198, minWeightKg: 88, maxWeightKg: 110, chestCm: 120, waistCm: 104, hipCm: 122, lengthCm: 108, fitNotes: 'Extended sleeve and body length with structured drape.' },

  // Knitwear & Tops
  { category: 'Knitwear & Tops', size: 'XS', minHeightCm: 152, maxHeightCm: 165, minWeightKg: 43, maxWeightKg: 55, chestCm: 88, waistCm: 72, hipCm: 88, lengthCm: 62, fitNotes: 'Trim shoulder seam with neat rib recovery.' },
  { category: 'Knitwear & Tops', size: 'S', minHeightCm: 160, maxHeightCm: 173, minWeightKg: 53, maxWeightKg: 65, chestCm: 94, waistCm: 78, hipCm: 94, lengthCm: 65, fitNotes: 'Clean body contour without pulling at buttons.' },
  { category: 'Knitwear & Tops', size: 'M', minHeightCm: 168, maxHeightCm: 180, minWeightKg: 63, maxWeightKg: 76, chestCm: 100, waistCm: 84, hipCm: 100, lengthCm: 68, fitNotes: 'Standard editorial silhouette with subtle ease.' },
  { category: 'Knitwear & Tops', size: 'L', minHeightCm: 176, maxHeightCm: 188, minWeightKg: 74, maxWeightKg: 89, chestCm: 108, waistCm: 92, hipCm: 108, lengthCm: 71, fitNotes: 'Comfortable chest room with clean hem proportion.' },
  { category: 'Knitwear & Tops', size: 'XL', minHeightCm: 182, maxHeightCm: 198, minWeightKg: 87, maxWeightKg: 108, chestCm: 116, waistCm: 100, hipCm: 116, lengthCm: 74, fitNotes: 'Relaxed torso with extended cuff length.' },

  // Trousers & Denim
  { category: 'Trousers & Denim', size: 'XS', minHeightCm: 152, maxHeightCm: 165, minWeightKg: 44, maxWeightKg: 55, chestCm: 86, waistCm: 68, hipCm: 92, lengthCm: 101, fitNotes: '27-28" waist equivalent, clean 76cm inseam.' },
  { category: 'Trousers & Denim', size: 'S', minHeightCm: 160, maxHeightCm: 174, minWeightKg: 54, maxWeightKg: 66, chestCm: 92, waistCm: 74, hipCm: 98, lengthCm: 103, fitNotes: '29-30" waist equivalent, crisp pleated fall.' },
  { category: 'Trousers & Denim', size: 'M', minHeightCm: 168, maxHeightCm: 182, minWeightKg: 64, maxWeightKg: 78, chestCm: 98, waistCm: 80, hipCm: 104, lengthCm: 105, fitNotes: '31-32" waist equivalent, tailored thigh ease.' },
  { category: 'Trousers & Denim', size: 'L', minHeightCm: 175, maxHeightCm: 189, minWeightKg: 76, maxWeightKg: 91, chestCm: 104, waistCm: 88, hipCm: 112, lengthCm: 107, fitNotes: '33-34" waist equivalent, balanced rise.' },
  { category: 'Trousers & Denim', size: 'XL', minHeightCm: 182, maxHeightCm: 198, minWeightKg: 89, maxWeightKg: 110, chestCm: 112, waistCm: 96, hipCm: 120, lengthCm: 109, fitNotes: '36" waist equivalent, full drape.' },

  // Dresses & Suits
  { category: 'Dresses & Suits', size: 'XS', minHeightCm: 152, maxHeightCm: 164, minWeightKg: 43, maxWeightKg: 54, chestCm: 84, waistCm: 66, hipCm: 90, lengthCm: 114, fitNotes: 'US 0-2 / EU 32-34 tailored proportion.' },
  { category: 'Dresses & Suits', size: 'S', minHeightCm: 159, maxHeightCm: 172, minWeightKg: 52, maxWeightKg: 64, chestCm: 90, waistCm: 72, hipCm: 96, lengthCm: 116, fitNotes: 'US 4-6 / EU 36-38 fluid waist definition.' },
  { category: 'Dresses & Suits', size: 'M', minHeightCm: 166, maxHeightCm: 179, minWeightKg: 62, maxWeightKg: 75, chestCm: 96, waistCm: 78, hipCm: 102, lengthCm: 118, fitNotes: 'US 8-10 / EU 40 balanced shoulder-to-hip line.' },
  { category: 'Dresses & Suits', size: 'L', minHeightCm: 173, maxHeightCm: 186, minWeightKg: 73, maxWeightKg: 88, chestCm: 104, waistCm: 86, hipCm: 110, lengthCm: 120, fitNotes: 'US 12-14 / EU 42-44 structured ease.' },
  { category: 'Dresses & Suits', size: 'XL', minHeightCm: 178, maxHeightCm: 195, minWeightKg: 85, maxWeightKg: 105, chestCm: 112, waistCm: 94, hipCm: 118, lengthCm: 122, fitNotes: 'US 16 / EU 46 graceful extended length.' },

  // Footwear & Bags
  { category: 'Footwear & Bags', size: 'XS', minHeightCm: 150, maxHeightCm: 165, minWeightKg: 42, maxWeightKg: 58, chestCm: 84, waistCm: 68, hipCm: 90, lengthCm: 24, fitNotes: 'Footwear EU 37-38 (UK 4-5); bags are One Size.' },
  { category: 'Footwear & Bags', size: 'S', minHeightCm: 158, maxHeightCm: 172, minWeightKg: 52, maxWeightKg: 68, chestCm: 90, waistCm: 74, hipCm: 96, lengthCm: 25, fitNotes: 'Footwear EU 39-40 (UK 6-7).' },
  { category: 'Footwear & Bags', size: 'M', minHeightCm: 166, maxHeightCm: 180, minWeightKg: 62, maxWeightKg: 78, chestCm: 96, waistCm: 80, hipCm: 102, lengthCm: 27, fitNotes: 'Footwear EU 41-42 (UK 7.5-8.5) & One Size Atelier Accessories.' },
  { category: 'Footwear & Bags', size: 'L', minHeightCm: 174, maxHeightCm: 188, minWeightKg: 74, maxWeightKg: 92, chestCm: 104, waistCm: 88, hipCm: 110, lengthCm: 28, fitNotes: 'Footwear EU 43 (UK 9-9.5).' },
  { category: 'Footwear & Bags', size: 'XL', minHeightCm: 180, maxHeightCm: 200, minWeightKg: 86, maxWeightKg: 112, chestCm: 112, waistCm: 96, hipCm: 118, lengthCm: 29, fitNotes: 'Footwear EU 44-45 (UK 10-11).' },
];

export function getSetting(key: string, defaultValue: string): string {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key);
  return row ? String(row.value) : defaultValue;
}

export function setSetting(key: string, value: string): void {
  db.prepare(`
    INSERT INTO app_settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

export function seedDatabaseIfEmpty(): void {
  const now = new Date().toISOString();

  // Default COD setting enabled
  db.prepare(`INSERT OR IGNORE INTO app_settings (key, value) VALUES ('cod_enabled', 'true')`).run();

  const customerPass = process.env.DEMO_CUSTOMER_PASSWORD || 'CustomerDemo!2026';
  const adminPass = process.env.DEMO_ADMIN_PASSWORD || 'AdminDemo!2026';

  const defaultAddr = JSON.stringify([
    {
      id: 'addr-default-1',
      label: 'Home',
      fullName: 'Clara Vance',
      phone: '+91 98201 44120',
      address: '14 Pali Hill, Bandra West',
      city: 'Mumbai',
      state: 'Maharashtra',
      postalCode: '400050',
      isDefault: true,
    },
  ]);

  const demoCustomers = [
    { id: 'user-demo-customer', email: 'customer@stylesense.com', name: 'Clara Vance' },
    { id: 'user-demo-customer-2', email: 'customer@stylesense.demo', name: 'Clara Vance' },
  ];

  let primaryCustomerId = 'user-demo-customer';
  for (const dc of demoCustomers) {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(dc.email);
    if (!existing) {
      db.prepare(`
        INSERT INTO users (id, name, email, password_hash, role, phone, address, city, state, postal_code, addresses_json, height_cm, weight_kg, chest_cm, waist_cm, hip_cm, build, fit_preference, is_active, created_at)
        VALUES (?, ?, ?, ?, 'customer', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        dc.id,
        dc.name,
        dc.email,
        hashPassword(customerPass),
        '+91 98201 44120',
        '14 Pali Hill, Bandra West',
        'Mumbai',
        'Maharashtra',
        '400050',
        defaultAddr,
        172,
        65,
        92,
        74,
        96,
        'average',
        'regular',
        now,
      );
    } else if (dc.email === 'customer@stylesense.com') {
      primaryCustomerId = String(existing.id);
    }
  }

  const demoAdmins = [
    { id: 'user-demo-admin', email: 'admin@stylesense.com', name: 'Julian Mercer (Admin)' },
    { id: 'user-demo-admin-2', email: 'admin@stylesense.demo', name: 'Julian Mercer (Admin)' },
  ];

  for (const da of demoAdmins) {
    const existingAdmin = db.prepare('SELECT id FROM users WHERE email = ?').get(da.email);
    if (!existingAdmin) {
      db.prepare(`
        INSERT INTO users (id, name, email, password_hash, role, height_cm, weight_kg, build, fit_preference, is_active, created_at)
        VALUES (?, ?, ?, ?, 'admin', ?, ?, ?, ?, 1, ?)
      `).run(da.id, da.name, da.email, hashPassword(adminPass), 180, 75, 'athletic', 'regular', now);
    }
  }

  // Seed / update coupons cleanly for INR
  const inrDone = getSetting('inr_v1', 'false') === 'true';
  const upsertCoupon = db.prepare(`
    INSERT INTO coupons (code, discount_percent, discount_type, discount_value, min_subtotal, expiry_date, usage_limit, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(code) DO UPDATE SET
      discount_type = excluded.discount_type,
      discount_value = excluded.discount_value,
      min_subtotal = excluded.min_subtotal
  `);
  if (!inrDone) {
    upsertCoupon.run('WELCOME10', 10, 'percent', 10, 0, '2027-12-31', 500);
    upsertCoupon.run('STYLE15', 15, 'percent', 15, 2500, '2027-12-31', 500);
    upsertCoupon.run('ATELIER20', 20, 'percent', 20, 5000, '2027-12-31', 500);
  } else {
    db.prepare(`INSERT OR IGNORE INTO coupons (code, discount_percent, discount_type, discount_value, min_subtotal, expiry_date, usage_limit, active) VALUES ('WELCOME10', 10, 'percent', 10, 0, '2027-12-31', 500, 1)`).run();
    db.prepare(`INSERT OR IGNORE INTO coupons (code, discount_percent, discount_type, discount_value, min_subtotal, expiry_date, usage_limit, active) VALUES ('STYLE15', 15, 'percent', 15, 2500, '2027-12-31', 500, 1)`).run();
    db.prepare(`INSERT OR IGNORE INTO coupons (code, discount_percent, discount_type, discount_value, min_subtotal, expiry_date, usage_limit, active) VALUES ('ATELIER20', 20, 'percent', 20, 5000, '2027-12-31', 500, 1)`).run();
  }

  // Seed or backfill realistic delivery partners
  const defaultPartnerPasswordHash = hashPassword('PartnerDemo!2026');
  const seedPartners = [
    {
      id: 'dp-delhivery',
      name: 'Delhivery Atelier Express',
      vehicleType: 'Air Cargo & Van',
      serviceZone: 'Pan-India Metro',
      phone: '+91 98200 11201',
      email: 'delhivery@stylesense.demo',
      loginId: 'DP-DEL01',
      address: 'Plot 14, Andheri Air Cargo Hub, Mumbai 400099',
      activeOrders: 12,
      onTimeRate: 98.8,
      isActive: 1,
    },
    {
      id: 'dp-bluedart',
      name: 'BlueDart Couture Priority',
      vehicleType: 'Priority Fleet',
      serviceZone: 'Mumbai · Delhi · Bengaluru',
      phone: '+91 98200 11202',
      email: 'bluedart@stylesense.demo',
      loginId: 'DP-BLU02',
      address: 'Unit 8, BKC Priority Logistics Wing, Mumbai 400051',
      activeOrders: 9,
      onTimeRate: 99.1,
      isActive: 1,
    },
    {
      id: 'dp-whiteglove',
      name: 'StyleSense White-Glove Courier',
      vehicleType: 'Electric EV Van',
      serviceZone: 'Bandra · Indiranagar · South Delhi',
      phone: '+91 98200 11203',
      email: 'whiteglove@stylesense.demo',
      loginId: 'DP-WGL03',
      address: '12 Chapel Road, Bandra West Dispatch, Mumbai 400050',
      activeOrders: 6,
      onTimeRate: 99.6,
      isActive: 1,
    },
    {
      id: 'dp-ecom',
      name: 'Ecom Atelier Regional',
      vehicleType: 'Regional Express',
      serviceZone: 'Tier-1 & Tier-2 Cities',
      phone: '+91 98200 11204',
      email: 'ecom@stylesense.demo',
      loginId: 'DP-ECO04',
      address: 'Tower B, Outer Ring Road Hub, Bengaluru 560103',
      activeOrders: 5,
      onTimeRate: 97.4,
      isActive: 1,
    },
    {
      id: 'dp-weekend',
      name: 'Weekend Heritage Dispatch',
      vehicleType: 'Dedicated Sprinter',
      serviceZone: 'Festive & Special Drops',
      phone: '+91 98200 11205',
      email: 'weekend@stylesense.demo',
      loginId: 'DP-WKD05',
      address: '22 Lodhi Colony Courier Bay, New Delhi 110003',
      activeOrders: 0,
      onTimeRate: 96.2,
      isActive: 0,
    },
  ];

  const partnerCount = Number(
    (db.prepare('SELECT COUNT(*) as cnt FROM delivery_partners').get() || { cnt: 0 }).cnt,
  );
  if (partnerCount === 0) {
    const insertPartner = db.prepare(`
      INSERT INTO delivery_partners (
        id, name, phone, email, password_hash, login_id, profile_image, address,
        vehicle_type, service_zone, active_orders, on_time_rate, is_active, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const dp of seedPartners) {
      insertPartner.run(
        dp.id,
        dp.name,
        dp.phone,
        dp.email,
        defaultPartnerPasswordHash,
        dp.loginId,
        dp.address,
        dp.vehicleType,
        dp.serviceZone,
        dp.activeOrders,
        dp.onTimeRate,
        dp.isActive,
        now,
      );
    }
  } else {
    const backfillPartner = db.prepare(`
      UPDATE delivery_partners
      SET
        email = COALESCE(email, ?),
        login_id = COALESCE(login_id, ?),
        password_hash = COALESCE(password_hash, ?),
        address = CASE WHEN address IS NULL OR address = '' THEN ? ELSE address END
      WHERE id = ?
    `);
    for (const dp of seedPartners) {
      backfillPartner.run(dp.email, dp.loginId, defaultPartnerPasswordHash, dp.address, dp.id);
    }
  }

  // Seed size charts
  const chartCount = Number((db.prepare('SELECT COUNT(*) as cnt FROM size_charts').get() || { cnt: 0 }).cnt);
  if (chartCount === 0) {
    const insertChart = db.prepare(`
      INSERT INTO size_charts (id, category, size, min_height_cm, max_height_cm, min_weight_kg, max_weight_kg, chest_cm, waist_cm, hip_cm, length_cm, fit_notes, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    for (const row of SEED_SIZE_CHARTS) {
      insertChart.run(
        `sc-${crypto.randomUUID().slice(0, 8)}`,
        row.category,
        row.size,
        row.minHeightCm,
        row.maxHeightCm,
        row.minWeightKg,
        row.maxWeightKg,
        row.chestCm,
        row.waistCm,
        row.hipCm,
        row.lengthCm,
        row.fitNotes,
      );
    }
  }

  // Seed or idempotently upgrade products
  const productCount = Number((db.prepare('SELECT COUNT(*) as cnt FROM products').get() || { cnt: 0 }).cnt);
  const insertProduct = db.prepare(`
    INSERT INTO products (
      id, slug, name, category, department, brand, description, price, discount_percent,
      fit_type, color, color_hex, tags, images, silhouette, rating_avg, review_count, is_featured, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const insertVariant = db.prepare(`
    INSERT INTO product_variants (id, product_id, size, stock, sku)
    VALUES (?, ?, ?, ?, ?)
  `);

  const v5CatalogDone = getSetting('catalog_v5_unique', 'false') === 'true';

  if (productCount === 0) {
    for (const p of SEED_PRODUCTS) {
      if (!p.image) continue; // Only seed photographed studio products into active catalog
      const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const imgs = p.gallery && p.gallery.length > 0 ? p.gallery : [p.image];
      insertProduct.run(
        p.id,
        slug,
        p.name,
        p.category,
        p.department,
        p.brand,
        p.description,
        p.price,
        p.discountPercent,
        p.fitType,
        p.color,
        p.colorHex,
        JSON.stringify(p.tags),
        JSON.stringify(imgs),
        p.silhouette,
        4.7,
        2,
        p.isFeatured ? 1 : 0,
        now,
      );

      for (const v of p.sizes) {
        insertVariant.run(
          `var-${p.id}-${v.size}`,
          p.id,
          v.size,
          v.stock,
          `${p.id.toUpperCase()}-${v.size}`,
        );
      }
    }

    // Seed initial reviews
    const insertReview = db.prepare(`
      INSERT INTO reviews (id, product_id, user_id, user_name, rating, fit_feedback, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const sampleReviews = [
      { pid: 'prod-ow-01', rating: 5, fit: 'true_to_size', comment: 'Impeccable shoulder structure and the wool weight drapes effortlessly over blazers.' },
      { pid: 'prod-ow-01', rating: 5, fit: 'true_to_size', comment: 'Used Find My Size and got M—spot-on sleeve length and room for knitwear.' },
      { pid: 'prod-kn-01', rating: 5, fit: 'true_to_size', comment: 'Exceptionally soft cashmere with zero pilling after multiple wears.' },
      { pid: 'prod-tr-01', rating: 4, fit: 'runs_large', comment: 'Beautiful fluid pleats. If between sizes, size down for a higher waist hold.' },
      { pid: 'prod-dr-01', rating: 5, fit: 'true_to_size', comment: 'Deep oxblood sheen looks extraordinary under evening lighting.' },
      { pid: 'prod-fb-01', rating: 5, fit: 'true_to_size', comment: 'Supple full-grain leather that broke in comfortably on day one.' },
    ];
    for (const r of sampleReviews) {
      insertReview.run(
        `rev-${crypto.randomUUID().slice(0, 8)}`,
        r.pid,
        primaryCustomerId,
        'Clara Vance',
        r.rating,
        r.fit,
        r.comment,
        now,
      );
    }

    db.exec(`
      UPDATE products
      SET
        rating_avg = COALESCE((SELECT ROUND(AVG(rating), 2) FROM reviews WHERE reviews.product_id = products.id), 4.6),
        review_count = (SELECT COUNT(*) FROM reviews WHERE reviews.product_id = products.id)
    `);

    // Seed 2 realistic INR demo orders
    const order1Id = 'ord-demo-1001';
    const order2Id = 'ord-demo-1002';
    const twoDaysAgo = new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString();
    const fiveDaysAgo = new Date(Date.now() - 1000 * 60 * 60 * 120).toISOString();

    db.prepare(`
      INSERT INTO orders (
        id, order_number, user_id, status, subtotal, discount_amount, coupon_code, shipping_fee, total,
        payment_status, payment_method, payment_reference, payment_last4,
        shipping_name, shipping_phone, shipping_email, shipping_address, shipping_city, shipping_state, shipping_postal,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', 'razorpay_test', ?, '4242', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order1Id,
      'SS-2026-1041',
      primaryCustomerId,
      'shipped',
      12131.5,
      1819.73,
      'STYLE15',
      0,
      10311.77,
      'pay_demo_1041',
      'Clara Vance',
      '+91 98201 44120',
      'customer@stylesense.demo',
      '14 Pali Hill, Bandra West',
      'Mumbai',
      'Maharashtra',
      '400050',
      twoDaysAgo,
      now,
    );

    db.prepare(`
      INSERT INTO order_items (id, order_id, product_id, product_name, product_image, size, quantity, unit_price)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run('oi-demo-1', order1Id, 'prod-ow-01', 'Nordic Double-Breasted Wool Trench', CATEGORY_IMAGES['Outerwear'], 'S', 1, 7641.5);

    db.prepare(`
      INSERT INTO order_items (id, order_id, product_id, product_name, product_image, size, quantity, unit_price)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run('oi-demo-2', order1Id, 'prod-kn-01', 'Fine-Gauge Cashmere Turtleneck', CATEGORY_IMAGES['Knitwear & Tops'], 'S', 1, 4490);

    db.prepare(`
      INSERT INTO orders (
        id, order_number, user_id, status, subtotal, discount_amount, coupon_code, shipping_fee, total,
        payment_status, payment_method, payment_reference, payment_last4,
        shipping_name, shipping_phone, shipping_email, shipping_address, shipping_city, shipping_state, shipping_postal,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', 'razorpay_test', ?, '4242', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order2Id,
      'SS-2026-1018',
      primaryCustomerId,
      'delivered',
      6490,
      0,
      null,
      0,
      6490,
      'pay_demo_1018',
      'Clara Vance',
      '+91 98201 44120',
      'customer@stylesense.demo',
      '14 Pali Hill, Bandra West',
      'Mumbai',
      'Maharashtra',
      '400050',
      fiveDaysAgo,
      twoDaysAgo,
    );

    db.prepare(`
      INSERT INTO order_items (id, order_id, product_id, product_name, product_image, size, quantity, unit_price)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run('oi-demo-3', order2Id, 'prod-fb-01', 'Full-Grain Leather Chelsea Boots', CATEGORY_IMAGES['Footwear & Bags'], 'S', 1, 6490);
  } else {
    const getProd = db.prepare('SELECT id, images, price FROM products WHERE id = ?');
    const updateProdFull = db.prepare(
      'UPDATE products SET name = ?, category = ?, department = ?, color = ?, color_hex = ?, description = ?, tags = ?, images = ?, is_featured = ?, is_active = ? WHERE id = ?',
    );
    const updateProdMeta = db.prepare('UPDATE products SET department = ?, tags = ? WHERE id = ?');
    const updateProdPriceInr = db.prepare('UPDATE products SET price = ? WHERE id = ? AND price < 800');

    for (const p of SEED_PRODUCTS) {
      const existing = getProd.get(p.id);
      const imgs = p.gallery && p.gallery.length > 0 ? p.gallery : p.image ? [p.image] : [];
      if (!existing) {
        if (!p.image) continue;
        const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        insertProduct.run(
          p.id,
          slug,
          p.name,
          p.category,
          p.department,
          p.brand,
          p.description,
          p.price,
          p.discountPercent,
          p.fitType,
          p.color,
          p.colorHex,
          JSON.stringify(p.tags),
          JSON.stringify(imgs),
          p.silhouette,
          4.7,
          0,
          p.isFeatured ? 1 : 0,
          now,
        );
        for (const v of p.sizes) {
          insertVariant.run(`var-${p.id}-${v.size}`, p.id, v.size, v.stock, `${p.id.toUpperCase()}-${v.size}`);
        }
      } else if (!v5CatalogDone) {
        if (p.image) {
          updateProdFull.run(
            p.name,
            p.category,
            p.department,
            p.color,
            p.colorHex,
            p.description,
            JSON.stringify(p.tags),
            JSON.stringify(imgs),
            p.isFeatured ? 1 : 0,
            1,
            p.id,
          );
        } else {
          db.prepare('UPDATE products SET is_active = 0, is_featured = 0 WHERE id = ?').run(p.id);
        }
        if (!inrDone) {
          updateProdPriceInr.run(p.price, p.id);
        }
      } else {
        updateProdMeta.run(p.department, JSON.stringify(p.tags), p.id);
      }
    }

    if (!v5CatalogDone) {
      db.prepare('DELETE FROM outfit_cache').run();
      db.prepare('DELETE FROM cart_items WHERE product_id IN (SELECT id FROM products WHERE is_active = 0)').run();
      db.prepare('DELETE FROM wishlists WHERE product_id IN (SELECT id FROM products WHERE is_active = 0)').run();
    }

    if (!inrDone) {
      db.prepare("UPDATE orders SET subtotal = ROUND(subtotal * 25, 2), discount_amount = ROUND(discount_amount * 25, 2), total = ROUND(total * 25, 2) WHERE total < 1000").run();
      db.prepare("UPDATE order_items SET unit_price = ROUND(unit_price * 25, 2) WHERE unit_price < 800").run();
    }
  }

  // Ensure demo orders carry delivery partner assignment and tracking milestones
  db.prepare(`
    UPDATE orders
    SET
      delivery_partner_id = COALESCE(delivery_partner_id, 'dp-bluedart'),
      delivery_status = CASE WHEN delivery_status = 'unassigned' THEN 'in_transit' ELSE delivery_status END,
      delivery_tracking_note = COALESCE(delivery_tracking_note, 'Departed BKC Couture Hub · Scheduled evening delivery'),
      delivery_updated_at = COALESCE(delivery_updated_at, ?)
    WHERE id = 'ord-demo-1001'
  `).run(now);
  db.prepare(`
    UPDATE orders
    SET
      delivery_partner_id = COALESCE(delivery_partner_id, 'dp-whiteglove'),
      delivery_status = CASE WHEN delivery_status = 'unassigned' THEN 'delivered' ELSE delivery_status END,
      delivery_tracking_note = COALESCE(delivery_tracking_note, 'Hand-delivered with signature at Pali Hill concierge'),
      delivery_updated_at = COALESCE(delivery_updated_at, ?)
    WHERE id = 'ord-demo-1002'
  `).run(now);

  setSetting('inr_v1', 'true');
  setSetting('catalog_v2_photos', 'true');
  setSetting('catalog_v3_collections', 'true');
  setSetting('catalog_v4_atelier', 'true');
  setSetting('catalog_v5_unique', 'true');
}

export function hydrateProduct(row: Record<string, unknown>, variantsRows?: Record<string, unknown>[]): Product {
  const variants: ProductVariant[] = (
    variantsRows ||
    db.prepare("SELECT * FROM product_variants WHERE product_id = ? ORDER BY CASE size WHEN 'XS' THEN 1 WHEN 'S' THEN 2 WHEN 'M' THEN 3 WHEN 'L' THEN 4 WHEN 'XL' THEN 5 WHEN 'XXL' THEN 6 ELSE 7 END").all(String(row.id))
  ).map((v) => ({
    id: String(v.id),
    productId: String(v.product_id),
    size: String(v.size),
    stock: Number(v.stock),
    sku: String(v.sku),
  }));

  const price = Number(row.price);
  const discountPercent = Number(row.discount_percent || 0);
  const effectivePrice = Number((price * (1 - discountPercent / 100)).toFixed(2));
  const totalStock = variants.reduce((acc, v) => acc + v.stock, 0);

  let tags: string[] = [];
  let images: string[] = [];
  try {
    tags = JSON.parse(String(row.tags || '[]')) as string[];
  } catch {
    tags = [];
  }
  try {
    images = JSON.parse(String(row.images || '[]')) as string[];
  } catch {
    images = [];
  }

  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    category: String(row.category),
    department: (row.department ? String(row.department) : 'Women') as DepartmentType,
    brand: String(row.brand),
    description: String(row.description),
    price,
    discountPercent,
    effectivePrice,
    fitType: String(row.fit_type) as FitType,
    color: String(row.color),
    colorHex: String(row.color_hex),
    tags,
    images,
    silhouette: String(row.silhouette) as SilhouetteType,
    ratingAvg: Number(row.rating_avg || 0),
    reviewCount: Number(row.review_count || 0),
    isFeatured: Number(row.is_featured) === 1,
    isActive: row.is_active === undefined ? true : Number(row.is_active) === 1,
    totalStock,
    variants,
    createdAt: String(row.created_at),
  };
}
