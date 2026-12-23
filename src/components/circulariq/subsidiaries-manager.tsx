import { useState, type FormEvent } from 'react';
import { MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';

import {
  KENYAN_TOWNS,
  type PlasticEntry,
  type Subsidiary,
} from '@/src/lib/circulariq';

interface SubsidiariesManagerProps {
  companyName: string;
  subsidiaries: Subsidiary[];
  entries: PlasticEntry[];
  saving: boolean;
  onAdd: (input: Omit<Subsidiary, 'id'>) => Promise<void>;
  onUpdate: (subId: string, patch: Omit<Subsidiary, 'id'>) => Promise<void>;
  onDelete: (subId: string) => Promise<void>;
  onClose: () => void;
}

export function SubsidiariesManager({
  companyName,
  subsidiaries,
  entries,
  saving,
  onAdd,
  onUpdate,
  onDelete,
  onClose,
}: SubsidiariesManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [town, setTown] = useState('Nairobi');
  const [monthlyTargetKg, setMonthlyTargetKg] = useState('5000');
  const [isHeadquarters, setIsHeadquarters] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function startNew() {
    setEditingId(null);
    setName('');
    setTown('Eldoret');
    setMonthlyTargetKg('3000');
    setIsHeadquarters(subsidiaries.length === 0);
    setError(null);
    setFeedback(null);
  }

  function startEdit(sub: Subsidiary) {
    setEditingId(sub.id);
    setName(sub.name);
    setTown(sub.town);
    setMonthlyTargetKg(String(sub.monthlyTargetKg));
    setIsHeadquarters(sub.isHeadquarters);
    setError(null);
    setFeedback(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanTown = town.trim();
    const target = Math.max(0, Math.round(Number(monthlyTargetKg) || 0));

    if (!cleanName) {
      setError('Enter a name for this subsidiary or branch.');
      return;
    }
    if (!cleanTown) {
      setError('Enter the town or city where this branch operates.');
      return;
    }

    setError(null);
    setFeedback(null);

    try {
      const payload: Omit<Subsidiary, 'id'> = {
        name: cleanName.slice(0, 80),
        town: cleanTown.slice(0, 60),
        isHeadquarters,
        monthlyTargetKg: target,
      };
      if (editingId) {
        await onUpdate(editingId, payload);
        setFeedback(`Updated "${payload.name}".`);
        setEditingId(null);
      } else {
        await onAdd(payload);
        setFeedback(`Added "${payload.name}" (${payload.town}).`);
      }
      setName('');
      setMonthlyTargetKg('3000');
      setIsHeadquarters(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save subsidiary.');
    }
  }

  async function handleConfirmDelete(sub: Subsidiary) {
    setError(null);
    setFeedback(null);
    try {
      await onDelete(sub.id);
      setConfirmDeleteId(null);
      if (editingId === sub.id) {
        startNew();
      }
      setFeedback(`Removed "${sub.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove subsidiary.');
    }
  }

  function getEntryCount(subId: string): number {
    return entries.filter((e) => e.subsidiaryId === subId).length;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="subsidiaries-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <MapPin className="size-5 text-primary" aria-hidden="true" />
            <div>
              <h2
                id="subsidiaries-modal-title"
                className="font-display text-lg font-bold text-foreground"
              >
                Subsidiaries &amp; town branches
              </h2>
              <p className="text-xs text-muted-foreground">
                Consolidate packaging data across towns for {companyName}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subsidiaries manager"
            className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Existing Subsidiaries List */}
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-foreground">
                Active branches ({subsidiaries.length})
              </p>
              {editingId && (
                <button
                  type="button"
                  onClick={startNew}
                  className="cursor-pointer text-xs font-semibold text-primary hover:underline underline-offset-4"
                >
                  + Add another branch
                </button>
              )}
            </div>

            {subsidiaries.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-border bg-background/60 p-6 text-center text-sm text-muted-foreground">
                No town branches added yet. Add your first subsidiary below to start tracking and
                consolidating branch reports.
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-background/40">
                {subsidiaries.map((sub) => {
                  const count = getEntryCount(sub.id);
                  const isConfirming = confirmDeleteId === sub.id;
                  return (
                    <li key={sub.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">
                          {sub.name}
                          {sub.isHeadquarters && (
                            <span className="ml-2 text-xs font-medium text-primary">· HQ</span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {sub.town}{' '}
                          <span aria-hidden="true">·</span>{' '}
                          <span className="font-mono tabular-nums">
                            {sub.monthlyTargetKg > 0
                              ? `${sub.monthlyTargetKg.toLocaleString()} kg/mo ceiling`
                              : 'No ceiling set'}
                          </span>{' '}
                          <span aria-hidden="true">·</span>{' '}
                          <span className="font-mono tabular-nums">{count}</span> record
                          {count === 1 ? '' : 's'}
                        </p>
                      </div>

                      {isConfirming ? (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-muted-foreground">
                            {count > 0 ? 'Records move to Unassigned.' : 'Remove branch?'}
                          </span>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleConfirmDelete(sub)}
                            className="cursor-pointer font-semibold text-clay hover:underline disabled:opacity-50"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="cursor-pointer font-medium text-muted-foreground hover:text-foreground"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(sub)}
                            aria-label={`Edit ${sub.name}`}
                            className="cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(sub.id)}
                            aria-label={`Remove ${sub.name}`}
                            className="cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive-surface hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Add / Edit Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-border bg-background/60 p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              {editingId ? (
                <Pencil className="size-4 text-primary" aria-hidden="true" />
              ) : (
                <Plus className="size-4 text-primary" aria-hidden="true" />
              )}
              <h3 className="font-display text-base font-bold text-foreground">
                {editingId ? 'Edit branch details' : 'Add a subsidiary / branch'}
              </h3>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-muted-foreground">
                Branch or subsidiary name
                <input
                  type="text"
                  required
                  maxLength={80}
                  placeholder="e.g. Eldoret Distribution Depot"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Town / City
                <input
                  type="text"
                  required
                  maxLength={60}
                  placeholder="e.g. Eldoret"
                  value={town}
                  onChange={(e) => setTown(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground"
                />
              </label>
            </div>

            {/* Kenyan town quick-select buttons */}
            <div>
              <span className="text-[11px] font-medium text-muted-foreground">
                Quick-pick Kenyan town:
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {KENYAN_TOWNS.map((t) => {
                  const selected = town.toLowerCase() === t.toLowerCase();
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setTown(t);
                        if (!name.trim() && !editingId) {
                          setName(`${t} Branch`);
                        }
                      }}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        selected
                          ? 'border-primary bg-secondary text-secondary-foreground'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
              <label className="block text-xs font-medium text-muted-foreground">
                Monthly plastic ceiling (kg)
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={monthlyTargetKg}
                  onChange={(e) => setMonthlyTargetKg(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 font-mono text-sm tabular-nums text-foreground"
                />
              </label>

              <label className="flex h-9 cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={isHeadquarters}
                  onChange={(e) => setIsHeadquarters(e.target.checked)}
                  className="size-4 accent-primary"
                />
                Mark as Head Office (HQ)
              </label>
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            )}

            {feedback && (
              <p role="status" className="text-xs font-medium text-primary">
                {feedback}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {editingId && (
                <button
                  type="button"
                  onClick={startNew}
                  className="cursor-pointer inline-flex h-9 items-center rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground hover:bg-muted"
                >
                  Cancel edit
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground whitespace-nowrap transition-colors hover:bg-primary-hover disabled:opacity-60"
              >
                {editingId ? 'Save changes' : 'Add branch'}
              </button>
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 border-t border-border bg-background/60 px-6 py-4">
          <p className="text-xs text-muted-foreground">
            All branch entries roll up into your consolidated group dashboard and PDF reports.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer inline-flex h-9 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
