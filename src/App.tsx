import { StoreProvider, useStore } from './context/StoreContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { Footer } from './components/Footer.tsx';
import { ChatbotWidget } from './components/ChatbotWidget.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { StylePreviewPage } from './pages/StylePreviewPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { OrdersPage } from './pages/OrdersPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { PartnerPortalPage } from './pages/PartnerPortalPage.tsx';

function AppShell() {
  const { route, toast } = useStore();
  const cleanPath = route.split('?')[0] || '/';

  const renderScreen = () => {
    if (cleanPath === '/' || cleanPath === '') {
      return <LandingPage />;
    }
    if (cleanPath === '/shop') {
      return <CatalogPage />;
    }
    if (cleanPath.startsWith('/product/')) {
      const idOrSlug = decodeURIComponent(cleanPath.slice('/product/'.length));
      return <ProductDetailPage idOrSlug={idOrSlug} />;
    }
    if (cleanPath === '/style-preview') {
      return <StylePreviewPage />;
    }
    if (cleanPath.startsWith('/style-preview/')) {
      const productId = decodeURIComponent(cleanPath.slice('/style-preview/'.length));
      return <StylePreviewPage initialProductId={productId} />;
    }
    if (cleanPath === '/checkout') {
      return <CheckoutPage />;
    }
    if (cleanPath === '/orders') {
      return <OrdersPage />;
    }
    if (cleanPath === '/profile') {
      return <ProfilePage />;
    }
    if (cleanPath === '/login') {
      return <LoginPage />;
    }
    if (cleanPath === '/admin') {
      return <AdminPage />;
    }
    if (cleanPath === '/partner') {
      return <PartnerPortalPage />;
    }
    return <LandingPage />;
  };

  return (
    <div className="min-h-screen flex flex-col text-[#292420]">
      <Navbar />
      <div className="flex-1">{renderScreen()}</div>
      <Footer />
      <CartDrawer />
      <ChatbotWidget />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 right-5 z-50 px-4 py-3 text-xs font-medium shadow-lg border rounded-md max-w-sm ${
            toast.tone === 'error'
              ? 'bg-rose-950 text-white border-rose-800'
              : toast.tone === 'success'
                ? 'bg-[#171717] text-white border-[#9C765A]'
                : 'bg-white text-[#171717] border-[#E9DDCD]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
