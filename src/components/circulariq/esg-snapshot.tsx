import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, FileDown, Leaf, Save, ShieldCheck, Users } from 'lucide-react';

import type { CompanyProfile } from '@/src/lib/company';
import { calculateEsgSummary, type EsgSocialProfile } from '@/src/lib/esg';
import type { ComplianceItem, DashboardMetrics, PlasticEntry } from '@/src/lib/circulariq';

interface EsgSnapshotProps {
  company: CompanyProfile;
  entries: PlasticEntry[];
  metrics: DashboardMetrics;
  compliance: ComplianceItem[];
  social: EsgSocialProfile;
  savingSocial: boolean;
  onSaveSocial: (profile: EsgSocialProfile) => Promise<void>;
  onOpenPdfModal: () => void;
}

export function EsgSnapshot({
  company,
  entries,
  metrics,
  compliance,
  social,
  savingSocial,
  onSaveSocial,
  onOpenPdfModal,
}: EsgSnapshotProps) {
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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSaveSocial(draft);
    setSavedNotice('Social impact indicators saved.');
    window.setTimeout(() => setSavedNotice(null), 3500);
  }

  const pillarList = [
    { ...summary.pillars.environmental, icon: Leaf },
    { ...summary.pillars.social, icon: Users },
    { ...summary.pillars.governance, icon: ShieldCheck },
  ];

  return (
    <div className="space-y-8">
      {/* ESG Readiness Overview Card */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Packaging-linked ESG readiness <span aria-hidden="true">·</span> {company.name}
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
            </div>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Focused on circular packaging, collector livelihoods, and EPR governance—built
              directly from your logged data rather than generic corporate checklists.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenPdfModal}
            className="cursor-pointer inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground whitespace-nowrap transition-colors hover:bg-primary-hover"
          >
            <FileDown className="size-4" aria-hidden="true" />
            Export ESG PDF report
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
      </section>

      {/* Environmental & Governance Live Readouts */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* E — Environmental */}
        <section className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2">
            <Leaf className="size-5 text-primary" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-foreground">
              Environmental indicators (auto-calculated)
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Derived automatically from your logged polymer weights and recycled resin percentages.
          </p>

          <dl className="mt-5 divide-y divide-border border-t border-border">
            {summary.pillars.environmental.metrics.map((m) => (
              <div key={m.label} className="flex items-baseline justify-between gap-4 py-3.5">
                <div>
                  <dt className="text-sm font-medium text-foreground">{m.label}</dt>
                  <dd className="text-xs text-muted-foreground">{m.note}</dd>
                </div>
                <dd className="font-mono text-base font-semibold tabular-nums text-foreground shrink-0">
                  {m.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* G — Governance */}
        <section className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-foreground">
              Governance indicators (auto-calculated)
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Pulled directly from your compliance register, owner assignments, and monthly logging.
          </p>

          <dl className="mt-5 divide-y divide-border border-t border-border">
            {summary.pillars.governance.metrics.map((m) => (
              <div key={m.label} className="flex items-baseline justify-between gap-4 py-3.5">
                <div>
                  <dt className="text-sm font-medium text-foreground">{m.label}</dt>
                  <dd className="text-xs text-muted-foreground">{m.note}</dd>
                </div>
                <dd className="font-mono text-base font-semibold tabular-nums text-foreground shrink-0">
                  {m.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* S — Social Impact Input Form */}
      <form onSubmit={handleSubmit} className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Users className="size-5 text-primary" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-foreground">
                Social &amp; collector impact
              </h2>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Document how your recovery programme supports waste-picker cooperatives, recyclers,
              safe working conditions, and community collection drives.
            </p>
          </div>
          <span className="font-mono text-sm font-semibold tabular-nums text-primary">
            S score: {summary.pillars.social.scorePct}%
          </span>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            Plastic recovered (tonnes/yr)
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
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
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
                Partner collectors receive documented protective equipment and fair per-kilogram
                buying rates.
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

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={savingSocial}
            className="cursor-pointer inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            <Save className="size-4" aria-hidden="true" />
            {savingSocial ? 'Saving...' : 'Save social impact'}
          </button>

          {savedNotice && (
            <p role="status" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
              <Check className="size-4" aria-hidden="true" />
              {savedNotice}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
