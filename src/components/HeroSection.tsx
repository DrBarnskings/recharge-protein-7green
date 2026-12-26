import { useState } from 'react';
import { ArrowRight, Check, Package } from 'lucide-react';
import { formatNaira, PRODUCT } from '../data/product';

interface HeroSectionProps {
  onOrderClick: () => void;
}

export function HeroSection({ onOrderClick }: HeroSectionProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <section
      id="home"
      className="bg-geometric-dark relative overflow-hidden pt-8 pb-16 sm:pt-12 sm:pb-24 lg:pt-16 lg:pb-28"
    >
      {/* Subtle deep wine studio ambient glow anchored behind the product column */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-0 h-[560px] w-[560px] rounded-full bg-[#8F171F]/22 blur-[120px] lg:left-[6%]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-[420px] w-[420px] rounded-full bg-[#12633E]/12 blur-[120px]"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          {/* Left column: Original untouched product pouch presentation */}
          <div className="lg:col-span-6">
            <div className="relative mx-auto max-w-[480px] overflow-hidden rounded-2xl bg-[#161212] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)] ring-1 ring-[#FFF8E9]/10">
              {!imageError ? (
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#111111]">
                  <img
                    src={PRODUCT.imageUrl}
                    alt={PRODUCT.imageAlt}
                    referrerPolicy="no-referrer"
                    loading="eager"
                    onError={() => setImageError(true)}
                    className="h-full w-full object-cover object-center transition-transform duration-500 ease-out hover:scale-[1.02]"
                  />
                </div>
              ) : (
                <div className="flex aspect-[3/4] w-full flex-col items-center justify-center bg-gradient-to-br from-[#5D1018] via-[#8F171F] to-[#111111] p-8 text-center">
                  <Package className="mb-4 h-12 w-12 text-[#D5AA58]" aria-hidden="true" />
                  <p className="font-display text-2xl font-bold tracking-wide text-[#FFF8E9]">
                    {PRODUCT.brand}
                  </p>
                  <p className="mt-1 text-lg font-medium text-[#FFF8E9]/85">{PRODUCT.name}</p>
                  <p className="mt-3 text-sm text-[#D5AA58]">
                    {PRODUCT.packageSize} · {PRODUCT.proteinClaim}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right column: Product identity, pricing, packaging highlights & primary CTA */}
          <div className="lg:col-span-6">
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium tracking-[0.04em] text-[#D5AA58]">
              <span>{PRODUCT.brand}</span>
              <span aria-hidden="true" className="text-[#FFF8E9]/35">
                ·
              </span>
              <span className="text-[#FFF8E9]/75">{PRODUCT.category}</span>
            </p>

            <h1 className="mt-3 font-display text-[clamp(2.35rem,5vw,3.85rem)] font-bold leading-[1.06] tracking-[-0.025em] text-[#FFF8E9]">
              reCharge{' '}
              <span className="block text-[#FFF8E9]">PROTEIN Flour</span>
            </h1>

            <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-[#FFF8E9]/78 sm:text-lg">
              High-protein fitness fuel in a 1KG pack. Rich in fiber and protein, formulated to
              boost energy and strength, provide healthy fat, and support appetite.
            </p>

            {/* Primary price & package specification strip */}
            <div className="mt-8 flex flex-wrap items-baseline gap-x-6 gap-y-3 border-y border-[#FFF8E9]/12 py-5">
              <div>
                <p className="text-xs font-medium text-[#FFF8E9]/60">Price per pack</p>
                <p className="mt-0.5 font-display text-3xl font-bold tabular-nums text-[#FFF8E9] sm:text-4xl">
                  {formatNaira(PRODUCT.unitPrice)}
                </p>
              </div>

              <div aria-hidden="true" className="hidden h-9 w-px bg-[#FFF8E9]/15 sm:block" />

              <div className="flex items-center gap-6">
                <div>
                  <p className="text-xs font-medium text-[#FFF8E9]/60">Package size</p>
                  <p className="mt-0.5 font-display text-xl font-semibold tabular-nums text-[#FFF8E9]">
                    {PRODUCT.packageSize}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#FFF8E9]/60">Protein label</p>
                  <p className="mt-0.5 font-display text-xl font-semibold tabular-nums text-[#D5AA58]">
                    70% High Protein
                  </p>
                </div>
              </div>
            </div>

            {/* Clean unboxed highlights directly from the product pouch */}
            <ul className="mt-6 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {PRODUCT.highlights.map((highlight) => (
                <li
                  key={highlight}
                  className="flex items-center gap-2.5 text-sm font-medium text-[#FFF8E9]/90"
                >
                  <Check
                    className="h-4 w-4 shrink-0 text-[#43b87d]"
                    strokeWidth={2.5}
                    aria-hidden="true"
                  />
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>

            {/* Actions */}
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
              <button
                type="button"
                onClick={onOrderClick}
                data-analytics-event="button_click"
                data-analytics-label="Hero Order Now"
                data-analytics-product-id="recharge-protein-1kg"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#8F171F] px-8 text-base font-semibold text-[#FFF8E9] shadow-lg shadow-[#8F171F]/25 transition-all duration-150 hover:bg-[#a61d26] active:scale-[0.98] whitespace-nowrap cursor-pointer"
              >
                Order Now
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <a
                href="#details"
                data-analytics-event="link_click"
                data-analytics-label="Hero Product Details"
                className="inline-flex h-12 items-center justify-center rounded-lg border border-[#FFF8E9]/20 px-7 text-sm font-semibold text-[#FFF8E9] transition-colors duration-150 hover:border-[#D5AA58]/60 hover:bg-[#FFF8E9]/5 whitespace-nowrap"
              >
                Product Details
              </a>
            </div>

            <p className="mt-4 text-xs text-[#FFF8E9]/55">
              Order directly via WhatsApp · {PRODUCT.businessPhoneDisplay} · Delivery fee confirmed
              by location
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
