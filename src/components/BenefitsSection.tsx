import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Leaf,
  ShieldCheck,
  Utensils,
} from 'lucide-react';

const BENEFITS_BG_URL = '/assets/aistudio/2584f517-5d77-4696-b370-1f763e3bed15_cbf14b04.webp';
const SLIDE_INTERVAL_MS = 5000;

const BENEFIT_CARDS = [
  {
    number: '01',
    title: 'High Protein',
    subtitle: '70% High Protein label',
    description:
      'Prominently labeled 70% high protein on the front of the 1KG pouch as high-protein fitness food.',
    icon: Dumbbell,
  },
  {
    number: '02',
    title: 'Rich in Fiber',
    subtitle: 'Rich in Fiber & Protein',
    description:
      'Directly highlights its fiber and protein pairing on the packaging to complement an active daily meal routine.',
    icon: Leaf,
  },
  {
    number: '03',
    title: 'Energy & Strength',
    subtitle: 'Boost Energy & Strength',
    description:
      'Formulated around the packaging claim to boost energy and strength for fitness-focused everyday fuel.',
    icon: Flame,
  },
  {
    number: '04',
    title: 'Healthy Fat',
    subtitle: 'Provides Healthy Fat',
    description:
      'Displays the packaging claim that it provides healthy fat alongside protein and fiber in a dry flour format.',
    icon: ShieldCheck,
  },
] as const;

export function BenefitsSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [bgError, setBgError] = useState(false);

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % BENEFIT_CARDS.length);
  }, []);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + BENEFIT_CARDS.length) % BENEFIT_CARDS.length);
  }, []);

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(goNext, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isPaused, goNext, activeIndex]);

  const activeCard = BENEFIT_CARDS[activeIndex];
  const Icon = activeCard.icon;

  return (
    <section
      id="benefits"
      className="relative flex min-h-[540px] flex-col justify-between overflow-hidden bg-[#111111] py-16 sm:min-h-[600px] sm:py-24 lg:min-h-[660px]"
    >
      {/* Full-bleed background photography */}
      {!bgError && (
        <img
          src={BENEFITS_BG_URL}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setBgError(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
      )}

      {/* Measured contrast scrims: keep text legible while preserving the warm family photo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#111111]/88 via-[#111111]/55 to-[#111111]/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#111111]/55 via-transparent to-[#111111]/85"
      />

      <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between px-4 sm:px-6 lg:px-8">
        <div>
          <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-[#FFF8E9] drop-shadow-sm sm:text-4xl">
            Four Core Benefits
          </h2>

          {/* Single-card sliding showcase (5s per card) */}
          <div
            className="mt-8 max-w-md sm:mt-10"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onFocus={() => setIsPaused(true)}
            onBlur={() => setIsPaused(false)}
            aria-roledescription="carousel"
            aria-label="Four core benefits slideshow"
          >
            <article
              key={activeCard.title}
              aria-live="polite"
              className="animate-benefit-slide-in flex min-h-[250px] flex-col justify-between rounded-2xl bg-[#161312]/88 p-7 shadow-2xl backdrop-blur-md ring-1 ring-[#FFF8E9]/14 sm:p-8"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#12633E]/30 text-[#43b87d]">
                    <Icon className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
                  </div>
                  <span className="font-display text-xs font-semibold tabular-nums text-[#D5AA58]">
                    {activeCard.number} / 0{BENEFIT_CARDS.length}
                  </span>
                </div>

                <h3 className="mt-6 font-display text-2xl font-bold text-[#FFF8E9]">
                  {activeCard.title}
                </h3>
                <p className="mt-1 text-xs font-medium text-[#43b87d]">
                  {activeCard.subtitle}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#FFF8E9]/82 sm:text-base">
                  {activeCard.description}
                </p>
              </div>
            </article>

            {/* Controls & 5-second progress indicators */}
            <div className="mt-5 flex items-center justify-between gap-4">
              <div className="flex flex-1 items-center gap-2" role="tablist" aria-label="Select benefit slide">
                {BENEFIT_CARDS.map((card, index) => {
                  const isActive = index === activeIndex;
                  return (
                    <button
                      key={card.title}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`Show benefit ${index + 1}: ${card.title}`}
                      onClick={() => setActiveIndex(index)}
                      className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[#FFF8E9]/25 transition-opacity hover:bg-[#FFF8E9]/40 cursor-pointer"
                    >
                      {isActive && (
                        <span
                          key={`${activeIndex}-${isPaused}`}
                          className={`absolute inset-0 rounded-full bg-[#D5AA58] ${
                            isPaused ? '' : 'animate-benefit-progress'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous benefit"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#161312]/80 text-[#FFF8E9] backdrop-blur-sm ring-1 ring-[#FFF8E9]/15 transition-colors hover:bg-[#8F171F] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next benefit"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#161312]/80 text-[#FFF8E9] backdrop-blur-sm ring-1 ring-[#FFF8E9]/15 transition-colors hover:bg-[#8F171F] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Additional packaging highlight: Supports Appetite */}
        <div className="mt-12 flex flex-col gap-4 rounded-2xl bg-[#111111]/78 px-6 py-5 backdrop-blur-md ring-1 ring-[#12633E]/45 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4 sm:items-center">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#12633E]/30 text-[#43b87d]">
              <Utensils className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-[#FFF8E9]">
                Supports Appetite
              </h3>
              <p className="mt-0.5 text-sm text-[#FFF8E9]/82">
                Also listed on the product packaging as{' '}
                <span className="text-[#FFF8E9]">“Increases Appetite”</span> for convenient
                everyday nutrition planning.
              </p>
            </div>
          </div>
          <a
            href="#order"
            data-analytics-event="link_click"
            data-analytics-label="Benefits Place Order"
            className="text-sm font-semibold text-[#D5AA58] transition-colors hover:text-[#FFF8E9] whitespace-nowrap shrink-0"
          >
            Place an order →
          </a>
        </div>
      </div>
    </section>
  );
}
