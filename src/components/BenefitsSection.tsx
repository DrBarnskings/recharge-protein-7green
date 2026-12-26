import { Dumbbell, Flame, Leaf, ShieldCheck, Utensils } from 'lucide-react';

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
  return (
    <section id="benefits" className="bg-geometric-dark py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-[#FFF8E9] sm:text-4xl">
            Four Core Benefits
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFIT_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.title}
                className="group flex flex-col rounded-2xl bg-[#181615] p-6 ring-1 ring-[#FFF8E9]/8 transition-all duration-200 hover:-translate-y-0.5 hover:ring-[#12633E]/70"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#12633E]/20 text-[#43b87d] transition-colors duration-200 group-hover:bg-[#12633E] group-hover:text-[#FFF8E9]">
                    <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                  </div>
                  <span className="font-display text-xs font-semibold tabular-nums text-[#D5AA58]/80">
                    {card.number}
                  </span>
                </div>

                <h3 className="mt-6 font-display text-xl font-bold text-[#FFF8E9]">
                  {card.title}
                </h3>
                <p className="mt-1 text-xs font-medium text-[#43b87d]">{card.subtitle}</p>
                <p className="mt-3 text-sm leading-relaxed text-[#FFF8E9]/70">
                  {card.description}
                </p>
              </article>
            );
          })}
        </div>

        {/* Additional packaging highlight: Supports Appetite */}
        <div className="mt-8 flex flex-col gap-4 rounded-2xl bg-[#12633E]/12 px-6 py-5 ring-1 ring-[#12633E]/35 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4 sm:items-center">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#12633E]/25 text-[#43b87d]">
              <Utensils className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-[#FFF8E9]">
                Supports Appetite
              </h3>
              <p className="mt-0.5 text-sm text-[#FFF8E9]/75">
                Also listed on the product packaging as <span className="text-[#FFF8E9]">“Increases Appetite”</span> for convenient everyday nutrition planning.
              </p>
            </div>
          </div>
          <a
            href="#order"
            className="text-sm font-semibold text-[#D5AA58] transition-colors hover:text-[#FFF8E9] whitespace-nowrap shrink-0"
          >
            Place an order →
          </a>
        </div>
      </div>
    </section>
  );
}
