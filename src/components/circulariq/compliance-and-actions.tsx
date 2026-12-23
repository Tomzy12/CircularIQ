import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileDown,
  Lightbulb,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

import type { CompanyProfile } from '@/src/lib/company';
import {
  EPR_SELF_CHECK_QUESTIONS,
  assessCompliance,
  calculateSelfCheckScore,
  type SelfCheckAnswer,
} from '@/src/lib/compliance-check';
import type {
  ComplianceItem,
  ComplianceStatus,
  DashboardMetrics,
  Recommendation,
} from '@/src/lib/circulariq';

interface ComplianceAndActionsProps {
  company: CompanyProfile;
  metrics: DashboardMetrics;
  compliance: ComplianceItem[];
  recommendations: Recommendation[];
  canEdit?: boolean;
  onUpdateStatus: (id: string, status: ComplianceStatus) => void;
  onAddCompliance: (item: Omit<ComplianceItem, 'id'>) => void;
  onDeleteCompliance: (id: string) => void;
  onOpenPdfModal: () => void;
}

const STATUS_META: Record<ComplianceStatus, { label: string; textClass: string }> = {
  met: { label: 'Met', textClass: 'text-primary' },
  partly_met: { label: 'Partly met', textClass: 'text-foreground' },
  open: { label: 'Open', textClass: 'text-clay' },
};

const PRIORITY_META: Record<Recommendation['priority'], { label: string; textClass: string }> = {
  high: { label: 'High priority', textClass: 'text-clay' },
  medium: { label: 'Medium priority', textClass: 'text-primary' },
  low: { label: 'Low priority', textClass: 'text-muted-foreground' },
};

type StatusFilter = 'all' | ComplianceStatus;

