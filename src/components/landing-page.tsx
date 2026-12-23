import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  ClipboardList,
  Handshake,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

import type { DashboardMetrics } from '@/src/lib/circulariq';
import type { AppRoute } from './site-chrome';

const HERO_IMAGE = '/src/assets/images/hero_packaging_facility_1798013578439.jpg';
const RESIN_IMAGE = '/src/assets/images/impact_resin_samples_1798013579179.jpg';

interface LandingPageProps {
  metrics: DashboardMetrics;
  recommendationsCount: number;
  onNavigate: (route: AppRoute, sectionId?: string) => void;
  onOpenDashboardTab: (tab: 'overview' | 'calculator' | 'data' | 'compliance') => void;
}

const STEPS = [
  {
    num: '01.',
    title: 'Log or import plastic use',
    text: 'Record PET bottles, HDPE tubs, LDPE shrink wrap, and multi-layer sachets manually or upload procurement CSV spreadsheets with row-by-row validation.',
  },
  {
    num: '02.',
    title: 'Monitor trends and EPR readiness',
    text: 'Track 12-month virgin versus recycled plastic mass, spot seasonal spikes, and keep Extended Producer Responsibility registrations and evidence organized.',
  },
  {
    num: '03.',
    title: 'Cut virgin plastic and export proof',
    text: 'Act on prioritised reduction recommendations calculated from your actual polymer mix, then download clean audit-ready CSV records for partners and regulators.',
  },
];

const AUDIENCE = [
  {
    group: 'SMEs & Corporates',
    detail: 'Food, beverage, cosmetics, and FMCG producers managing monthly packaging tonnage.',
  },
  {
    group: 'Retail Chains & Manufacturers',
    detail: 'Operations teams reducing secondary shrink wrap, crates, and single-use transit plastics.',
  },
  {
    group: 'Environmental & Compliance Officers',
    detail: 'Teams preparing annual EPR mass-balance returns and internal sustainability audits.',
  },
  {
    group: 'NGOs & Green Programmes',
    detail: 'Circular economy initiatives verifying measurable reductions in virgin resin volumes.',
  },
];

