import { useCallback, useRef, useState } from 'react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { ProductDetailsSection } from './components/ProductDetailsSection';
import { BenefitsSection } from './components/BenefitsSection';
import { OrderSection } from './components/OrderSection';
import { ContactFooterSection } from './components/ContactFooterSection';
import { MobileStickyBar } from './components/MobileStickyBar';
import { sanitizeQuantity } from './data/product';

export default function App() {
  const [quantity, setQuantity] = useState(1);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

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
