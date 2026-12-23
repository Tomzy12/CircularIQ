import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Check,
  ClipboardEdit,
  FileDown,
  LayoutGrid,
  Leaf,
  Save,
  ShieldCheck,
  Users,
} from 'lucide-react';

import type { CompanyProfile } from '@/src/lib/company';
import { calculateEsgSummary, type EsgSocialProfile } from '@/src/lib/esg';
import { mapEsgToFrameworks, type FrameworkId } from '@/src/lib/esg-frameworks';
import type { ComplianceItem, DashboardMetrics, PlasticEntry } from '@/src/lib/circulariq';

interface EsgSnapshotProps {
  company: CompanyProfile;
  entries: PlasticEntry[];
  metrics: DashboardMetrics;
  compliance: ComplianceItem[];
  social: EsgSocialProfile;
  savingSocial: boolean;
  canEdit?: boolean;
  onSaveSocial: (profile: EsgSocialProfile) => Promise<void>;
  onOpenPdfModal: () => void;
}

type EsgSubTab = 'overview' | 'capture' | 'frameworks';

function optInputValue(val: number | undefined): string {
  return val === undefined || !Number.isFinite(val) ? '' : String(val);
}

function parseOptInput(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '') return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
}

export function EsgSnapshot({
  company,
  entries,
  metrics,
  compliance,
  social,
  savingSocial,
  canEdit = true,
  onSaveSocial,
  onOpenPdfModal,
}: EsgSnapshotProps) {
  const [subTab, setSubTab] = useState<EsgSubTab>('overview');
  const [activeFrameworkId, setActiveFrameworkId] = useState<FrameworkId>('GRI');
  const [draft, setDraft] = useState<EsgSocialProfile>(social);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(social);
  }, [social, company.id]);

  const summary = useMemo(
    () =>
      calculateEsgSummary({
        company,
        entries,
        metrics,
        compliance,
        social: draft,
      }),
    [company, entries, metrics, compliance, draft],
  );

  const frameworkMap = useMemo(
    () =>
      mapEsgToFrameworks({
        company,
        metrics,
        compliance,
        esgProfile: draft,
        esgSummary: summary,
      }),
    [company, metrics, compliance, draft, summary],
  );

  const activeFramework =
    frameworkMap.frameworks.find((f) => f.id === activeFrameworkId) ??
    frameworkMap.frameworks[0];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSaveSocial(draft);
    setSavedNotice('ESG profile saved.');
    window.setTimeout(() => setSavedNotice(null), 3500);
  }

  const pillarList = [
    { ...summary.pillars.environmental, icon: Leaf },
    { ...summary.pillars.social, icon: Users },
    { ...summary.pillars.governance, icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      {/* ESG Readiness Overview Header Card */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              ESG readiness &amp; framework alignment <span aria-hidden="true">·</span> {company.name}
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
              <p className="font-mono text-4xl font-semibold tabular-nums text-foreground">
                {summary.overallScorePct}%
              </p>
              <span
                className={`font-display text-lg font-bold ${
                  summary.bandTone === 'good'
                    ? 'text-primary'
                    : summary.bandTone === 'risk'
                      ? 'text-clay'
                      : 'text-foreground'
                }`}
              >
                {summary.band}
              </span>
              <span className="text-xs text-muted-foreground">
                · Framework coverage:{' '}
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {frameworkMap.overallReadinessPct}%
                </span>
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Combines circular packaging data with energy, emissions, water, workforce safety, and
              governance disclosures—mapped live to GRI, SASB ({frameworkMap.sasbSectorLabel}), and
              UN SDGs.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenPdfModal}
            className="cursor-pointer inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground whitespace-nowrap transition-colors hover:bg-primary-hover"
          >
            <FileDown className="size-4" aria-hidden="true" />
            Export report (PDF / Excel / JSON)
          </button>
        </div>

        {/* E / S / G Pillar Progress Strip */}
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {pillarList.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className="size-4 text-primary" aria-hidden="true" />
                      <h2 className="font-display text-base font-bold text-foreground">
                        {pillar.id} — {pillar.name}
                      </h2>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                      {pillar.scorePct}%
                    </span>
                  </div>
                  <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pillar.scorePct < 40 ? 'bg-clay' : 'bg-primary'
                      }`}
                      style={{ width: `${pillar.scorePct}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {pillar.summary}
                  </p>
                </div>
                <p className="mt-3 text-[11px] font-medium text-muted-foreground">
                  {pillar.reference}
                </p>
              </div>
            );
          })}
        </div>

        {/* Missing Disclosures Alert */}
        {summary.missingFieldCount > 0 && subTab !== 'capture' && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-sand-surface px-4 py-3 text-xs">
            <p className="flex items-center gap-2 text-foreground">
              <AlertCircle className="size-4 shrink-0 text-clay" aria-hidden="true" />
              <span>
                <span className="font-mono font-semibold tabular-nums">
                  {summary.missingFieldCount}
                </span>{' '}
                ESG disclosure field{summary.missingFieldCount === 1 ? '' : 's'} not yet entered
                (energy, water, emissions, workforce, or board diversity).
              </span>
            </p>
            <button
              type="button"
              onClick={() => setSubTab('capture')}
              className="cursor-pointer font-semibold text-primary hover:underline underline-offset-4 whitespace-nowrap"
            >
              Complete ESG profile
            </button>
          </div>
        )}
      </section>

      {/* Internal ESG Sub-navigation */}
      <div
        role="tablist"
        aria-label="ESG views"
        className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'overview'}
          onClick={() => setSubTab('overview')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subTab === 'overview'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <LayoutGrid className="size-3.5" aria-hidden="true" />
          Indicators Overview
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'capture'}
          onClick={() => setSubTab('capture')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subTab === 'capture'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <ClipboardEdit className="size-3.5" aria-hidden="true" />
          ESG Data Capture
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'frameworks'}
          onClick={() => setSubTab('frameworks')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subTab === 'frameworks'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <BookOpenCheck className="size-3.5" aria-hidden="true" />
          Framework Mapper (GRI / SASB / SDG)
        </button>
      </div>

      {/* Sub-tab 1: Indicators Overview */}
      {subTab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-3">
          {pillarList.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <section key={pillar.id} className="rounded-2xl border border-border bg-card p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className="size-5 text-primary" aria-hidden="true" />
                    <h3 className="font-display text-lg font-bold text-foreground">
                      {pillar.name}
                    </h3>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-primary">
                    {pillar.scorePct}%
                  </span>
                </div>

                <dl className="mt-4 divide-y divide-border border-t border-border">
                  {pillar.metrics.map((m) => (
                    <div key={m.label} className="flex items-baseline justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <dt className="text-xs font-medium text-foreground">{m.label}</dt>
                        <dd className="mt-0.5 text-[11px] text-muted-foreground">{m.note}</dd>
                      </div>
                      <dd
                        className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                          m.value === 'Not entered' ? 'text-muted-foreground' : 'text-foreground'
                        }`}
                      >
                        {m.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })}
        </div>
      )}

      {/* Sub-tab 2: Expanded E, S, and G Data Capture Form */}
      {subTab === 'capture' && (
        <form onSubmit={handleSubmit} className="space-y-6">
          {!canEdit && (
            <div className="rounded-xl border border-border bg-secondary/50 px-5 py-3.5 text-sm text-secondary-foreground">
              <span className="font-semibold">Read-only viewer access.</span> You can review all
              ESG disclosures and framework mappings, while Contributors and Admins edit values.
            </div>
          )}
          <fieldset disabled={!canEdit} className="space-y-6">
          {/* E — Environmental Operational Inputs */}
          <section className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Leaf className="size-5 text-primary" aria-hidden="true" />
                <div>
                  <h3 className="font-display text-lg font-bold text-foreground">
                    Environmental (E) — Energy, Emissions, Water &amp; Waste
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Plastic use is already pulled automatically from your footprint ledger. Add your
                    annual operational figures below.
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-primary shrink-0">
                E: {summary.pillars.environmental.scorePct}%
              </span>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block text-xs font-medium text-muted-foreground">
                Grid electricity (kWh / yr)
                <input
                  type="number"
                  min="0"
                  max="1000000000"
                  placeholder="e.g. 320000"
                  value={optInputValue(draft.gridEnergyKwh)}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, gridEnergyKwh: parseOptInput(e.target.value) }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Solar / renewable electricity (kWh / yr)
                <input
                  type="number"
                  min="0"
                  max="1000000000"
                  placeholder="e.g. 140000"
                  value={optInputValue(draft.renewableEnergyKwh)}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      renewableEnergyKwh: parseOptInput(e.target.value),
                    }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Water withdrawal (m³ / yr)
                <input
                  type="number"
                  min="0"
                  max="1000000000"
                  placeholder="e.g. 18500"
                  value={optInputValue(draft.waterUsageM3)}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, waterUsageM3: parseOptInput(e.target.value) }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Scope 1 direct emissions (tCO₂e / yr)
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  max="10000000"
                  placeholder="Fleet, generators, fuel"
                  value={optInputValue(draft.scope1EmissionsTonnes)}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      scope1EmissionsTonnes: parseOptInput(e.target.value),
                    }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Scope 2 electricity emissions (tCO₂e / yr)
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  max="10000000"
                  placeholder="Purchased electricity"
                  value={optInputValue(draft.scope2EmissionsTonnes)}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      scope2EmissionsTonnes: parseOptInput(e.target.value),
                    }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Non-plastic waste recycled (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="0 – 100"
                  value={optInputValue(draft.generalWasteRecycledPct)}
                  onChange={(e) => {
                    const val = parseOptInput(e.target.value);
                    setDraft((prev) => ({
                      ...prev,
                      generalWasteRecycledPct: val !== undefined ? Math.min(100, val) : undefined,
                    }));
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>
            </div>
          </section>

          {/* S — Social & Collector Impact */}
          <section className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="size-5 text-primary" aria-hidden="true" />
                <div>
                  <h3 className="font-display text-lg font-bold text-foreground">
                    Social (S) — Collector Impact, Workforce &amp; Safety
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Track recycling cooperatives, livelihoods, diversity, turnover, and safety.
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-primary shrink-0">
                S: {summary.pillars.social.scorePct}%
              </span>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs font-medium text-muted-foreground">
                Collector / recycler partners
                <input
                  type="number"
                  min="0"
                  max="10000"
                  value={draft.collectorPartners}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      collectorPartners: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Workers / livelihoods supported
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  value={draft.workersSupported}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      workersSupported: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Plastic recovered (tonnes / yr)
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  max="10000000"
                  value={draft.recoveredTonnes}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      recoveredTonnes: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Community recovery drives
                <input
                  type="number"
                  min="0"
                  max="10000"
                  value={draft.communityDrives}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      communityDrives: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Women in workforce (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="0 – 100"
                  value={optInputValue(draft.womenInWorkforcePct)}
                  onChange={(e) => {
                    const val = parseOptInput(e.target.value);
                    setDraft((prev) => ({
                      ...prev,
                      womenInWorkforcePct: val !== undefined ? Math.min(100, val) : undefined,
                    }));
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Annual employee turnover (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="0 – 100"
                  value={optInputValue(draft.employeeTurnoverPct)}
                  onChange={(e) => {
                    const val = parseOptInput(e.target.value);
                    setDraft((prev) => ({
                      ...prev,
                      employeeTurnoverPct: val !== undefined ? Math.min(100, val) : undefined,
                    }));
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Safety incidents (last 12 mo)
                <input
                  type="number"
                  min="0"
                  max="100000"
                  placeholder="0"
                  value={optInputValue(draft.safetyIncidents)}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, safetyIncidents: parseOptInput(e.target.value) }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Community investment ({company.currency}/yr)
                <input
                  type="number"
                  min="0"
                  max="10000000000"
                  placeholder="e.g. 1200000"
                  value={optInputValue(draft.communityInvestment)}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      communityInvestment: parseOptInput(e.target.value),
                    }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:items-start">
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/60 p-4 text-xs">
                <input
                  type="checkbox"
                  checked={draft.safeWorkVerified}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, safeWorkVerified: e.target.checked }))
                  }
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="font-semibold text-foreground">
                    Fair-pay &amp; PPE safety standards verified
                  </span>
                  <span className="block mt-0.5 text-muted-foreground">
                    Partner collectors receive documented protective equipment and fair buying
                    rates.
                  </span>
                </span>
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Partnership &amp; community impact note (optional)
                <textarea
                  rows={2}
                  maxLength={300}
                  placeholder="e.g. Monthly PET recovery agreement with local youth recycling cooperative..."
                  value={draft.socialNotes ?? ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, socialNotes: e.target.value }))}
                  className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
            </div>
          </section>

          {/* G — Governance & Ethics */}
          <section className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
                <div>
                  <h3 className="font-display text-lg font-bold text-foreground">
                    Governance (G) — Board, Ethics, Training &amp; Incentives
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    EPR compliance obligations are pulled automatically from your Compliance tab.
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-primary shrink-0">
                G: {summary.pillars.governance.scorePct}%
              </span>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-muted-foreground">
                Board diversity (% women / underrepresented)
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="0 – 100"
                  value={optInputValue(draft.boardDiversityPct)}
                  onChange={(e) => {
                    const val = parseOptInput(e.target.value);
                    setDraft((prev) => ({
                      ...prev,
                      boardDiversityPct: val !== undefined ? Math.min(100, val) : undefined,
                    }));
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Staff completing ESG &amp; safety training (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="0 – 100"
                  value={optInputValue(draft.esgTrainingPct)}
                  onChange={(e) => {
                    const val = parseOptInput(e.target.value);
                    setDraft((prev) => ({
                      ...prev,
                      esgTrainingPct: val !== undefined ? Math.min(100, val) : undefined,
                    }));
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/60 p-4 text-xs">
                <input
                  type="checkbox"
                  checked={Boolean(draft.antiCorruptionPolicy)}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, antiCorruptionPolicy: e.target.checked }))
                  }
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="font-semibold text-foreground">
                    Written anti-corruption &amp; ethics policy active
                  </span>
                  <span className="block mt-0.5 text-muted-foreground">
                    Policy communicated to staff and key suppliers with reporting channel.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/60 p-4 text-xs">
                <input
                  type="checkbox"
                  checked={Boolean(draft.executiveEsgIncentives)}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, executiveEsgIncentives: e.target.checked }))
                  }
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="font-semibold text-foreground">
                    Executive incentives linked to ESG targets
                  </span>
                  <span className="block mt-0.5 text-muted-foreground">
                    Leadership KPIs or bonuses tied to sustainability, safety, or EPR goals.
                  </span>
                </span>
              </label>
            </div>

            {canEdit && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
                <button
                  type="submit"
                  disabled={savingSocial}
                  className="cursor-pointer inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
                >
                  <Save className="size-4" aria-hidden="true" />
                  {savingSocial ? 'Saving...' : 'Save ESG profile'}
                </button>

                {savedNotice && (
                  <p
                    role="status"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary"
                  >
                    <Check className="size-4" aria-hidden="true" />
                    {savedNotice}
                  </p>
                )}
              </div>
            )}
          </section>
          </fieldset>
        </form>
      )}

      {/* Sub-tab 3: Framework Mapper (GRI, SASB, UN SDGs) */}
      {subTab === 'frameworks' && (
        <section className="rounded-2xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-xl font-bold text-foreground">
                Reporting framework mapper
              </h3>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Auto-populates disclosures from your live CircularIQ data and highlights gaps to
                complete before audit or investor review.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {frameworkMap.frameworks.map((fw) => {
                const active = fw.id === activeFrameworkId;
                return (
                  <button
                    key={fw.id}
                    type="button"
                    onClick={() => setActiveFrameworkId(fw.id)}
                    className={`cursor-pointer rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {fw.id}{' '}
                    <span className="ml-1 font-mono tabular-nums opacity-85">
                      {fw.readinessPct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Framework Readiness Summary */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-background/60 px-4 py-3.5">
            <div>
              <p className="text-sm font-bold text-foreground">{activeFramework.name}</p>
              <p className="text-xs text-muted-foreground">{activeFramework.subtitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs">
              <span className="text-primary font-semibold">
                <span className="font-mono tabular-nums">{activeFramework.populatedCount}</span>{' '}
                populated
              </span>
              <span className="text-foreground font-semibold">
                <span className="font-mono tabular-nums">{activeFramework.partialCount}</span>{' '}
                partial
              </span>
              <span className="text-clay font-semibold">
                <span className="font-mono tabular-nums">{activeFramework.missingCount}</span>{' '}
                missing
              </span>
            </div>
          </div>

          {/* Disclosure Mapping Table */}
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-2.5 pr-4">Code</th>
                  <th className="py-2.5 pr-4">Disclosure</th>
                  <th className="py-2.5 pr-4">Pillar</th>
                  <th className="py-2.5 pr-4">Live Value</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Source / Next Step</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {activeFramework.disclosures.map((row) => (
                  <tr key={row.code} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3 pr-4 font-mono text-xs font-semibold tabular-nums text-foreground whitespace-nowrap">
                      {row.code}
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium text-foreground">
                      {row.title}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-muted-foreground">
                      {row.pillar}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs tabular-nums text-foreground">
                      {row.value}
                    </td>
                    <td
                      className={`py-3 pr-4 text-xs font-semibold whitespace-nowrap ${
                        row.status === 'populated'
                          ? 'text-primary'
                          : row.status === 'missing'
                            ? 'text-clay'
                            : 'text-foreground'
                      }`}
                    >
                      {row.status === 'populated'
                        ? 'Populated'
                        : row.status === 'partial'
                          ? 'Partial'
                          : 'Missing'}
                    </td>
                    <td className="py-3 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{row.source}</span>
                      {row.status !== 'populated' && (
                        <span className="block mt-0.5 text-[11px]">{row.guidance}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">
              Need to fill a gap? Switch to ESG Data Capture and save your updates to refresh all
              three frameworks instantly.
            </p>
            <button
              type="button"
              onClick={() => setSubTab('capture')}
              className="cursor-pointer text-xs font-semibold text-primary hover:underline underline-offset-4"
            >
              Open ESG Data Capture
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
