import { useState } from 'react';
import { MessageCircle, Package, Phone } from 'lucide-react';
import {
  buildGeneralWhatsAppUrl,
  formatNaira,
  PRODUCT,
} from '../data/product';

interface ContactFooterSectionProps {
  onOrderClick: () => void;
}

const ORDER_STEPS = [
  {
    step: '01',
    title: 'Enter your details',
    description:
      'Choose how many 1KG packs you need and fill in your delivery address, state, and city.',
  },
  {
    step: '02',
    title: 'Send via WhatsApp',
    description:
      'Tap Place My Order to generate your prefilled order message for 08033746034 on WhatsApp.',
  },
  {
    step: '03',
    title: 'Confirm fee & delivery',
    description:
      'Seven Greens confirms your exact delivery fee, payment details, and dispatch arrangements directly with you.',
  },
] as const;

export function ContactFooterSection({ onOrderClick }: ContactFooterSectionProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <>
      <section id="contact" className="bg-geometric-dark py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
            {/* Left column: How ordering works & official contact */}
            <div className="lg:col-span-7">
              <p className="text-xs font-medium tracking-[0.06em] text-[#D5AA58]">
                Ordering & Support
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.02em] text-[#FFF8E9] sm:text-4xl">
                Official {PRODUCT.brand} direct support.
              </h2>
              <p className="mt-3 max-w-[54ch] text-base leading-relaxed text-[#FFF8E9]/72">
                Orders are processed directly with the business contact printed on the{' '}
                {PRODUCT.shortName} pouch. Follow these three simple steps to complete your
                purchase.
              </p>

              {/* 3-step ordering instructions */}
              <ol className="mt-8 space-y-5 border-y border-[#FFF8E9]/10 py-7">
                {ORDER_STEPS.map((item) => (
                  <li key={item.step} className="flex gap-4">
                    <span className="font-display text-sm font-bold tabular-nums text-[#D5AA58] pt-0.5">
                      {item.step}.
                    </span>
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#FFF8E9]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-[#FFF8E9]/68">
                        {item.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              {/* Direct contact actions */}
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                <a
                  href={buildGeneralWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-analytics-event="link_click"
                  data-analytics-label="Contact Chat on WhatsApp"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#12633E] px-6 text-sm font-semibold text-[#FFF8E9] transition-colors duration-150 hover:bg-[#167a4c] whitespace-nowrap"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Chat on WhatsApp
                </a>

                <a
                  href={`tel:${PRODUCT.businessPhoneTel}`}
                  data-analytics-event="link_click"
                  data-analytics-label="Contact Call Phone"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-[#FFF8E9]/20 px-6 text-sm font-semibold tabular-nums text-[#FFF8E9] transition-colors duration-150 hover:border-[#D5AA58]/60 hover:bg-[#FFF8E9]/5 whitespace-nowrap"
                >
                  <Phone className="h-4 w-4 text-[#D5AA58]" aria-hidden="true" />
                  {PRODUCT.businessPhoneDisplay}
                </a>
              </div>
            </div>

            {/* Right column: Official packaging reference */}
            <div className="lg:col-span-5">
              <div className="mx-auto max-w-sm overflow-hidden rounded-2xl bg-[#181615] p-5 ring-1 ring-[#FFF8E9]/10">
                <div className="overflow-hidden rounded-xl bg-[#111111]">
                  {!imgError ? (
                    <div className="aspect-[3/4] w-full overflow-hidden">
                      <img
                        src={PRODUCT.imageUrl}
                        alt={PRODUCT.imageAlt}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={() => setImgError(true)}
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                  ) : (
                    <div className="flex aspect-[3/4] w-full flex-col items-center justify-center bg-[#5D1018] p-6 text-center">
                      <Package className="mb-3 h-10 w-10 text-[#D5AA58]" aria-hidden="true" />
                      <p className="font-display text-lg font-bold text-[#FFF8E9]">
                        {PRODUCT.brand}
                      </p>
                      <p className="text-sm text-[#FFF8E9]/80">{PRODUCT.name}</p>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-display text-sm font-bold text-[#FFF8E9]">
                      {PRODUCT.shortName}
                    </p>
                    <p className="text-xs text-[#FFF8E9]/62 tabular-nums">
                      {PRODUCT.packageSize} · {formatNaira(PRODUCT.unitPrice)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOrderClick}
                    data-analytics-event="button_click"
                    data-analytics-label="Contact Card Order Now"
                    className="rounded-lg bg-[#8F171F] px-4 py-2 text-xs font-semibold text-[#FFF8E9] transition-colors hover:bg-[#a61d26] whitespace-nowrap cursor-pointer"
                  >
                    Order Now
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet minimal footer */}
      <footer className="border-t border-[#FFF8E9]/10 bg-[#0d0d0d] pb-24 pt-10 md:pb-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div>
            <p className="font-display text-base font-bold tracking-[0.06em] text-[#FFF8E9]">
              {PRODUCT.brand}
            </p>
            <p className="mt-1 text-xs text-[#FFF8E9]/55">
              {PRODUCT.shortName} · {PRODUCT.packageSize} · Official WhatsApp:{' '}
              <span className="tabular-nums">{PRODUCT.businessPhoneDisplay}</span>
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#FFF8E9]/68"
          >
            <a href="#home" className="transition-colors hover:text-[#FFF8E9]">
              Home
            </a>
            <a href="#details" className="transition-colors hover:text-[#FFF8E9]">
              Product Details
            </a>
            <a href="#benefits" className="transition-colors hover:text-[#FFF8E9]">
              Benefits
            </a>
            <a href="#order" className="transition-colors hover:text-[#FFF8E9]">
              Order
            </a>
            <a href="#contact" className="transition-colors hover:text-[#FFF8E9]">
              Contact
            </a>
          </nav>
        </div>

        <div className="mx-auto mt-8 max-w-6xl border-t border-[#FFF8E9]/8 px-4 pt-6 sm:px-6 lg:px-8">
          <p className="text-xs text-[#FFF8E9]/45">
            © {new Date().getFullYear()} {PRODUCT.brand}. All product details displayed match the
            supplied packaging.
          </p>
        </div>
      </footer>
    </>
  );
}
