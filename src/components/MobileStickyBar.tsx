import { useEffect, useState } from 'react';
import { formatNaira, PRODUCT, sanitizeQuantity } from '../data/product';

interface MobileStickyBarProps {
  quantity: number;
  onOrderClick: () => void;
}

export function MobileStickyBar({ quantity, onOrderClick }: MobileStickyBarProps) {
  const [hideForOrderSection, setHideForOrderSection] = useState(false);

  useEffect(() => {
    const orderEl = document.getElementById('order');
    if (!orderEl || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        setHideForOrderSection(entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.15 }
    );

    observer.observe(orderEl);
    return () => observer.disconnect();
  }, []);

  if (hideForOrderSection) {
    return null;
  }

  const safeQty = sanitizeQuantity(quantity);
  const subtotal = safeQty * PRODUCT.unitPrice;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#FFF8E9]/14 bg-[#111111]/95 px-4 py-2.5 backdrop-blur-md md:hidden">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-display text-lg font-bold leading-tight tabular-nums text-[#FFF8E9]">
            {formatNaira(subtotal)}
          </p>
          <p className="truncate text-[11px] text-[#FFF8E9]/65 tabular-nums">
            {safeQty} × {PRODUCT.packageSize} · 70% High Protein
          </p>
        </div>

        <button
          type="button"
          onClick={onOrderClick}
          data-analytics-event="button_click"
          data-analytics-label="Sticky Bar Order Now"
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-[#8F171F] px-6 text-sm font-semibold text-[#FFF8E9] shadow-lg transition-colors duration-150 hover:bg-[#a61d26] active:scale-[0.98] whitespace-nowrap cursor-pointer"
        >
          Order Now
        </button>
      </div>
    </div>
  );
}