export function LandingPage({
  metrics,
  recommendationsCount,
  onNavigate,
  onOpenDashboardTab,
}: LandingPageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [resinImgFailed, setResinImgFailed] = useState(false);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);

  const maxMonthlyKg = Math.max(1, ...metrics.monthlySeries.map((m) => m.totalKg));
  const activeDatum =
    hoveredBarIndex !== null ? metrics.monthlySeries[hoveredBarIndex] : null;

  return (
    <main>
      {/* Hero Split */}
      <section className="mx-auto max-w-6xl px-4 pt-12 pb-12 sm:px-6 lg:pt-16 lg:pb-16">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-stretch lg:gap-12">
          <div className="flex flex-col justify-center">
            <p className="text-xs font-medium text-muted-foreground">
              Circular intelligence <span aria-hidden="true">·</span> Real results{' '}
              <span aria-hidden="true">·</span> African EPR context
            </p>
            <h1 className="mt-4 font-display text-[clamp(2.4rem,4.5vw,3.9rem)] leading-[1.04] font-extrabold tracking-tight text-foreground">
              Know your plastic footprint.{' '}
              <span className="text-primary">Then shrink it.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              CircularIQ gives businesses one reliable workspace to record plastic and packaging
              volumes, follow recycled content over time, check regulatory compliance, and turn
              material data into measurable action.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onOpenDashboardTab('overview')}
                className="cursor-pointer inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-primary-hover"
              >
                Open your dashboard
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onOpenDashboardTab('calculator')}
                className="cursor-pointer inline-flex h-11 items-center px-2 text-sm font-medium text-foreground underline underline-offset-4 transition-colors hover:text-primary whitespace-nowrap shrink-0"
              >
                Try the calculator
              </button>
            </div>
          </div>

          {/* Documentary Facility Photo */}
          <div className="overflow-hidden rounded-2xl border border-border bg-muted">
            {heroImgFailed ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center bg-secondary p-8 text-center">
                <BarChart3 className="size-10 text-primary" aria-hidden="true" />
                <p className="mt-3 font-display text-lg font-bold text-foreground">
                  Industrial Packaging Recovery
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Sorting, tracking, and reporting recycled PET and HDPE flows.
                </p>
              </div>
            ) : (
              <img
                src={HERO_IMAGE}
                alt="Workers sorting clear recycled PET bottle bales inside a sunlit recycling facility in Nairobi"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full min-h-[280px] w-full object-cover"
              />
            )}
          </div>
        </div>

        {/* Full-width Live Workspace Preview Band */}
        <div className="mt-10 rounded-2xl border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Live sample workspace <span aria-hidden="true">·</span> Last 12 months
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <p className="font-mono text-3xl font-semibold tabular-nums text-foreground sm:text-4xl">
                  {activeDatum
                    ? `${(activeDatum.totalKg / 1000).toFixed(1)} t`
                    : `${metrics.totalTonnes} t`}
                </p>
                <span className="text-sm text-muted-foreground">
                  {activeDatum
                    ? `${activeDatum.fullLabel} (${activeDatum.recycledKg.toLocaleString()} kg recycled)`
                    : 'total logged packaging volume'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
              {metrics.yoyDeltaPct !== null && (
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  {metrics.yoyDeltaPct <= 0 ? (
                    <TrendingDown className="size-3.5 text-primary" aria-hidden="true" />
                  ) : (
                    <TrendingUp className="size-3.5 text-clay" aria-hidden="true" />
                  )}
                  <span className="font-mono tabular-nums">
                    {metrics.yoyDeltaPct > 0 ? `+${metrics.yoyDeltaPct}%` : `${metrics.yoyDeltaPct}%`}
                  </span>{' '}
                  across 12 months
                </span>
              )}
              {metrics.spikeMonth && (
                <span className="font-medium text-clay">
                  {metrics.spikeMonth.label} volume spike flagged
                </span>
              )}
            </div>
          </div>

          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end">
            {/* Interactive 12-month preview chart */}
            <div>
              <div className="flex h-36 items-end gap-2 sm:gap-2.5">
                {metrics.monthlySeries.map((bar, i) => {
                  const pct = Math.max(6, (bar.totalKg / maxMonthlyKg) * 100);
                  const isHovered = hoveredBarIndex === i;
                  return (
                    <button
                      key={bar.month}
                      type="button"
                      onMouseEnter={() => setHoveredBarIndex(i)}
                      onMouseLeave={() => setHoveredBarIndex(null)}
                      onFocus={() => setHoveredBarIndex(i)}
                      onBlur={() => setHoveredBarIndex(null)}
                      onClick={() => onOpenDashboardTab('overview')}
                      aria-label={`${bar.fullLabel}: ${bar.totalKg.toLocaleString()} kg`}
                      className="cursor-pointer flex h-full flex-1 flex-col items-center justify-end gap-2 focus-visible:outline-offset-4"
                    >
                      <div className="flex w-full flex-1 items-end">
                        <div
                          className={`w-full rounded-t transition-opacity ${
                            bar.isSpike ? 'bg-clay' : 'bg-primary'
                          } ${isHovered ? 'opacity-100' : 'opacity-80 hover:opacity-100'}`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {bar.label.slice(0, 1)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Hover a month to inspect volume or click to open the full breakdown.</span>
                <span>
                  <span className="font-medium text-primary">Green</span> normal{' '}
                  <span aria-hidden="true">·</span>{' '}
                  <span className="font-medium text-clay">Clay</span> spike above average
                </span>
              </div>
            </div>

            {/* 3-metric inline summary strip with hairlines (no nested cards) */}
            <div className="grid grid-cols-3 divide-x divide-border border-t border-border pt-5 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
              <div className="pr-3">
                <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                  {metrics.avgRecycledPct}%
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Recycled content</p>
              </div>
              <div className="px-4">
                <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                  {metrics.compliancePct}%
                </p>
                <p className="mt-1 text-xs text-muted-foreground">EPR compliant</p>
              </div>
              <div className="pl-4">
                <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                  {recommendationsCount}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Active actions</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento Grid */}
      <section id="capabilities" className="border-y border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-primary">Core capabilities</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Everything needed to measure, report, and cut packaging waste
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <button
              type="button"
              onClick={() => onOpenDashboardTab('data')}
              className="cursor-pointer group rounded-2xl border border-border bg-background/60 p-7 text-left transition-colors hover:border-primary/40 hover:bg-secondary/40 md:col-span-2"
            >
              <ClipboardList className="size-6 text-primary" aria-hidden="true" />
              <h3 className="mt-5 font-display text-xl font-bold text-foreground">
                Collect plastic data in one place
              </h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                Enter monthly plastic use by polymer (PET, HDPE, LDPE, PP, Multi-layer) and
                packaging format, or upload existing procurement CSV spreadsheets with built-in
                error checking and a downloadable template.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                Try data intake
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenDashboardTab('overview')}
              className="cursor-pointer group rounded-2xl border border-border bg-background/60 p-7 text-left transition-colors hover:border-primary/40 hover:bg-secondary/40"
            >
              <BarChart3 className="size-6 text-primary" aria-hidden="true" />
              <h3 className="mt-5 font-display text-xl font-bold text-foreground">
                See the trend
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Live stacked charts separate virgin from recycled tonnage across 12 months, flagging
                sudden spikes and polymer hotspots automatically.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                View analytics
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenDashboardTab('compliance')}
              className="cursor-pointer group rounded-2xl border border-border bg-background/60 p-7 text-left transition-colors hover:border-primary/40 hover:bg-secondary/40"
            >
              <ShieldCheck className="size-6 text-primary" aria-hidden="true" />
              <h3 className="mt-5 font-display text-xl font-bold text-foreground">
                Stay EPR compliant
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Track NEMA registrations, mass-balance returns, labeling updates, and collector
                agreements across met, partly met, and open obligations.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                Open checklist
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenDashboardTab('compliance')}
              className="cursor-pointer group rounded-2xl border border-border bg-background/60 p-7 text-left transition-colors hover:border-primary/40 hover:bg-secondary/40 md:col-span-2"
            >
              <Handshake className="size-6 text-primary" aria-hidden="true" />
              <h3 className="mt-5 font-display text-xl font-bold text-foreground">
                Turn numbers into reduction actions and audit proof
              </h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                Receive ranked, data-backed recommendations—from replacing multi-layer sachets to
                lifting PCR resin share—plus one-click CSV audit exports ready for regulators,
                retail buyers, and green finance partners.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                Explore recommendations
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* How it works — Editorial Split with Resin Lab Photo */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center">
          <div>
            <p className="text-xs font-medium text-primary">How it works</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              From scattered spreadsheets to clear reductions
            </h2>

            <ol className="mt-8 divide-y divide-border border-t border-b border-border">
              {STEPS.map((item) => (
                <li key={item.num} className="py-6">
                  <div className="flex items-baseline gap-4">
                    <span className="font-mono text-sm font-medium tabular-nums text-primary shrink-0">
                      {item.num}
                    </span>
                    <div>
                      <h3 className="font-display text-lg font-bold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                        {item.text}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-muted">
            {resinImgFailed ? (
              <div className="flex aspect-[4/3] flex-col items-center justify-center bg-sand-surface p-8 text-center">
                <ShieldCheck className="size-10 text-primary" aria-hidden="true" />
                <p className="mt-3 font-display text-lg font-bold text-foreground">
                  Recycled Polymer Verification
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Separate PCR flakes from virgin resin inputs accurately.
                </p>
              </div>
            ) : (
              <img
                src={RESIN_IMAGE}
                alt="Sorted recycled plastic flakes beside clear post-consumer recycled PET pellets in glass dishes"
                referrerPolicy="no-referrer"
                onError={() => setResinImgFailed(true)}
                className="aspect-[4/3] w-full object-cover"
              />
            )}
          </div>
        </div>
      </section>

      {/* Audience Section */}
      <section id="who-it-serves" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-20">
        <div className="border-t border-border pt-14">
          <p className="text-xs font-medium text-primary">Built for</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Teams accountable for packaging impact
          </h2>

          <ul className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {AUDIENCE.map((a) => (
              <li
                key={a.group}
                className="flex items-start gap-3.5 border-b border-border pb-6"
              >
                <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <h3 className="font-display text-base font-bold text-foreground">
                    {a.group}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {a.detail}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-border bg-secondary p-8 sm:flex-row sm:items-center sm:p-10">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-secondary-foreground sm:text-3xl">
              Ready to baseline your packaging footprint?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-secondary-foreground/80 sm:text-base">
              Test the interactive workspace now with sample Kenyan packaging data—or clear and
              upload your own CSV spreadsheet in seconds.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenDashboardTab('overview')}
            className="cursor-pointer inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground whitespace-nowrap transition-colors hover:bg-primary-hover"
          >
            Launch workspace
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </main>
  );
}
