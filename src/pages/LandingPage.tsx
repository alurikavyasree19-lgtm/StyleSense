import { useEffect, useState } from 'react';
import { ArrowRight, Camera, Ruler, Shirt, Sparkles, Star } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useStore } from '../context/StoreContext.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { VisualSearchModal } from '../components/VisualSearchModal.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';
import type { Product } from '../types/store.ts';

const HERO_IMAGE = '/src/assets/images/hero_atelier_editorial_1796707861213.jpg';
const COLLECTIONS_BAR_BG = '/src/assets/images/bg_atelier_boutique_1796885971425.jpg';
const COLLECTION_MODES = [
  { id: 'featured', label: 'Trending' },
  { id: 'newest', label: 'New Arrivals' },
  { id: 'popular', label: 'Best Sellers' },
] as const;

const DEPARTMENT_SHOWCASE = [
  {
    dept: 'Women',
    title: "Women's Atelier",
    subtitle: 'T-Shirts · Skirts · Blazers · Shirts · Palazzos',
    image: '/src/assets/images/prod_skirts_pleated_satin_1796885972221.jpg',
  },
  {
    dept: 'Girls',
    title: "Girls' Boutique",
    subtitle: 'Pleated Dresses · Silk Skirts & Cardigans',
    image: '/src/assets/images/prod_girls_midi_dress_1796828106051.jpg',
  },
  {
    dept: 'Men',
    title: 'Menswear Studio',
    subtitle: 'Formals · Layering Suits · Bandhgalas · Denim',
    image: '/src/assets/images/prod_mens_formal_layered_1796828105454.jpg',
  },
  {
    dept: 'Kids',
    title: "Kids' Edit",
    subtitle: 'Organic Hoodies · Festive Kurtas · Denim',
    image: '/src/assets/images/prod_kids_sneakers_denim_1796885974730.jpg',
  },
  {
    dept: 'Footwear',
    title: 'Footwear',
    subtitle: 'Derby Shoes · Loafers · Chelsea Boots · Sneakers',
    image: '/src/assets/images/prod_footwear_derby_loafers_1796885974401.jpg',
  },
  {
    dept: 'Accessories',
    title: 'Accessories',
    subtitle: 'Calfskin Belts · Cashmere Scarves · Watches',
    image: '/src/assets/images/prod_accessories_belt_scarf_1796885974730.jpg',
  },
] as const;

const CLIENT_TESTIMONIALS = [
  {
    name: 'Ananya Deshmukh',
    city: 'Bengaluru',
    rating: 5,
    quote:
      'The AI Size Recommender nailed my blazer and pleated midi skirt size on the first try — tailored fit with zero alteration needed.',
  },
  {
    name: 'Rohan Kulkarni',
    city: 'Mumbai',
    rating: 5,
    quote:
      'Ordered the Charcoal Layered Suit, Calfskin Derbies, and Reversible Leather Belt in one go — complete wedding week wardrobe sorted.',
  },
  {
    name: 'Meera Iyer',
    city: 'Chennai',
    rating: 5,
    quote:
      'Kids and Girls collections finally have festive kurtas, knit hoodies, and pleated dresses, and the 3D Style Preview makes fit effortless.',
  },
];

