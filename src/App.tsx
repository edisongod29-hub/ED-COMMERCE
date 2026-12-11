import { MarketplaceProvider, useMarketplace } from './context/MarketplaceContext.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { Header } from './components/layout/Header.tsx';
import { Footer } from './components/layout/Footer.tsx';
import { CartDrawer } from './components/cart/CartDrawer.tsx';
import { AuthModal } from './components/auth/AuthModal.tsx';
import { CompareModal } from './components/ui/CompareDrawer.tsx';
import { OfflineIndicator } from './components/ui/PwaControls.tsx';
import { HomePage } from './pages/public/HomePage.tsx';
import { CatalogPage, CategoriesPage, PublicationsPage } from './pages/public/CatalogPage.tsx';
import { ProductDetailPage } from './pages/public/ProductDetailPage.tsx';
import { StoreProfilePage, StoresPage } from './pages/public/StoresPages.tsx';
import { ContactPage, FaqPage, InstitutionalPage } from './pages/public/StaticPages.tsx';
import { WorkspaceShell } from './pages/workspaces/WorkspaceShell.tsx';

function ToastBanner() {
  const { toast } = useMarketplace();
  if (!toast) return null;

  const toneStyle =
    toast.tone === 'success'
      ? 'border-[#16A36A] bg-white text-[#10243A]'
      : toast.tone === 'error'
        ? 'border-red-500 bg-white text-red-900'
        : 'border-[#10243A] bg-white text-[#10243A]';

  return (
    <div
      role="status"
      className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border-2 px-4 py-3 text-sm font-medium shadow-lg ${toneStyle}`}
    >
      {toast.message}
    </div>
  );
}

function RouterView() {
  const { route } = useMarketplace();

  switch (route.name) {
    case 'home':
      return <HomePage />;
    case 'catalog':
      return (
        <CatalogPage
          key={`${route.categoryId || 'all'}_${route.searchQuery || ''}`}
          initialCategoryId={route.categoryId}
          initialSearch={route.searchQuery}
        />
      );
    case 'promotions':
      return <CatalogPage key="promotions" promotionsOnly />;
    case 'categories':
      return <CategoriesPage />;
    case 'product':
      return <ProductDetailPage productId={route.productId} />;
    case 'stores':
      return <StoresPage />;
    case 'store':
      return <StoreProfilePage storeId={route.storeId} />;
    case 'publications':
      return <PublicationsPage />;
    case 'faq':
      return <FaqPage />;
    case 'contact':
      return <ContactPage />;
    case 'about':
    case 'terms':
    case 'privacy':
    case 'returns':
      return <InstitutionalPage page={route.name} />;
    case 'workspace':
      return <WorkspaceShell key={route.space || 'default'} initialSpace={route.space} />;
    default:
      return <HomePage />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <MarketplaceProvider>
        <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-[#10243A]">
          <Header />
          <main className="flex-1">
            <RouterView />
          </main>
          <Footer />
          <CartDrawer />
          <AuthModal />
          <CompareModal />
          <OfflineIndicator />
          <ToastBanner />
        </div>
      </MarketplaceProvider>
    </ErrorBoundary>
  );
}
