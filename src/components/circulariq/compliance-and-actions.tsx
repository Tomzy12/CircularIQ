import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Lightbulb,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

import type { ComplianceItem, ComplianceStatus, Recommendation } from '@/src/lib/circulariq';

interface ComplianceAndActionsProps {
  compliance: ComplianceItem[];
  recommendations: Recommendation[];
  onUpdateStatus: (id: string, status: ComplianceStatus) => void;
  onAddCompliance: (item: Omit<ComplianceItem, 'id'>) => void;
  onDeleteCompliance: (id: string) => void;
}

const STATUS_META: Record<ComplianceStatus, { label: string; textClass: string }> = {
  met: {
    label: 'Met',
    textClass: 'text-primary',
  },
  partly_met: {
    label: 'Partly met',
    textClass: 'text-foreground',
  },
  open: {
    label: 'Open',
    textClass: 'text-clay',
  },
};

const PRIORITY_META: Record<Recommendation['priority'], { label: string; textClass: string }> = {
  high: { label: 'High priority', textClass: 'text-clay' },
  medium: { label: 'Medium priority', textClass: 'text-primary' },
  low: { label: 'Low priority', textClass: 'text-muted-foreground' },
};

type StatusFilter = 'all' | ComplianceStatus;

export function ComplianceAndActions({
  compliance,
  recommendations,
  onUpdateStatus,
  onAddCompliance,
  onDeleteCompliance,
}: ComplianceAndActionsProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [title, setTitle] = useState('');
  const [framework, setFramework] = useState('Kenya NEMA EPR Regulations');
  const [owner, setOwner] = useState('');
  const [dueDate, setDueDate] = useState('2027-06-30');
  const [notes, setNotes] = useState('');
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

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

  const filteredCompliance =
    statusFilter === 'all'
      ? compliance
      : compliance.filter((item) => item.status === statusFilter);

  const countFor = (s: ComplianceStatus) => compliance.filter((c) => c.status === s).length;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
      {/* Compliance Checklist Column */}
      <div className="space-y-6">
        <section className="rounded-2xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
                <h2 className="font-display text-xl font-bold text-foreground">
                  Compliance checklist
                </h2>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Track EPR registrations, packaging weight filings, and recovery agreements.
              </p>
            </div>
          </div>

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
                          <span className="font-mono font-medium tabular-nums text-foreground">
                            {item.dueDate}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Update status for ${item.title}`}
                          value={item.status}
                          onChange={(e) =>
                            onUpdateStatus(item.id, e.target.value as ComplianceStatus)
                          }
                          className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground"
                        >
                          <option value="met">Met</option>
                          <option value="partly_met">Partly met</option>
                          <option value="open">Open</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => onDeleteCompliance(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive-surface hover:text-destructive"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Add Requirement Form */}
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
  );
}
