import { useEffect, useMemo, useState } from 'react';
import { Camera, RotateCcw, Search } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { VisualSearchModal } from '../components/VisualSearchModal.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';
import type { Product } from '../types/store.ts';

const DEPARTMENTS = ['All', 'Women', 'Girls', 'Men', 'Kids', 'Footwear', 'Accessories'] as const;
const CATEGORIES = [
  'All',
  'Outerwear',
  'Knitwear & Tops',
  'Trousers & Denim',
  'Dresses & Suits',
  'Footwear & Bags',
];
const STYLE_TYPES = [
  { id: 'all', label: 'All Styles' },
  { id: 't-shirts', label: 'T-Shirts' },
  { id: 'shirts', label: 'Shirts' },
  { id: 'blazers', label: 'Blazers' },
  { id: 'skirts', label: 'Skirts' },
  { id: 'dresses', label: 'Dresses' },
  { id: 'pants & trousers', label: 'Pants & Trousers' },
  { id: 'shorts', label: 'Shorts' },
  { id: 'formals', label: 'Formals' },
  { id: 'layering', label: 'Layering' },
  { id: 'unique', label: 'Unique Statements' },
] as const;

const SIZES = ['all', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];
const FITS = ['all', 'slim', 'regular', 'relaxed', 'oversized'];