export function ComplianceAndActions({
  company,
  metrics,
  compliance,
  recommendations,
  canEdit = true,
  onUpdateStatus,
  onAddCompliance,
  onDeleteCompliance,
  onOpenPdfModal,
}: ComplianceAndActionsProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [showSelfCheck, setShowSelfCheck] = useState(false);
  const [selfCheckAnswers, setSelfCheckAnswers] = useState<Record<string, SelfCheckAnswer>>({
    'sc-pro': 'met',
    'sc-mass-balance': 'partly_met',
    'sc-labeling': 'partly_met',
    'sc-collector': 'open',
    'sc-pcr-cert': 'open',
    'sc-single-use': 'open',
  });
  const [pushedIds, setPushedIds] = useState<string[]>([]);

  const [title, setTitle] = useState('');
  const [framework, setFramework] = useState('Kenya NEMA EPR Regulations');
  const [owner, setOwner] = useState('');
  const [dueDate, setDueDate] = useState('2027-06-30');
  const [notes, setNotes] = useState('');
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  const assessment = useMemo(
    () => assessCompliance(compliance, metrics, company),
    [compliance, metrics, company],
  );
  const selfCheckScore = useMemo(
    () => calculateSelfCheckScore(selfCheckAnswers),
    [selfCheckAnswers],
  );

  function handleAddRequirement(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    onAddCompliance({
      title: title.trim(),
      framework: framework.trim() || 'Internal Policy',
      status: 'open',
      owner: owner.trim() || 'Unassigned',
      dueDate,
      notes: notes.trim() || undefined,
    });
    setAddedFeedback(`Added "${title.trim()}" to your checklist.`);
    setTitle('');
    setOwner('');
    setNotes('');
  }

  function handlePushGapToChecklist(q: (typeof EPR_SELF_CHECK_QUESTIONS)[number]) {
    const answer = selfCheckAnswers[q.id] ?? 'open';
    const nextDue = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    onAddCompliance({
      title: q.question.replace(/\?$/, ''),
      framework: q.framework,
      status: answer,
      owner: q.defaultOwner,
      dueDate: nextDue,
      notes: q.guidance,
    });
    setPushedIds((prev) => [...prev, q.id]);
  }

  const filteredCompliance =
    statusFilter === 'all'
      ? compliance
      : compliance.filter((item) => item.status === statusFilter);

  const countFor = (s: ComplianceStatus) => compliance.filter((c) => c.status === s).length;

  return (
    <div className="space-y-8">
      {/* Live Compliance Measurement Scorecard */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Compliance readiness measurement <span aria-hidden="true">·</span> {company.name}
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
              <p className="font-mono text-4xl font-semibold tabular-nums text-foreground">
                {assessment.overallScorePct}%
              </p>
              <span
                className={`font-display text-lg font-bold ${
                  assessment.bandTone === 'good'
                    ? 'text-primary'
                    : assessment.bandTone === 'risk'
                      ? 'text-clay'
                      : 'text-foreground'
                }`}
              >
                {assessment.band}
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {assessment.bandSummary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowSelfCheck((prev) => !prev)}
              className="cursor-pointer inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground whitespace-nowrap transition-colors hover:bg-muted"
            >
              <ClipboardCheck className="size-4 text-primary" aria-hidden="true" />
              {showSelfCheck ? 'Hide self-check' : 'Run EPR self-check'}
            </button>
            <button
              type="button"
              onClick={onOpenPdfModal}
              className="cursor-pointer inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground whitespace-nowrap transition-colors hover:bg-primary-hover"
            >
              <FileDown className="size-4" aria-hidden="true" />
              Download PDF report
            </button>
          </div>
        </div>

        {/* 4 Dimension Meters */}
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {assessment.dimensions.map((dim) => (
            <div key={dim.id}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-foreground">{dim.label}</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    dim.status === 'risk'
                      ? 'text-clay'
                      : dim.status === 'good'
                        ? 'text-primary'
                        : 'text-foreground'
                  }`}
                >
                  {dim.scorePct}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all ${
                    dim.status === 'risk' ? 'bg-clay' : 'bg-primary'
                  }`}
                  style={{ width: `${dim.scorePct}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">{dim.detail}</p>
            </div>
          ))}
        </div>

        {/* Overdue warning strip if any */}
        {assessment.overdueItems.length > 0 && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-clay/30 bg-clay-surface px-4 py-3 text-xs text-foreground">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-clay" aria-hidden="true" />
            <p>
              <span className="font-semibold text-clay">
                {assessment.overdueItems.length} overdue obligation
                {assessment.overdueItems.length === 1 ? '' : 's'}:
              </span>{' '}
              {assessment.overdueItems.map((i) => `${i.title} (due ${i.dueDate})`).join(', ')}.
            </p>
          </div>
        )}

        {/* Framework breakdown row */}
        {assessment.byFramework.length > 0 && (
          <div className="mt-6 border-t border-border pt-5">
            <p className="text-xs font-semibold text-foreground">Status by framework</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {assessment.byFramework.map((fw) => (
                <div key={fw.framework} className="rounded-xl bg-background/70 px-3.5 py-2.5 text-xs">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium text-foreground">{fw.framework}</span>
                    <span className="font-mono font-semibold tabular-nums text-primary shrink-0">
                      {fw.scorePct}%
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {fw.met} met · {fw.partlyMet} partial · {fw.open} open
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Interactive EPR Self-Check Tool */}
      {showSelfCheck && (
        <section className="rounded-2xl border border-border bg-secondary/50 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-foreground">
                Quick EPR compliance self-check
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Answer six practical readiness checks. Push any gap straight into your tracked
                checklist below.
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-medium text-muted-foreground">Self-check score</p>
              <p className="font-mono text-2xl font-semibold tabular-nums text-primary">
                {selfCheckScore}%
              </p>
            </div>
          </div>

          <ul className="mt-4 divide-y divide-border">
            {EPR_SELF_CHECK_QUESTIONS.map((q) => {
              const current = selfCheckAnswers[q.id] ?? 'open';
              const alreadyPushed = pushedIds.includes(q.id);
              return (
                <li key={q.id} className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-muted-foreground">{q.framework}</p>
                      <p className="mt-0.5 text-sm font-semibold text-foreground">{q.question}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{q.guidance}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="inline-flex rounded-lg border border-border bg-card p-0.5 text-xs">
                        {(
                          [
                            { id: 'met', label: 'Yes' },
                            { id: 'partly_met', label: 'Partial' },
                            { id: 'open', label: 'No' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setSelfCheckAnswers((prev) => ({ ...prev, [q.id]: opt.id }))
                            }
                            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                              current === opt.id
                                ? opt.id === 'open'
                                  ? 'bg-clay text-white'
                                  : 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {canEdit && current !== 'met' && (
                        <button
                          type="button"
                          disabled={alreadyPushed}
                          onClick={() => handlePushGapToChecklist(q)}
                          className="cursor-pointer inline-flex h-8 items-center rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground whitespace-nowrap hover:bg-muted disabled:opacity-60"
                        >
                          {alreadyPushed ? 'Added to register' : '+ Track gap'}
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Checklist & Recommendations Grid */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-foreground">
                Compliance checklist
              </h2>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Track EPR registrations, packaging weight filings, and recovery agreements.
            </p>

            {/* Segmented filter control */}
            <div
              role="group"
              aria-label="Filter compliance items by status"
              className="mt-5 inline-flex flex-wrap items-center gap-1 rounded-lg bg-muted p-1"
            >
              {(
                [
                  { id: 'all', label: `All (${compliance.length})` },
                  { id: 'open', label: `Open (${countFor('open')})` },
                  { id: 'partly_met', label: `Partly met (${countFor('partly_met')})` },
                  { id: 'met', label: `Met (${countFor('met')})` },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setStatusFilter(btn.id)}
                  className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    statusFilter === btn.id
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {filteredCompliance.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-border bg-background/60 p-8 text-center">
                <p className="text-sm font-medium text-foreground">
                  No compliance items match this filter.
                </p>
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="cursor-pointer mt-3 text-xs font-semibold text-primary hover:underline underline-offset-4"
                >
                  Show all items
                </button>
              </div>
            ) : (
              <ul className="mt-5 divide-y divide-border border-t border-border">
                {filteredCompliance.map((item) => {
                  const meta = STATUS_META[item.status];
                  const isOverdue =
                    item.status !== 'met' && item.dueDate < new Date().toISOString().slice(0, 10);
                  return (
                    <li key={item.id} className="py-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-muted-foreground">
                            <span className={`font-semibold ${meta.textClass}`}>{meta.label}</span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>{item.framework}</span>
                            {isOverdue && (
                              <span className="ml-2 font-semibold text-clay">· Overdue</span>
                            )}
                          </p>
                          <h3 className="mt-1.5 font-display text-base font-bold text-foreground">
                            {item.title}
                          </h3>
                          {item.notes && (
                            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                              {item.notes}
                            </p>
                          )}
                          <p className="mt-2 text-xs text-muted-foreground">
                            Owner: <span className="font-medium text-foreground">{item.owner}</span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            Due:{' '}
                            <span
                              className={`font-mono font-medium tabular-nums ${
                                isOverdue ? 'text-clay' : 'text-foreground'
                              }`}
                            >
                              {item.dueDate}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            disabled={!canEdit}
                            aria-label={`Update status for ${item.title}`}
                            value={item.status}
                            onChange={(e) =>
                              onUpdateStatus(item.id, e.target.value as ComplianceStatus)
                            }
                            className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground disabled:opacity-70"
                          >
                            <option value="met">Met</option>
                            <option value="partly_met">Partly met</option>
                            <option value="open">Open</option>
                          </select>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onDeleteCompliance(item.id)}
                              aria-label={`Delete ${item.title}`}
                              className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive-surface hover:text-destructive"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Add Requirement Form */}
          {canEdit && (
          <form onSubmit={handleAddRequirement} className="rounded-2xl border border-border bg-card p-6">
            <h3 className="font-display text-lg font-bold text-foreground">
              Add regulatory or buyer requirement
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
                Requirement title
                <input
                  type="text"
                  required
                  placeholder="e.g. NEMA annual waste return"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Framework / authority
                <input
                  type="text"
                  value={framework}
                  onChange={(e) => setFramework(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Responsible owner
                <input
                  type="text"
                  placeholder="e.g. Compliance Lead"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Due date
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Notes / evidence summary
                <input
                  type="text"
                  placeholder="Optional reference or document note"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                <Plus className="size-4" aria-hidden="true" />
                Add requirement
              </button>
              {addedFeedback && (
                <p role="status" className="text-xs font-medium text-primary">
                  {addedFeedback}
                </p>
              )}
            </div>
          </form>
          )}
        </div>

        {/* Recommendations Engine Column */}
        <section className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2">
            <Lightbulb className="size-5 text-primary" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-foreground">
              Recommended next steps
            </h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Calculated directly from your logged polymer mix, recycled content, and compliance gaps.
          </p>

          {recommendations.length === 0 ? (
            <div className="mt-6 rounded-xl bg-secondary p-6 text-center">
              <CheckCircle2 className="mx-auto size-8 text-primary" aria-hidden="true" />
              <p className="mt-2 font-display text-base font-bold text-secondary-foreground">
                Everything looks on track
              </p>
              <p className="mt-1 text-sm text-secondary-foreground/80">
                No urgent packaging hotspots or open compliance obligations detected.
              </p>
            </div>
          ) : (
            <div className="mt-5 divide-y divide-border border-t border-border">
              {recommendations.map((rec) => {
                const pMeta = PRIORITY_META[rec.priority];
                return (
                  <article key={rec.id} className="py-5">
                    <p className="text-xs font-medium text-muted-foreground">
                      <span className={`font-semibold ${pMeta.textClass}`}>{pMeta.label}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>{rec.category}</span>
                    </p>

                    <h3 className="mt-1.5 font-display text-base font-bold text-foreground">
                      {rec.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      {rec.rationale}
                    </p>

                    <p className="mt-3 rounded-lg bg-secondary/70 px-3.5 py-2.5 text-xs leading-relaxed text-secondary-foreground">
                      <span className="font-semibold">Next action:</span> {rec.actionStep}
                    </p>

                    {rec.estimatedSavingsKg > 0 && (
                      <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-primary">
                        {rec.priority === 'high' ? (
                          <AlertCircle className="size-3.5" aria-hidden="true" />
                        ) : (
                          <Clock className="size-3.5" aria-hidden="true" />
                        )}
                        Potential virgin plastic reduction:{' '}
                        <span className="font-mono tabular-nums">
                          ~{rec.estimatedSavingsKg.toLocaleString()} kg/yr
                        </span>
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
