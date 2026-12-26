import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { PRODUCT } from '../data/product';

interface NavbarProps {
  onOrderClick: () => void;
}

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Product Details', href: '#details' },
  { label: 'Benefits', href: '#benefits' },
  { label: 'Contact', href: '#contact' },
] as const;

export function Navbar({ onOrderClick }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLinkClick = () => {
    setMobileOpen(false);
  };

  const handleOrder = () => {
    setMobileOpen(false);
    onOrderClick();
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors duration-200 ${
        scrolled
          ? 'bg-[#111111]/95 backdrop-blur-md border-b border-[#FFF8E9]/10'
          : 'bg-[#111111]/80 backdrop-blur-sm border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#home"
          className="font-display text-lg font-bold tracking-[0.06em] text-[#FFF8E9] whitespace-nowrap shrink-0 transition-opacity hover:opacity-85"
        >
          {PRODUCT.brand}
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#FFF8E9]/75"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#FFF8E9] relative after:absolute after:-bottom-1 after:left-0 after:h-[1.5px] after:w-0 after:bg-[#D5AA58] after:transition-all after:duration-200 hover:after:w-full"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary CTA (+ mobile menu trigger) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleOrder}
            data-analytics-event="button_click"
            data-analytics-label="Navbar Order Now"
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#8F171F] px-5 py-2.5 text-sm font-semibold text-[#FFF8E9] whitespace-nowrap shrink-0 transition-colors duration-150 hover:bg-[#a61d26] active:scale-[0.98] cursor-pointer"
          >
            Order Now
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#FFF8E9] transition-colors hover:bg-[#FFF8E9]/10 md:hidden cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-t border-[#FFF8E9]/10 bg-[#111111] px-4 pb-5 pt-3 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={handleLinkClick}
                className="rounded-lg px-3 py-3 text-base font-medium text-[#FFF8E9]/85 transition-colors hover:bg-[#FFF8E9]/5 hover:text-[#FFF8E9]"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 pt-4 border-t border-[#FFF8E9]/10">
            <button
              type="button"
              onClick={handleOrder}
              data-analytics-event="button_click"
              data-analytics-label="Mobile Menu Order Now"
              className="flex w-full items-center justify-center rounded-lg bg-[#8F171F] px-5 py-3 text-sm font-semibold text-[#FFF8E9] transition-colors hover:bg-[#a61d26] cursor-pointer"
            >
              Order Now
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