export function LandingPage() {
  const { navigate } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [collectionMode, setCollectionMode] = useState<'featured' | 'newest' | 'popular'>('featured');
  const [loading, setLoading] = useState(true);
  const [visualSearchOpen, setVisualSearchOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .listProducts({
        featured: collectionMode === 'featured' ? true : undefined,
        sort: collectionMode,
        limit: 24,
      })
      .then((res) => {
        const items = res.products.filter((p) => p.images[0] !== HERO_IMAGE);
        setProducts(items.slice(0, 6));
      })
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [collectionMode]);

  return (
    <main>
      {/* Section 1: Architectural Boutique Editorial Hero */}
      <section className="atelier-hero-bg border-b border-[#CBB69D]">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center bg-[#FAF6EE]/82 backdrop-blur-md border border-[#D8C7B2] rounded-2xl p-7 sm:p-8 shadow-lg">
            <div className="inline-flex items-center gap-2">
              <BrandLogo size={18} />
              <p className="text-xs uppercase tracking-[0.2em] text-[#8F684C] font-semibold">
                Fashion That Fits Your Style
              </p>
            </div>
            <h1 className="mt-3 font-serif text-4xl sm:text-5xl font-semibold text-[#171717] leading-[1.08] [text-wrap:balance]">
              Discover Your Style with StyleSense
            </h1>
            <p className="mt-4 text-sm sm:text-base text-[#4A423A] leading-relaxed">
              Curated luxury wardrobes across Women, Girls, Men, Kids, Footwear, and Accessories —
              paired with AI size matching and our interactive 3D style preview.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#1C1917] text-[#FAF6EE] hover:bg-[#342E2A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Shop</span>
                <ArrowRight className="w-4 h-4 text-[#D1A983]" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/style-preview')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold border border-[#CBB69D] bg-[#FAF6EE] text-[#171717] hover:border-[#8F684C] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>3D Style Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setVisualSearchOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-semibold text-[#8F684C] hover:text-[#171717] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Visual Search</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 atelier-perspective">
            <div className="atelier-3d-card relative h-full min-h-[340px] lg:min-h-[450px] bg-[#DFCBB3] overflow-hidden border border-[#CBB69D] rounded-2xl shadow-xl">
              <img
                src={HERO_IMAGE}
                alt="StyleSense editorial outerwear and bespoke wardrobe lookbook"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 bg-gradient-to-t from-[#171513]/88 via-[#171513]/45 to-transparent text-[#FAF6EE]">
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#D1A983] font-semibold">
                  Autumn · Winter Lookbook
                </p>
                <p className="mt-1 font-serif text-xl sm:text-2xl font-semibold">
                  Tailored Blazers, Pleated Skirts, Layered Formals &amp; Fine Leather
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: All 6 Shop Departments with Studio Imagery */}
      <section className="atelier-sand-bg border-b border-[#CBB69D]">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-[#CBB69D]">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#8F684C] font-semibold">
                Explore Every Section In Shop
              </p>
              <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-semibold text-[#171717]">
                Women, Girls, Men, Kids, Footwear &amp; Accessories
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="text-xs font-semibold text-[#171717] hover:text-[#8F684C] underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Complete Catalog →
            </button>
          </div>

          <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 atelier-perspective">
            {DEPARTMENT_SHOWCASE.map((card) => (
              <button
                key={card.dept}
                type="button"
                onClick={() => navigate(`/shop?dept=${encodeURIComponent(card.dept)}`)}
                className="atelier-3d-card group text-left bg-[#FAF6EE]/92 backdrop-blur-md border border-[#CBB69D] rounded-xl overflow-hidden hover:border-[#8F684C] cursor-pointer"
              >
                <div className="aspect-[16/10] w-full bg-[#DFCEB9] overflow-hidden">
                  <img
                    src={card.image}
                    alt={card.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-[#171717]">{card.title}</h3>
                    <p className="mt-0.5 text-xs text-[#6B625A]">{card.subtitle}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#8F684C] shrink-0 group-hover:translate-x-1 transition-transform" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Curated Edit with 3 Collection Options (Trending / New Arrivals / Best Sellers) */}
      <section className="relative border-b border-[#CBB69D] overflow-hidden">
        <img
          src={COLLECTIONS_BAR_BG}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#F3ECE1]/78 pointer-events-none"
        />

        <div className="relative z-10 w-full px-4 sm:px-6 lg:px-8 py-14">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#CBB69D]">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#8F684C] font-semibold">
                Curated Storefront Edit
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-[#171717]">
                Signature Wardrobe Highlights
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {COLLECTION_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCollectionMode(m.id)}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    collectionMode === m.id
                      ? 'bg-[#8F684C] text-[#FAF6EE] shadow-sm'
                      : 'bg-[#FAF6EE]/90 text-[#292420] border border-[#CBB69D] hover:border-[#8F684C]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="ml-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#171717] hover:text-[#8F684C] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open full catalog</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-80 bg-[#EAE0D0]/85 animate-pulse border border-[#D8C7B2] rounded-xl"
                />
              ))}
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 atelier-perspective">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Dark Luxury Espresso Smart Styling Showcase */}
      <section className="atelier-espresso-bg text-[#F3ECE1] border-b border-[#342C25]">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-16">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[0.18em] text-[#D1A983] font-semibold">
              Intelligent Fashion Experience
            </p>
            <h2 className="mt-1 font-serif text-3xl sm:text-4xl font-semibold text-[#FAF6EE]">
              AI size matching, complete outfits, visual search, and 3D style preview
            </h2>
          </div>

          <div className="mt-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 atelier-perspective">
            <div className="atelier-3d-card p-6 border border-[#473D34] rounded-xl bg-[#24201C]/90 backdrop-blur-md flex flex-col justify-between">
              <div>
                <Ruler className="w-5 h-5 text-[#D1A983]" />
                <h3 className="mt-4 text-lg font-semibold text-[#FAF6EE]">
                  01. AI Size Recommender
                </h3>
                <p className="mt-2 text-sm text-[#BFB3A5] leading-relaxed">
                  Combine height, weight, chest/waist/hip, build, and fit preference against live
                  size charts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="mt-6 text-left text-xs font-semibold text-[#D1A983] hover:text-[#FAF6EE] hover:underline cursor-pointer"
              >
                Save measurements →
              </button>
            </div>

            <div className="atelier-3d-card p-6 border border-[#473D34] rounded-xl bg-[#24201C]/90 backdrop-blur-md flex flex-col justify-between">
              <div>
                <Sparkles className="w-5 h-5 text-[#D1A983]" />
                <h3 className="mt-4 text-lg font-semibold text-[#FAF6EE]">
                  02. Complete the Look AI
                </h3>
                <p className="mt-2 text-sm text-[#BFB3A5] leading-relaxed">
                  Pick any garment and occasion—Office, Wedding, Birthday Party, Festival—and add
                  all items in one click.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="mt-6 text-left text-xs font-semibold text-[#D1A983] hover:text-[#FAF6EE] hover:underline cursor-pointer"
              >
                Style a garment →
              </button>
            </div>

            <div className="atelier-3d-card p-6 border border-[#473D34] rounded-xl bg-[#24201C]/90 backdrop-blur-md flex flex-col justify-between">
              <div>
                <Shirt className="w-5 h-5 text-[#D1A983]" />
                <h3 className="mt-4 text-lg font-semibold text-[#FAF6EE]">
                  03. 3D Style Preview
                </h3>
                <p className="mt-2 text-sm text-[#BFB3A5] leading-relaxed">
                  Rotate 3D mirror views and preview garment drapes on body avatars with Fitted,
                  Regular, and Loose shoulder guides.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/style-preview')}
                className="mt-6 text-left text-xs font-semibold text-[#D1A983] hover:text-[#FAF6EE] hover:underline cursor-pointer"
              >
                Open 3D Style Preview →
              </button>
            </div>

            <div className="atelier-3d-card p-6 border border-[#473D34] rounded-xl bg-[#24201C]/90 backdrop-blur-md flex flex-col justify-between">
              <div>
                <Camera className="w-5 h-5 text-[#D1A983]" />
                <h3 className="mt-4 text-lg font-semibold text-[#FAF6EE]">
                  04. Visual Style Search
                </h3>
                <p className="mt-2 text-sm text-[#BFB3A5] leading-relaxed">
                  Upload any outfit inspiration photo or enter style keywords to find matching
                  in-stock pieces.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVisualSearchOpen(true)}
                className="mt-6 text-left text-xs font-semibold text-[#D1A983] hover:text-[#FAF6EE] hover:underline cursor-pointer"
              >
                Try visual search →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Client Reviews Highlight on Boutique Backdrop */}
      <section className="atelier-sand-bg">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-14">
          <div className="max-w-xl">
            <p className="text-xs uppercase tracking-wider text-[#8F684C] font-semibold">
              Verified Clients
            </p>
            <h2 className="mt-1 font-serif text-3xl font-semibold text-[#171717]">
              Trusted for fit accuracy and styling clarity
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 atelier-perspective">
            {CLIENT_TESTIMONIALS.map((t) => (
              <article
                key={t.name}
                className="atelier-3d-card p-6 bg-[#FAF6EE]/92 backdrop-blur-md border border-[#CBB69D] rounded-xl flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-0.5 text-[#9C765A]">
                    {Array.from({ length: t.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 fill-[#9C765A]" />
                    ))}
                  </div>
                  <p className="mt-3 text-sm text-[#292420] leading-relaxed">“{t.quote}”</p>
                </div>
                <div className="mt-4 pt-3 border-t border-[#D8C7B2]/70 text-xs">
                  <span className="font-semibold text-[#171717]">{t.name}</span>
                  <span className="text-[#6B625A]"> · {t.city}</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {visualSearchOpen && <VisualSearchModal onClose={() => setVisualSearchOpen(false)} />}
    </main>
  );
}
