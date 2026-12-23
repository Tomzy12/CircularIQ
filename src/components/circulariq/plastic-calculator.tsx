import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';

import {
  PACKAGING_PRESETS,
  POLYMER_FACTORS,
  SCENARIO_TEMPLATES,
  TRACKING_PERIODS,
  buildEntriesFromCalculator,
  calculateFootprint,
  getTrackingPeriodConfig,
  scaleMonthlyUnitsToPeriod,
  type CalculatorLineItem,
  type ItemPreset,
  type TrackingPeriod,
} from '@/src/lib/calculator';
import {
  PACKAGING_CATEGORIES,
  POLYMERS,
  type PackagingCategory,
  type PlasticEntry,
  type PolymerType,
  type Subsidiary,
} from '@/src/lib/circulariq';

interface PlasticCalculatorProps {
  companyId?: string;
  currency?: string;
  defaultEprRate?: number;
  subsidiaries?: Subsidiary[];
  defaultSubsidiaryId?: string;
  assignedSubsidiaryId?: string | null;
  canSendToTracker?: boolean;
  onSendToTracker: (entries: Array<Omit<PlasticEntry, 'id'>>) => void;
}

function readStoredPeriod(companyId: string): TrackingPeriod {
  try {
    const raw = window.localStorage.getItem(`circulariq.calcPeriod.${companyId}`);
    if (raw && TRACKING_PERIODS.some((p) => p.id === raw)) {
      return raw as TrackingPeriod;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'month';
}

function createInitialItems(period: TrackingPeriod): CalculatorLineItem[] {
  return SCENARIO_TEMPLATES[0].items.map((item, idx) => ({
    ...item,
    unitsPerMonth: scaleMonthlyUnitsToPeriod(item.unitsPerMonth, period),
    id: `calc-init-${idx}`,
  }));
}

export function PlasticCalculator({
  companyId = 'default',
  currency = 'KES',
  defaultEprRate = 5,
  subsidiaries = [],
  defaultSubsidiaryId = '',
  assignedSubsidiaryId = null,
  canSendToTracker = true,
  onSendToTracker,
}: PlasticCalculatorProps) {
  const [trackingPeriod, setTrackingPeriod] = useState<TrackingPeriod>(() =>
    readStoredPeriod(companyId),
  );
  const [items, setItems] = useState<CalculatorLineItem[]>(() =>
    createInitialItems(readStoredPeriod(companyId)),
  );
  const [eprRateKes, setEprRateKes] = useState(defaultEprRate);
  const [targetMonth, setTargetMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const fallbackSubId =
    assignedSubsidiaryId && subsidiaries.some((s) => s.id === assignedSubsidiaryId)
      ? assignedSubsidiaryId
      : defaultSubsidiaryId && subsidiaries.some((s) => s.id === defaultSubsidiaryId)
        ? defaultSubsidiaryId
        : subsidiaries.find((s) => s.isHeadquarters)?.id ?? subsidiaries[0]?.id ?? '';
  const [selectedSubId, setSelectedSubId] = useState<string>(fallbackSubId);
  const effectiveSubId = assignedSubsidiaryId || selectedSubId || fallbackSubId;
  const periodCfg = getTrackingPeriodConfig(trackingPeriod);

  // What-if reduction simulator controls
  const [lightweightPct, setLightweightPct] = useState(10);
  const [extraRecycledPts, setExtraRecycledPts] = useState(15);

  const [sendFeedback, setSendFeedback] = useState<string | null>(null);
  const [activeScenarioId, setActiveScenarioId] = useState<string>('beverage');

  const summary = useMemo(
    () =>
      calculateFootprint(
        items,
        eprRateKes,
        lightweightPct,
        extraRecycledPts,
        trackingPeriod,
      ),
    [items, eprRateKes, lightweightPct, extraRecycledPts, trackingPeriod],
  );

  function handlePeriodChange(nextPeriod: TrackingPeriod) {
    setTrackingPeriod(nextPeriod);
    setSendFeedback(null);
    try {
      window.localStorage.setItem(`circulariq.calcPeriod.${companyId}`, nextPeriod);
    } catch {
      // Ignore storage write errors
    }
  }

  function loadScenario(scenarioId: string) {
    const scenario = SCENARIO_TEMPLATES.find((s) => s.id === scenarioId);
    if (!scenario) return;
    setActiveScenarioId(scenarioId);
    setItems(
      scenario.items.map((item, idx) => ({
        ...item,
        unitsPerMonth: scaleMonthlyUnitsToPeriod(item.unitsPerMonth, trackingPeriod),
        id: `calc-${scenarioId}-${Date.now()}-${idx}`,
      })),
    );
    setSendFeedback(null);
  }

  function addPresetItem(preset: ItemPreset) {
    setActiveScenarioId('custom');
    setItems((prev) => [
      ...prev,
      {
        id: `calc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: preset.label,
        material: preset.material,
        category: preset.category,
        unitsPerMonth: scaleMonthlyUnitsToPeriod(preset.defaultUnits, trackingPeriod),
        gramsPerUnit: preset.gramsPerUnit,
        recycledPct: preset.defaultRecycledPct,
      },
    ]);
    setSendFeedback(null);
  }

  function addBlankItem() {
    setActiveScenarioId('custom');
    setItems((prev) => [
      ...prev,
      {
        id: `calc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: 'Custom packaging item',
        material: 'PET',
        category: 'Bottles & Jars',
        unitsPerMonth: scaleMonthlyUnitsToPeriod(10000, trackingPeriod),
        gramsPerUnit: 20,
        recycledPct: 0,
      },
    ]);
    setSendFeedback(null);
  }

  function updateItem(id: string, patch: Partial<Omit<CalculatorLineItem, 'id'>>) {
    setActiveScenarioId('custom');
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    setSendFeedback(null);
  }

  function removeItem(id: string) {
    setActiveScenarioId('custom');
    setItems((prev) => prev.filter((item) => item.id !== id));
    setSendFeedback(null);
  }

  function handleSendToTracker(useSimulation: boolean) {
    if (!canSendToTracker) return;
    const newEntries = buildEntriesFromCalculator(
      items,
      targetMonth,
      useSimulation,
      lightweightPct,
      extraRecycledPts,
      trackingPeriod,
    );
    if (newEntries.length === 0) return;
    const effectiveSub =
      effectiveSubId && subsidiaries.some((s) => s.id === effectiveSubId)
        ? subsidiaries.find((s) => s.id === effectiveSubId)
        : undefined;
    const taggedEntries = effectiveSub
      ? newEntries.map((entry) => ({ ...entry, subsidiaryId: effectiveSub.id }))
      : newEntries;
    onSendToTracker(taggedEntries);
    const cadenceNote = trackingPeriod === 'month' ? '' : ' as monthly averages';
    setSendFeedback(
      `Added ${taggedEntries.length} ${useSimulation ? 'simulated' : 'baseline'} line item${
        taggedEntries.length === 1 ? '' : 's'
      }${cadenceNote} to ${targetMonth}${effectiveSub ? ` (${effectiveSub.name})` : ''} in your footprint tracker.`,
    );
  }

  const virginSharePct = summary.annualKg > 0 ? 100 - summary.weightedRecycledPct : 0;

  return (
    <div className="space-y-8">
      {/* Intro & Scenario Quick Load */}
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2">
            <Calculator className="size-5 text-primary" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold text-foreground">
              Plastic footprint calculator
            </h2>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Don&apos;t have total weights yet? Estimate your packaging footprint by day, week,
            month, quarter, half-year, or year straight from unit counts and per-item gram weights,
            then test reduction scenarios before logging them to your tracker.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1">
          {SCENARIO_TEMPLATES.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              onClick={() => loadScenario(scenario.id)}
              title={scenario.summary}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeScenarioId === scenario.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {scenario.name}
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-start">
        {/* Left Column: Packaging Line Items */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-foreground">
                  Packaging line items
                </h3>
                <p className="text-xs text-muted-foreground">
                  Adjust volume ({periodCfg.label.toLowerCase()}), weight per unit (grams), and
                  recycled resin percentage.
                </p>
              </div>
              <div className="flex flex-wrap items-end gap-2.5">
                <label className="block text-[11px] font-medium text-muted-foreground">
                  Tracking period
                  <select
                    aria-label="Tracking period"
                    value={trackingPeriod}
                    onChange={(e) => handlePeriodChange(e.target.value as TrackingPeriod)}
                    className="mt-1 block h-9 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground"
                  >
                    {TRACKING_PERIODS.map((period) => (
                      <option key={period.id} value={period.id}>
                        {period.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={addBlankItem}
                  className="cursor-pointer inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-primary-hover"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Add custom item
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-border bg-background/60 p-8 text-center">
                <p className="font-display text-base font-bold text-foreground">
                  No packaging items yet
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pick a quick preset below or add a custom item to calculate your plastic footprint.
                </p>
              </div>
            ) : (
              <div className="mt-5 divide-y divide-border border-t border-border">
                {items.map((item) => {
                  const periodKg = (item.unitsPerMonth * item.gramsPerUnit) / 1000;
                  const annualTonnes = (periodKg * periodCfg.periodsPerYear) / 1000;
                  const factor = POLYMER_FACTORS[item.material];
                  return (
                    <div key={item.id} className="py-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-[200px] flex-1">
                          <label className="sr-only" htmlFor={`label-${item.id}`}>
                            Packaging description
                          </label>
                          <input
                            id={`label-${item.id}`}
                            type="text"
                            value={item.label}
                            onChange={(e) => updateItem(item.id, { label: e.target.value })}
                            className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 font-display text-base font-bold text-foreground transition-colors hover:border-border focus:border-primary focus:bg-background"
                          />
                          <p className="mt-0.5 px-1.5 text-xs text-muted-foreground">
                            {factor.recyclabilityNote}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <p className="font-mono text-sm font-semibold tabular-nums text-foreground">
                              {Math.round(periodKg).toLocaleString()} kg/{periodCfg.shortUnit}
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                              {annualTonnes.toFixed(2)} t/yr
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label={`Remove ${item.label}`}
                            className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive-surface hover:text-destructive"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <label className="block text-xs font-medium text-muted-foreground">
                          Polymer
                          <select
                            value={item.material}
                            onChange={(e) =>
                              updateItem(item.id, { material: e.target.value as PolymerType })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground"
                          >
                            {POLYMERS.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block text-xs font-medium text-muted-foreground">
                          Format
                          <select
                            value={item.category}
                            onChange={(e) =>
                              updateItem(item.id, {
                                category: e.target.value as PackagingCategory,
                              })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                          >
                            {PACKAGING_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block text-xs font-medium text-muted-foreground">
                          {periodCfg.inputLabel}
                          <input
                            type="number"
                            min="0"
                            step={trackingPeriod === 'day' ? '10' : '100'}
                            value={item.unitsPerMonth}
                            onChange={(e) =>
                              updateItem(item.id, {
                                unitsPerMonth: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2.5 font-mono text-xs tabular-nums text-foreground"
                          />
                        </label>

                        <label className="block text-xs font-medium text-muted-foreground">
                          Weight (g / unit)
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={item.gramsPerUnit}
                            onChange={(e) =>
                              updateItem(item.id, {
                                gramsPerUnit: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2.5 font-mono text-xs tabular-nums text-foreground"
                          />
                        </label>

                        <label className="block text-xs font-medium text-muted-foreground">
                          Recycled (%)
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={item.recycledPct}
                            onChange={(e) =>
                              updateItem(item.id, {
                                recycledPct: Math.min(
                                  100,
                                  Math.max(0, Number(e.target.value) || 0),
                                ),
                              })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2.5 font-mono text-xs tabular-nums text-foreground"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Quick-Add Common Presets */}
          <section className="rounded-2xl border border-border bg-card p-6">
            <h3 className="font-display text-base font-bold text-foreground">
              Add a common packaging preset
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Uses typical East African beverage, FMCG, and warehouse packaging weights.
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {PACKAGING_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => addPresetItem(preset)}
                  className="cursor-pointer flex items-center justify-between gap-3 rounded-lg border border-border bg-background/60 px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-secondary/50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">{preset.label}</p>
                    <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {preset.material} · {preset.gramsPerUnit}g/unit
                    </p>
                  </div>
                  <Plus className="size-4 shrink-0 text-primary" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Live Footprint Summary, Simulator & Log Action */}
        <aside className="space-y-6 lg:sticky lg:top-24">
          <section className="rounded-2xl border border-border bg-card p-6">
            <p className="text-xs font-medium text-muted-foreground">Estimated annual footprint</p>
            <p className="mt-1 font-mono text-4xl font-semibold tabular-nums text-foreground">
              {summary.annualTonnes}{' '}
              <span className="font-sans text-lg font-normal text-muted-foreground">
                tonnes/yr
              </span>
            </p>
            <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
              {Math.round(summary.periodKg).toLocaleString()} kg/{periodCfg.shortUnit} · ≈{' '}
              {summary.equivalent500mlBottlesPerPeriod.toLocaleString()} standard 500ml bottles/
              {periodCfg.shortUnit}
            </p>

            {/* Virgin vs Recycled Proportion Bar */}
            <div className="mt-6">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-foreground">
                  Virgin <span className="font-mono tabular-nums">{virginSharePct}%</span>
                </span>
                <span className="text-primary">
                  Recycled (PCR){' '}
                  <span className="font-mono tabular-nums">{summary.weightedRecycledPct}%</span>
                </span>
              </div>
              <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all duration-200"
                  style={{ width: `${virginSharePct}%` }}
                />
                <div
                  className="h-full bg-sand transition-all duration-200"
                  style={{ width: `${summary.weightedRecycledPct}%` }}
                />
              </div>
            </div>

            {/* Key Screening Outputs */}
            <dl className="mt-6 divide-y divide-border border-t border-border text-sm">
              <div className="flex items-baseline justify-between py-3">
                <dt className="text-muted-foreground">Embodied CO₂e (est.)</dt>
                <dd className="font-mono font-semibold tabular-nums text-foreground">
                  {summary.annualCo2eTonnes} tCO₂e/yr
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-3">
                <dt className="text-muted-foreground">Annual virgin resin</dt>
                <dd className="font-mono font-semibold tabular-nums text-foreground">
                  {Math.round(summary.monthlyVirginKg * 12).toLocaleString()} kg
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <dt className="text-muted-foreground">Est. annual EPR fee</dt>
                  <label className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    Rate ({currency}/kg):
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={eprRateKes}
                      onChange={(e) => setEprRateKes(Math.max(0, Number(e.target.value) || 0))}
                      className="h-6 w-14 rounded border border-border bg-background px-1.5 font-mono text-[11px] tabular-nums text-foreground"
                    />
                  </label>
                </div>
                <dd className="font-mono font-semibold tabular-nums text-foreground">
                  {currency} {summary.annualEprFeeKes.toLocaleString()}
                </dd>
              </div>
            </dl>
          </section>

          {/* What-If Reduction Simulator */}
          <section className="rounded-2xl border border-border bg-secondary p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-secondary-foreground">
                Reduction scenario simulator
              </h3>
              {(lightweightPct !== 0 || extraRecycledPts !== 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setLightweightPct(0);
                    setExtraRecycledPts(0);
                  }}
                  aria-label="Reset scenario sliders"
                  className="cursor-pointer inline-flex items-center gap-1 text-xs font-medium text-secondary-foreground/80 hover:text-secondary-foreground"
                >
                  <RotateCcw className="size-3" />
                  Zero
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-secondary-foreground/80">
              Preview annual savings if you lightweight packaging or raise PCR resin content.
            </p>

            <div className="mt-5 space-y-4">
              <label className="block">
                <div className="flex justify-between text-xs font-medium text-secondary-foreground">
                  <span>Lightweight packaging</span>
                  <span className="font-mono tabular-nums">-{lightweightPct}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="40"
                  step="1"
                  value={lightweightPct}
                  onChange={(e) => setLightweightPct(Number(e.target.value))}
                  className="mt-1.5 w-full accent-primary"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs font-medium text-secondary-foreground">
                  <span>Boost recycled (PCR) share</span>
                  <span className="font-mono tabular-nums">+{extraRecycledPts} pts</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="50"
                  step="5"
                  value={extraRecycledPts}
                  onChange={(e) => setExtraRecycledPts(Number(e.target.value))}
                  className="mt-1.5 w-full accent-primary"
                />
              </label>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-secondary-foreground/15 pt-4 text-xs">
              <div>
                <p className="text-secondary-foreground/75">Virgin plastic avoided</p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-secondary-foreground">
                  {summary.simVirginKgSaved.toLocaleString()} kg/yr
                </p>
              </div>
              <div>
                <p className="text-secondary-foreground/75">CO₂e avoided</p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-secondary-foreground">
                  {summary.simCo2eAvoidedTonnes} t/yr
                </p>
              </div>
              <div>
                <p className="text-secondary-foreground/75">New PCR average</p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-secondary-foreground">
                  {summary.simNewRecycledPct}%
                </p>
              </div>
              <div>
                <p className="text-secondary-foreground/75">EPR fee saved</p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-secondary-foreground">
                  {currency} {summary.simFeeSavedKes.toLocaleString()}
                </p>
              </div>
            </div>
          </section>

          {/* Send to Tracker Action */}
          <section className="rounded-2xl border border-border bg-card p-6 space-y-3.5">
            <label className="block text-xs font-medium text-muted-foreground">
              Log calculated items to month
              <input
                type="month"
                value={targetMonth}
                onChange={(e) => setTargetMonth(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
              />
            </label>
            {trackingPeriod !== 'month' && (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {periodCfg.conversionHint}
              </p>
            )}

            {subsidiaries.length > 0 && (
              <label className="block text-xs font-medium text-muted-foreground">
                Target subsidiary / branch
                <select
                  value={effectiveSubId}
                  onChange={(e) => setSelectedSubId(e.target.value)}
                  disabled={Boolean(assignedSubsidiaryId) || !canSendToTracker}
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {subsidiaries
                    .filter((sub) => !assignedSubsidiaryId || sub.id === assignedSubsidiaryId)
                    .map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} — {sub.town}
                      </option>
                    ))}
                </select>
              </label>
            )}

            {canSendToTracker ? (
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  disabled={items.length === 0 || summary.monthlyKg <= 0}
                  onClick={() => handleSendToTracker(false)}
                  className="cursor-pointer inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Add baseline to tracker
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={items.length === 0 || summary.monthlyKg <= 0}
                  onClick={() => handleSendToTracker(true)}
                  className="cursor-pointer inline-flex h-10 w-full items-center justify-center rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Add simulated scenario (-{lightweightPct}% / +{extraRecycledPts} pts PCR)
                </button>
              </div>
            ) : (
              <p className="mt-4 rounded-lg border border-border bg-background/70 px-3 py-2.5 text-xs text-muted-foreground">
                Read-only Viewer access — you can model scenarios here, but an Owner, Admin, or
                Contributor must log entries to the tracker.
              </p>
            )}

            {sendFeedback && (
              <p
                role="status"
                className="mt-3 flex items-start gap-1.5 text-xs font-medium text-primary"
              >
                <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>{sendFeedback}</span>
              </p>
            )}

            <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
              CO₂e factors are screening-level cradle-to-gate polymer averages (kg CO₂e/kg resin).
              Replace the illustrative EPR rate with your registered PRO tariff schedule.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