export function CatalogPage() {
  const { route } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const initialDept = useMemo(() => {
    const qs = route.includes('?') ? route.split('?')[1] : '';
    const sp = new URLSearchParams(qs);
    return sp.get('dept') || 'All';
  }, [route]);

  const initialStyle = useMemo(() => {
    const qs = route.includes('?') ? route.split('?')[1] : '';
    const sp = new URLSearchParams(qs);
    return sp.get('style') || 'all';
  }, [route]);

  const [q, setQ] = useState('');
  const [department, setDepartment] = useState(initialDept);
  const [category, setCategory] = useState('All');
  const [styleTag, setStyleTag] = useState(initialStyle);
  const [brand, setBrand] = useState('all');
  const [size, setSize] = useState('all');
  const [color, setColor] = useState('all');
  const [fit, setFit] = useState('all');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [minRating, setMinRating] = useState<string>('0');
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState('featured');
  const [visualSearchOpen, setVisualSearchOpen] = useState(false);

  useEffect(() => {
    setDepartment(initialDept);
    setStyleTag(initialStyle);
  }, [initialDept, initialStyle]);

  const fetchProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listProducts({
        q,
        department,
        category,
        styleTag: styleTag === 'all' ? undefined : styleTag,
        brand,
        size,
        color,
        fit,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        minRating: Number(minRating) > 0 ? Number(minRating) : undefined,
        discounted: discountedOnly,
        inStock: inStockOnly,
        sort,
        limit: 100,
      });
      setProducts(res.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load catalog.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(fetchProducts, 160);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, department, category, styleTag, brand, size, color, fit, maxPrice, minRating, discountedOnly, inStockOnly, sort]);

  const availableColors = useMemo(
    () => [
      'all',
      'Charcoal',
      'Obsidian',
      'Ivory',
      'Ink Navy',
      'Oxblood',
      'Espresso',
      'Stone',
      'Slate',
      'Camel',
      'Sage',
    ],
    [],
  );

  const availableBrands = useMemo(
    () => ['all', 'StyleSense Atelier', 'Aurelia Line', 'Vespera Form', 'Kanso Studio', 'StyleSense Junior', 'Aurelia Junior'],
    [],
  );

  const resetFilters = () => {
    setQ('');
    setDepartment('All');
    setCategory('All');
    setStyleTag('all');
    setBrand('all');
    setSize('all');
    setColor('all');
    setFit('all');
    setMaxPrice('');
    setMinRating('0');
    setDiscountedOnly(false);
    setInStockOnly(false);
    setSort('featured');
  };

  const hasActiveFilter =
    Boolean(q.trim()) ||
    category !== 'All' ||
    styleTag !== 'all' ||
    brand !== 'all' ||
    size !== 'all' ||
    color !== 'all' ||
    fit !== 'all' ||
    Boolean(maxPrice) ||
    Number(minRating) > 0 ||
    discountedOnly ||
    inStockOnly;

  const groupedSections = useMemo(() => {
    if (department !== 'All' || hasActiveFilter) return null;
    const women = products.filter((p) => p.department === 'Women');
    const girls = products.filter((p) => p.department === 'Girls');
    const men = products.filter((p) => p.department === 'Men');
    const kids = products.filter((p) => p.department === 'Kids');
    const footwearAccessories = products.filter(
      (p) => p.department === 'Footwear' || p.department === 'Accessories',
    );
    return { women, girls, men, kids, footwearAccessories };
  }, [products, department, hasActiveFilter]);

  return (
    <main className="min-h-screen">
      {/* Editorial Shop Header Band with Architectural Boutique Photo */}
      <section className="atelier-hero-bg border-b border-[#CBB69D]">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-9 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="bg-[#FAF6EE]/82 backdrop-blur-md border border-[#D8C7B2] rounded-2xl p-6 shadow-sm">
            <div className="inline-flex items-center gap-2">
              <BrandLogo size={18} />
              <p className="text-xs uppercase tracking-[0.18em] text-[#8F684C] font-semibold">
                {department === 'Women'
                  ? "Women's Atelier"
                  : department === 'Girls'
                    ? "Girls' Boutique"
                    : department === 'Men'
                      ? 'Menswear Studio'
                      : department === 'Kids'
                        ? "Kids' Edit"
                        : 'StyleSense Collections'}
              </p>
            </div>
            <h1 className="mt-1 font-serif text-3xl sm:text-4xl font-semibold text-[#171717]">
              {department === 'All'
                ? 'Curated Boutique Catalog'
                : department === 'Women'
                  ? "Women's Collection & Skirts"
                  : department === 'Girls'
                    ? "Girls' Collection"
                    : department === 'Kids'
                      ? "Kids' Collection"
                      : `${department} Collection`}
            </h1>
            <p className="mt-1.5 text-sm text-[#4A423A] max-w-2xl">
              {department === 'Women'
                ? 'Explore pleated and satin skirts, sculpted t-shirts, crisp poplin shirts, blazers, wide palazzo trousers, shorts, and dresses.'
                : department === 'Men'
                  ? 'Shop 3-piece formals, merino layering coats, bandhgala dress sets, blazers, shirts, chinos, and raw selvedge denim.'
                  : department === 'Kids'
                    ? 'Shop organic cotton hoodies, embroidered linen festive kurtas, denim overshirts, knit cardigans, joggers, and corduroy shorts.'
                    : 'Browse dedicated collections for Women, Girls, Men, Kids, Footwear, and Accessories.'}
            </p>
          </div>
          <div className="flex items-center gap-4 shrink-0 bg-[#FAF6EE]/88 backdrop-blur-md border border-[#CBB69D] rounded-xl px-4 py-3 shadow-sm">
            <button
              type="button"
              onClick={() => setVisualSearchOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[#CBB69D] rounded-md bg-[#FAF6EE] text-[#171717] hover:border-[#8F684C] cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#8F684C]" />
              <span>Visual Search</span>
            </button>
            <p className="text-sm text-[#4A423A] font-mono tabular-nums">
              {loading ? 'Updating...' : `${products.length} item${products.length === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>
      </section>

      <div className="w-full px-4 sm:px-6 lg:px-8 py-8">
        {/* Department Tabs Inside Shop */}
        <div className="flex flex-wrap items-center gap-2">
          {DEPARTMENTS.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => setDepartment(dept)}
              className={`px-4 py-2 text-xs font-semibold border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                department === dept
                  ? 'bg-[#1C1917] text-[#FAF6EE] border-[#1C1917] shadow-sm'
                  : 'bg-[#FAF6EE]/92 backdrop-blur-sm text-[#292420] border-[#CBB69D] hover:border-[#8F684C]'
              }`}
            >
              {dept}
            </button>
          ))}
        </div>

        {/* Garment Type / Style Section Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {STYLE_TYPES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStyleTag(st.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                styleTag === st.id
                  ? 'bg-[#8F684C] text-[#FAF6EE] border-[#8F684C]'
                  : 'bg-[#FAF6EE]/82 backdrop-blur-sm text-[#4A433D] border-[#CBB69D] hover:border-[#8F684C] hover:text-[#171717]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        {/* Filter Toolbar */}
        <div className="mt-4 p-4 bg-[#FAF6EE]/88 backdrop-blur-md border border-[#CBB69D] rounded-xl space-y-3 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-[#6B625A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search skirts, kids hoodies, formals, loafers, belts..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF6EE] border border-[#CDB9A0] rounded-md text-[#171717] focus:outline-none focus:border-[#171717]"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-sm border border-[#CDB9A0] rounded-md bg-[#FAF6EE] text-[#171717] focus:outline-none focus:border-[#171717]"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by size"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              className="px-3 py-2 text-sm border border-[#CDB9A0] rounded-md bg-[#FAF6EE] text-[#171717] focus:outline-none focus:border-[#171717]"
            >
              {SIZES.map((s) => (
                <option key={s} value={s}>
                  {s === 'all' ? 'All In-Stock Sizes' : `Size ${s}`}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="px-3 py-2 text-sm border border-[#CDB9A0] rounded-md bg-[#FAF6EE] text-[#171717] focus:outline-none focus:border-[#171717]"
            >
              {availableColors.map((c) => (
                <option key={c} value={c}>
                  {c === 'all' ? 'All Colors' : c}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="px-3 py-2 text-sm border border-[#CDB9A0] rounded-md bg-[#FAF6EE] text-[#171717] focus:outline-none focus:border-[#171717]"
            >
              <option value="featured">Sort: Featured</option>
              <option value="popular">Most Popular</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Customer Rating</option>
              <option value="newest">Newest Arrivals</option>
            </select>
          </div>

          <div className="pt-3 border-t border-[#CDB9A0] flex flex-wrap items-center justify-between gap-3 text-xs text-[#292420]">
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter by fit"
                value={fit}
                onChange={(e) => setFit(e.target.value)}
                className="px-2.5 py-1.5 border border-[#CDB9A0] rounded-md bg-[#FAF6EE]"
              >
                {FITS.map((f) => (
                  <option key={f} value={f}>
                    {f === 'all' ? 'All Fits' : `${f[0].toUpperCase()}${f.slice(1)} Fit`}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="px-2.5 py-1.5 border border-[#CDB9A0] rounded-md bg-[#FAF6EE]"
              >
                {availableBrands.map((b) => (
                  <option key={b} value={b}>
                    {b === 'all' ? 'All Labels' : b}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by rating"
                value={minRating}
                onChange={(e) => setMinRating(e.target.value)}
                className="px-2.5 py-1.5 border border-[#CDB9A0] rounded-md bg-[#FAF6EE]"
              >
                <option value="0">Any Rating</option>
                <option value="4">4.0★ &amp; up</option>
                <option value="4.5">4.5★ &amp; up</option>
              </select>

              <div className="flex items-center gap-1.5">
                <label htmlFor="max-price" className="font-medium text-[#524941]">
                  Max ₹:
                </label>
                <input
                  id="max-price"
                  type="number"
                  min="200"
                  max="30000"
                  placeholder="Any (₹)"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-24 px-2.5 py-1 bg-[#FAF6EE] border border-[#CDB9A0] rounded-md font-mono tabular-nums focus:outline-none focus:border-[#171717]"
                />
              </div>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={discountedOnly}
                  onChange={(e) => setDiscountedOnly(e.target.checked)}
                  className="accent-[#171717]"
                />
                <span>On Sale</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                  className="accent-[#171717]"
                />
                <span>In Stock Only</span>
              </label>
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 text-[#8F684C] hover:text-[#171717] font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-8 p-6 border border-rose-300 bg-rose-50 rounded-xl text-rose-900 text-sm">
            {error}
          </div>
        )}

        {!loading && !error && products.length === 0 && (
          <div className="mt-10 py-16 px-6 text-center bg-[#FAF6EE]/92 backdrop-blur-md border border-[#CBB69D] rounded-xl">
            <h2 className="font-serif text-2xl font-semibold text-[#171717]">
              No matching pieces found
            </h2>
            <p className="mt-2 text-sm text-[#6B625A] max-w-md mx-auto">
              Try clearing one of your active department, garment type, size, color, or price filters to view more pieces.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-6 px-5 py-2.5 text-xs font-semibold bg-[#1C1917] text-[#FAF6EE] hover:bg-[#342E2A] rounded-md cursor-pointer"
            >
              Reset All Filters
            </button>
          </div>
        )}

        {loading ? (
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-80 bg-[#EAE0D0]/80 animate-pulse border border-[#CBB69D] rounded-xl" />
            ))}
          </div>
        ) : groupedSections ? (
          <div className="mt-10 space-y-10">
            {groupedSections.women.length > 0 && (
              <section
                aria-labelledby="dept-women-heading"
                className="bg-[#FAF6EE]/84 backdrop-blur-md border border-[#CBB69D] rounded-2xl p-6 sm:p-8 shadow-md"
              >
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#CDB9A0]">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#8F684C] font-semibold">
                      01. Women&apos;s Atelier &amp; Skirts
                    </p>
                    <h2 id="dept-women-heading" className="mt-1 font-serif text-2xl sm:text-3xl font-semibold text-[#171717]">
                      Skirts, T-Shirts, Shirts, Blazers, Palazzo Pants &amp; Shorts
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                    {['skirts', 't-shirts', 'shirts', 'blazers', 'pants & trousers', 'shorts'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          setDepartment('Women');
                          setStyleTag(tag);
                        }}
                        className="text-[#524941] hover:text-[#171717] capitalize underline cursor-pointer"
                      >
                        {tag}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setDepartment('Women')}
                      className="text-[#8F684C] hover:text-[#171717] underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      All Women ({groupedSections.women.length}) →
                    </button>
                  </div>
                </div>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 atelier-perspective">
                  {groupedSections.women.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </section>
            )}

            {groupedSections.girls.length > 0 && (
              <section
                aria-labelledby="dept-girls-heading"
                className="bg-[#EFE5D6]/86 backdrop-blur-md border border-[#CBB69D] rounded-2xl p-6 sm:p-8 shadow-md"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-[#C6B196]">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#8F684C] font-semibold">
                      02. Girls&apos; Boutique
                    </p>
                    <h2 id="dept-girls-heading" className="mt-1 font-serif text-2xl sm:text-3xl font-semibold text-[#171717]">
                      Girls&apos; Pleated Dresses, Satin Skirts &amp; Knit Cardigans
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDepartment('Girls')}
                    className="text-xs font-semibold text-[#8F684C] hover:text-[#171717] underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Shop Girls&apos; Section Only ({groupedSections.girls.length}) →
                  </button>
                </div>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 atelier-perspective">
                  {groupedSections.girls.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </section>
            )}

            {groupedSections.men.length > 0 && (
              <section
                aria-labelledby="dept-men-heading"
                className="bg-[#FAF6EE]/84 backdrop-blur-md border border-[#CBB69D] rounded-2xl p-6 sm:p-8 shadow-md"
              >
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#CDB9A0]">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#8F684C] font-semibold">
                      03. Menswear Studio ({groupedSections.men.length} Pieces)
                    </p>
                    <h2 id="dept-men-heading" className="mt-1 font-serif text-2xl sm:text-3xl font-semibold text-[#171717]">
                      Formals, Layering Coats, Bandhgala Dresses, Shirts &amp; Denim
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                    {['formals', 'layering', 'dresses', 'blazers', 'shirts'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          setDepartment('Men');
                          setStyleTag(tag);
                        }}
                        className="text-[#524941] hover:text-[#171717] capitalize underline cursor-pointer"
                      >
                        {tag}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setDepartment('Men')}
                      className="text-[#8F684C] hover:text-[#171717] underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      All Men ({groupedSections.men.length}) →
                    </button>
                  </div>
                </div>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 atelier-perspective">
                  {groupedSections.men.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </section>
            )}

            {groupedSections.kids.length > 0 && (
              <section
                aria-labelledby="dept-kids-heading"
                className="bg-[#EFE5D6]/86 backdrop-blur-md border border-[#CBB69D] rounded-2xl p-6 sm:p-8 shadow-md"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-[#C5B096]">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#8F684C] font-semibold">
                      04. Kids&apos; Wardrobe ({groupedSections.kids.length} Styles)
                    </p>
                    <h2 id="dept-kids-heading" className="mt-1 font-serif text-2xl sm:text-3xl font-semibold text-[#171717]">
                      Organic Hoodies, Festive Kurta Shirts, Denim Overshirts &amp; Knits
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDepartment('Kids')}
                    className="text-xs font-semibold text-[#8F684C] hover:text-[#171717] underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Shop All Kids ({groupedSections.kids.length}) →
                  </button>
                </div>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 atelier-perspective">
                  {groupedSections.kids.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </section>
            )}

            {groupedSections.footwearAccessories.length > 0 && (
              <section
                aria-labelledby="dept-fa-heading"
                className="bg-[#FAF6EE]/84 backdrop-blur-md border border-[#CBB69D] rounded-2xl p-6 sm:p-8 shadow-md"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-[#C5B096]">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#8F684C] font-semibold">
                      05. Footwear &amp; Luxury Accessories ({groupedSections.footwearAccessories.length} Pieces)
                    </p>
                    <h2 id="dept-fa-heading" className="mt-1 font-serif text-2xl sm:text-3xl font-semibold text-[#171717]">
                      Chelsea Boots, Derby Shoes, Penny Loafers, Belts, Scarves &amp; Watches
                    </h2>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-semibold text-[#8F684C]">
                    <button type="button" onClick={() => setDepartment('Footwear')} className="hover:text-[#171717] underline cursor-pointer">
                      Footwear Only
                    </button>
                    <button type="button" onClick={() => setDepartment('Accessories')} className="hover:text-[#171717] underline cursor-pointer">
                      Accessories Only
                    </button>
                  </div>
                </div>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 atelier-perspective">
                  {groupedSections.footwearAccessories.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <div className="mt-8 bg-[#FAF6EE]/84 backdrop-blur-md border border-[#CBB69D] rounded-2xl p-6 sm:p-8 shadow-md">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 atelier-perspective">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        )}
      </div>

      {visualSearchOpen && <VisualSearchModal onClose={() => setVisualSearchOpen(false)} />}
    </main>
  );
}
