import { formatNaira, PRODUCT } from '../data/product';

interface ProductDetailsSectionProps {
  onOrderClick: () => void;
}

const SPECS = [
  {
    label: 'Protein label',
    value: '70%',
    note: 'High protein as shown on the pouch',
  },
  {
    label: 'Package size',
    value: PRODUCT.packageSize,
    note: 'Resealable stand-up fitness pouch',
  },
  {
    label: 'Unit price',
    value: formatNaira(PRODUCT.unitPrice),
    note: 'Per 1KG pack before delivery fee',
  },
  {
    label: 'Format',
    value: 'Dry',
    note: 'Labeled Dry & Healthy on packaging',
  },
] as const;

export function ProductDetailsSection({ onOrderClick }: ProductDetailsSectionProps) {
  return (
    <section
      id="details"
      className="bg-geometric-wine relative border-y border-[#FFF8E9]/10 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.06em] text-[#D5AA58]">
              Product Details · {PRODUCT.brand}
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.02em] text-[#FFF8E9] sm:text-4xl">
              Organically Processed Nutrients
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#FFF8E9]/82">
              Fuel your day with a full 1KG pack of{' '}
              <span className="font-semibold text-[#FFF8E9]">{PRODUCT.shortName}</span>—70%
              high-protein fitness food built to boost energy and strength, provide healthy fat
              and fiber, and support your appetite. Stock up today at{' '}
              {formatNaira(PRODUCT.unitPrice)} per pack and order directly on WhatsApp in seconds.
            </p>
          </div>

          <button
            type="button"
            onClick={onOrderClick}
            data-analytics-event="button_click"
            data-analytics-label="Details Order 1KG"
            data-analytics-product-id="recharge-protein-1kg"
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-[#FFF8E9] px-6 text-sm font-semibold text-[#5D1018] transition-colors duration-150 hover:bg-[#f2e8d2] whitespace-nowrap self-start md:self-auto cursor-pointer"
          >
            Order 1KG — {formatNaira(PRODUCT.unitPrice)}
          </button>
        </div>

        {/* Hairline-divided specification grid */}
        <div className="mt-12 grid grid-cols-1 gap-px overflow-hidden rounded-xl bg-[#FFF8E9]/15 sm:grid-cols-2 lg:grid-cols-4">
          {SPECS.map((spec) => (
            <div key={spec.label} className="bg-[#4b0c13]/85 p-6 sm:p-7">
              <p className="text-xs font-medium text-[#D5AA58]">{spec.label}</p>
              <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#FFF8E9]">
                {spec.value}
              </p>
              <p className="mt-2 text-sm leading-snug text-[#FFF8E9]/72">{spec.note}</p>
            </div>
          ))}
        </div>

        {/* Straightforward multi-pack pricing guide matching prompt examples */}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#FFF8E9]/15 pt-6 text-sm text-[#FFF8E9]/80">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 tabular-nums">
            <span>
              1 pack: <strong className="text-[#FFF8E9]">{formatNaira(15000)}</strong>
            </span>
            <span aria-hidden="true" className="hidden text-[#FFF8E9]/30 sm:inline">
              ·
            </span>
            <span>
              2 packs: <strong className="text-[#FFF8E9]">{formatNaira(30000)}</strong>
            </span>
            <span aria-hidden="true" className="hidden text-[#FFF8E9]/30 sm:inline">
              ·
            </span>
            <span>
              3 packs: <strong className="text-[#FFF8E9]">{formatNaira(45000)}</strong>
            </span>
          </div>
          <p className="text-xs text-[#FFF8E9]/65">
            Category: {PRODUCT.category} · Packaging label: Best Seller
          </p>
        </div>
      </div>
    </section>
  );
}
