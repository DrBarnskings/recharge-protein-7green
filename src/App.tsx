import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { ProductDetailsSection } from './components/ProductDetailsSection';
import { BenefitsSection } from './components/BenefitsSection';
import { OrderSection } from './components/OrderSection';
import { ContactFooterSection } from './components/ContactFooterSection';
import { MobileStickyBar } from './components/MobileStickyBar';
import { PRODUCT, sanitizeQuantity } from './data/product';
import { Analytics, DEFAULT_PROJECT_ID, trackEvent } from './analytics';

// Lazily load the /admin analytics dashboard so storefront visitors never download it
const AdminDashboard = lazy(() => import('./admin/AdminDashboard'));

function isAdminPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === '/admin' || clean.startsWith('/admin/');
}

function Storefront() {
  const [quantity, setQuantity] = useState(1);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    Analytics.init({
      projectId: DEFAULT_PROJECT_ID,
      debug: import.meta.env.DEV,
      excludePaths: ['/admin'],
    });

    trackEvent('product_view', {
      productId: 'recharge-protein-1kg',
      productName: PRODUCT.shortName,
      category: PRODUCT.category,
      price: PRODUCT.unitPrice,
      currency: 'NGN',
    });
  }, []);

  const handleQuantityChange = useCallback((nextQty: number) => {
    setQuantity(sanitizeQuantity(nextQty));
  }, []);

  const handleOrderClick = useCallback(() => {
    const orderEl = document.getElementById('order');
    if (orderEl) {
      orderEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.setTimeout(() => {
        nameInputRef.current?.focus({ preventScroll: true });
      }, 500);
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#111111] text-[#FFF8E9]">
      <Navbar onOrderClick={handleOrderClick} />

      <main>
        <HeroSection onOrderClick={handleOrderClick} />
        <ProductDetailsSection onOrderClick={handleOrderClick} />
        <BenefitsSection />
        <OrderSection
          quantity={quantity}
          onQuantityChange={handleQuantityChange}
          nameInputRef={nameInputRef}
        />
        <ContactFooterSection onOrderClick={handleOrderClick} />
      </main>

      <MobileStickyBar quantity={quantity} onOrderClick={handleOrderClick} />
    </div>
  );
}

export default function App() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (isAdminPath(pathname)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#0c0d0e] text-[#FFF8E9]">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/15 border-t-[#D5AA58]" />
          </div>
        }
      >
        <AdminDashboard />
      </Suspense>
    );
  }

  return <Storefront />;
}
