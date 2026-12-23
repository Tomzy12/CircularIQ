import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

import {
  CSV_TEMPLATE,
  PACKAGING_CATEGORIES,
  POLYMERS,
  getSubsidiaryById,
  getSubsidiaryLabel,
  type PackagingCategory,
  type PlasticEntry,
  type PolymerType,
  type Subsidiary,
} from '@/src/lib/circulariq';
import {
  downloadExcelTemplate,
  loadSpreadsheetWorkbook,
  parseWorkbookSheets,
  type LoadedWorkbook,
} from '@/src/lib/spreadsheet';

interface DataIntakeProps {
  entries: PlasticEntry[];
  subsidiaries: Subsidiary[];
  activeSubsidiaryId: string; // 'ALL' or subId
  canEdit?: boolean;
  canManageBranches?: boolean;
  assignedSubsidiaryId?: string;
  onOpenManageBranches: () => void;
  onAddEntry: (entry: Omit<PlasticEntry, 'id'>) => void;
  onUpdateEntry: (id: string, patch: Partial<Omit<PlasticEntry, 'id'>>) => void;
  onAddBulkEntries: (entries: Array<Omit<PlasticEntry, 'id'>>) => void;
  onDeleteEntry: (id: string) => void;
}

type SortKey = 'month' | 'weightKg' | 'recycledPct';

export function DataIntake({
  entries,
  subsidiaries,
  activeSubsidiaryId,
  canEdit = true,
  canManageBranches = true,
  assignedSubsidiaryId,
  onOpenManageBranches,
  onAddEntry,
  onUpdateEntry,
  onAddBulkEntries,
  onDeleteEntry,
}: DataIntakeProps) {
  const defaultMonth = new Date().toISOString().slice(0, 7);
  const hqOrFirstId =
    subsidiaries.find((s) => s.isHeadquarters)?.id ?? subsidiaries[0]?.id ?? '';
  const initialBranchId =
    activeSubsidiaryId !== 'ALL' && subsidiaries.some((s) => s.id === activeSubsidiaryId)
      ? activeSubsidiaryId
      : hqOrFirstId;

  // Manual entry form state
  const [month, setMonth] = useState(defaultMonth);
  const [selectedSubId, setSelectedSubId] = useState<string>(initialBranchId);
  const [material, setMaterial] = useState<PolymerType>('PET');
  const [category, setCategory] = useState<PackagingCategory>('Bottles & Jars');
  const [weightKg, setWeightKg] = useState('');
  const [recycledPct, setRecycledPct] = useState('25');
  const [notes, setNotes] = useState('');
  const [formMessage, setFormMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null,
  );

  // Spreadsheet importer state (CSV, XLSX, XLS)
  const [csvDefaultSubId, setCsvDefaultSubId] = useState<string>(initialBranchId);
  const [workbook, setWorkbook] = useState<LoadedWorkbook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('__ALL__');
  const [matchSheetToBranch, setMatchSheetToBranch] = useState(true);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvPreview, setCsvPreview] = useState<Array<Omit<PlasticEntry, 'id'>>>([]);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [csvWarnings, setCsvWarnings] = useState<string[]>([]);
  const [csvStatus, setCsvStatus] = useState<string | null>(null);
  const [parsingFile, setParsingFile] = useState(false);

  // Ledger filtering, sorting & inline editing state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMaterial, setFilterMaterial] = useState<string>('ALL');
  const [filterSubsidiary, setFilterSubsidiary] = useState<string>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('month');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showAllRows, setShowAllRows] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editWeight, setEditWeight] = useState('');
  const [editRecycled, setEditRecycled] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const effectiveManualSubId = assignedSubsidiaryId
    ? assignedSubsidiaryId
    : selectedSubId && subsidiaries.some((s) => s.id === selectedSubId)
      ? selectedSubId
      : initialBranchId;
  const effectiveCsvSubId = assignedSubsidiaryId
    ? assignedSubsidiaryId
    : csvDefaultSubId && subsidiaries.some((s) => s.id === csvDefaultSubId)
      ? csvDefaultSubId
      : initialBranchId;
  const assignedSubObj = assignedSubsidiaryId
    ? getSubsidiaryById(assignedSubsidiaryId, subsidiaries)
    : undefined;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const numericWeight = Number(weightKg);
    const numericRecycled = Math.min(100, Math.max(0, Number(recycledPct) || 0));

    if (!/^\d{4}-\d{2}$/.test(month)) {
      setFormMessage({ type: 'error', text: 'Please select a valid month.' });
      return;
    }

    if (!Number.isFinite(numericWeight) || numericWeight <= 0) {
      setFormMessage({ type: 'error', text: 'Enter a valid positive weight in kilograms.' });
      return;
    }

    const chosenSub = getSubsidiaryById(effectiveManualSubId, subsidiaries);

    onAddEntry({
      month,
      material,
      category,
      weightKg: Math.round(numericWeight),
      recycledPct: Math.round(numericRecycled),
      notes: notes.trim() || undefined,
      subsidiaryId: chosenSub?.id,
    });

    setWeightKg('');
    setNotes('');
    setFormMessage({
      type: 'ok',
      text: `Saved ${Math.round(numericWeight).toLocaleString()} kg of ${material} for ${month}${
        chosenSub ? ` (${chosenSub.name})` : ''
      }.`,
    });
  }

  function handleDownloadTemplate() {
    const blob = new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'circulariq-plastic-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadExcelTemplate() {
    downloadExcelTemplate(subsidiaries);
  }

  function runWorkbookParse(
    wb: LoadedWorkbook,
    sheetName: string,
    defaultSubId: string,
    useSheetBranch: boolean,
  ) {
    const result = parseWorkbookSheets(wb, sheetName, {
      subsidiaries,
      defaultSubsidiaryId: defaultSubId || undefined,
      matchSheetNamesToBranch: useSheetBranch,
    });
    setCsvPreview(result.validEntries);
    setCsvErrors(result.errors);
    setCsvWarnings(result.warnings);
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    setCsvStatus(null);
    setParsingFile(true);
    try {
      const loaded = await loadSpreadsheetWorkbook(file);
      const initialSheet = loaded.sheets.length > 1 ? '__ALL__' : loaded.sheets[0].name;
      setWorkbook(loaded);
      setSelectedSheet(initialSheet);
      runWorkbookParse(loaded, initialSheet, effectiveCsvSubId, matchSheetToBranch);
    } catch (err) {
      setWorkbook(null);
      setCsvPreview([]);
      setCsvWarnings([]);
      setCsvErrors([err instanceof Error ? err.message : 'Could not read that file.']);
    } finally {
      setParsingFile(false);
      e.target.value = '';
    }
  }

  function handleCommitCsv() {
    if (csvPreview.length === 0) return;
    onAddBulkEntries(csvPreview);
    setCsvStatus(`Imported ${csvPreview.length} rows into your footprint ledger.`);
    setCsvPreview([]);
    setCsvErrors([]);
    setCsvWarnings([]);
    setWorkbook(null);
    setCsvFileName(null);
  }

  function handleCancelImport() {
    setCsvPreview([]);
    setCsvErrors([]);
    setCsvWarnings([]);
    setWorkbook(null);
    setCsvFileName(null);
  }

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  function beginEdit(entry: PlasticEntry) {
    setEditingId(entry.id);
    setEditWeight(String(entry.weightKg));
    setEditRecycled(String(entry.recycledPct));
    setEditNotes(entry.notes ?? '');
  }

  function saveEdit(id: string) {
    const w = Number(editWeight);
    const r = Math.min(100, Math.max(0, Number(editRecycled) || 0));
    if (!Number.isFinite(w) || w <= 0) return;
    onUpdateEntry(id, {
      weightKg: Math.round(w),
      recycledPct: Math.round(r),
      notes: editNotes.trim() || undefined,
    });
    setEditingId(null);
  }

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (filterMaterial !== 'ALL' && entry.material !== filterMaterial) return false;
      if (filterSubsidiary !== 'ALL') {
        if (filterSubsidiary === '__unassigned__') {
          if (entry.subsidiaryId && subsidiaries.some((s) => s.id === entry.subsidiaryId)) {
            return false;
          }
        } else if (entry.subsidiaryId !== filterSubsidiary) {
          return false;
        }
      }
      if (!q) return true;
      const subLabel = getSubsidiaryLabel(entry.subsidiaryId, subsidiaries).toLowerCase();
      return (
        entry.month.toLowerCase().includes(q) ||
        entry.material.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        subLabel.includes(q) ||
        (entry.notes ?? '').toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'month') cmp = a.month.localeCompare(b.month);
      else cmp = a[sortKey] - b[sortKey];
      return sortDir === 'desc' ? -cmp : cmp;
    });
  }, [entries, filterMaterial, filterSubsidiary, subsidiaries, searchQuery, sortKey, sortDir]);

  const visibleEntries = showAllRows ? filteredEntries : filteredEntries.slice(0, 20);

  return (
    <div className="space-y-8">
      {!canEdit && (
        <div className="rounded-xl border border-border bg-secondary/50 px-5 py-3.5 text-sm text-secondary-foreground">
          <span className="font-semibold">Read-only viewer access.</span> You can search, filter,
          and export recorded entries. Contact a Company Admin if you need permission to log or
          upload data.
        </div>
      )}

      {canEdit && (
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Manual Entry Form */}
        <section className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2">
            <Plus className="size-5 text-primary" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-foreground">
              Log plastic &amp; packaging use
            </h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Record monthly material quantities by polymer and packaging format.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-foreground">Month</span>
              <input
                type="month"
                required
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm font-mono tabular-nums text-foreground"
              />
            </label>

            <label className="block text-sm">
              <span className="font-medium text-foreground">Polymer</span>
              <select
                value={material}
                onChange={(e) => setMaterial(e.target.value as PolymerType)}
                className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              >
                {POLYMERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm sm:col-span-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-foreground">Subsidiary / branch</span>
                {canManageBranches && !assignedSubsidiaryId && (
                  <button
                    type="button"
                    onClick={onOpenManageBranches}
                    className="cursor-pointer text-[11px] font-semibold text-primary hover:underline underline-offset-4"
                  >
                    Manage branches
                  </button>
                )}
              </div>
              {subsidiaries.length > 0 ? (
                <select
                  disabled={Boolean(assignedSubsidiaryId)}
                  value={effectiveManualSubId}
                  onChange={(e) => setSelectedSubId(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground disabled:opacity-70"
                >
                  {subsidiaries.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} — {sub.town}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-1.5 rounded-lg border border-dashed border-border bg-background px-3 py-2 text-xs text-muted-foreground">
                  No branches configured yet. Entries will be logged at parent company level.
                </p>
              )}
              {assignedSubObj && (
                <span className="mt-1 block text-[11px] text-muted-foreground">
                  Your account is assigned to {assignedSubObj.name} ({assignedSubObj.town}).
                </span>
              )}
            </label>

            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-foreground">Packaging category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PackagingCategory)}
                className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              >
                {PACKAGING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="font-medium text-foreground">Total weight (kg)</span>
              <input
                type="number"
                min="1"
                step="any"
                required
                placeholder="e.g. 2400"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm font-mono tabular-nums text-foreground"
              />
            </label>

            <label className="block text-sm">
              <span className="font-medium text-foreground">Recycled content (%)</span>
              <input
                type="number"
                min="0"
                max="100"
                value={recycledPct}
                onChange={(e) => setRecycledPct(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm font-mono tabular-nums text-foreground"
              />
            </label>

            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-foreground">Notes (optional)</span>
              <input
                type="text"
                placeholder="e.g. 500ml water bottles, supplier batch A"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              />
            </label>

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="submit"
                className="cursor-pointer inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground whitespace-nowrap transition-colors hover:bg-primary-hover"
              >
                <Plus className="size-4" aria-hidden="true" />
                Save record
              </button>
              {formMessage && (
                <p
                  role="status"
                  className={`text-xs font-medium ${
                    formMessage.type === 'error' ? 'text-destructive' : 'text-primary'
                  }`}
                >
                  {formMessage.text}
                </p>
              )}
            </div>
          </form>
        </section>

        {/* Spreadsheet Uploader (CSV & Excel) */}
        <section className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="size-5 text-primary" aria-hidden="true" />
                  <h2 className="font-display text-xl font-bold text-foreground">
                    Upload spreadsheet (CSV or Excel)
                  </h2>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Import existing .csv, .xlsx, or .xls procurement and production logs.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="cursor-pointer inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground whitespace-nowrap transition-colors hover:bg-muted"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  CSV template
                </button>
                <button
                  type="button"
                  onClick={handleDownloadExcelTemplate}
                  className="cursor-pointer inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground whitespace-nowrap transition-colors hover:bg-muted"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  Excel template
                </button>
              </div>
            </div>

            {subsidiaries.length > 0 && (
              <label className="mt-5 block text-xs font-medium text-muted-foreground">
                Default branch (for rows without a subsidiary / town column)
                <select
                  disabled={Boolean(assignedSubsidiaryId)}
                  value={effectiveCsvSubId}
                  onChange={(e) => {
                    const nextSubId = e.target.value;
                    setCsvDefaultSubId(nextSubId);
                    if (workbook) {
                      runWorkbookParse(workbook, selectedSheet, nextSubId, matchSheetToBranch);
                    }
                  }}
                  className="mt-1.5 h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground disabled:opacity-70"
                >
                  {subsidiaries.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} — {sub.town}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-background/60 px-6 py-8 text-center transition-colors hover:border-primary/50 hover:bg-secondary/40">
              <Upload className="size-7 text-primary" aria-hidden="true" />
              <span className="mt-2.5 text-sm font-semibold text-foreground">
                {parsingFile
                  ? 'Reading spreadsheet...'
                  : csvFileName
                    ? `Selected: ${csvFileName}`
                    : 'Choose a .csv, .xlsx, or .xls file'}
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                Headers: month (YYYY-MM or Excel date), subsidiary (optional), material, category,
                weightKg, recycledPct, notes
              </span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {workbook && workbook.sheets.length > 1 && (
              <div className="mt-4 rounded-xl border border-border bg-background/60 p-3.5 space-y-2.5">
                <label className="block text-xs font-medium text-muted-foreground">
                  Workbook sheet to import ({workbook.sheets.length} tabs detected)
                  <select
                    value={selectedSheet}
                    onChange={(e) => {
                      const nextSheet = e.target.value;
                      setSelectedSheet(nextSheet);
                      runWorkbookParse(workbook, nextSheet, effectiveCsvSubId, matchSheetToBranch);
                    }}
                    className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground"
                  >
                    <option value="__ALL__">
                      All sheets combined ({workbook.sheets.reduce((s, sh) => s + sh.rowCount, 0)}{' '}
                      rows)
                    </option>
                    {workbook.sheets.map((sh) => (
                      <option key={sh.name} value={sh.name}>
                        {sh.name} ({sh.rowCount} row{sh.rowCount === 1 ? '' : 's'})
                      </option>
                    ))}
                  </select>
                </label>

                {subsidiaries.length > 0 && !assignedSubsidiaryId && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={matchSheetToBranch}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setMatchSheetToBranch(checked);
                        runWorkbookParse(workbook, selectedSheet, effectiveCsvSubId, checked);
                      }}
                      className="size-4 accent-primary"
                    />
                    Match sheet tab names (e.g. Mombasa, Kisumu) to branches automatically
                  </label>
                )}
              </div>
            )}

            {csvErrors.length > 0 && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-destructive/30 bg-destructive-surface p-3 text-xs text-destructive"
              >
                <p className="font-semibold">Some rows could not be parsed:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {csvErrors.slice(0, 5).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {csvWarnings.length > 0 && (
              <div className="mt-3 rounded-lg border border-border bg-sand-surface p-3 text-xs text-foreground">
                <p className="font-semibold">Branch matching notes:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                  {csvWarnings.slice(0, 4).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {csvPreview.length > 0 && (
              <div className="mt-4 rounded-xl border border-border bg-secondary/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-medium text-secondary-foreground">
                    Ready to import{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {csvPreview.length}
                    </span>{' '}
                    valid row{csvPreview.length === 1 ? '' : 's'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCancelImport}
                      className="cursor-pointer inline-flex h-9 items-center rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleCommitCsv}
                      className="cursor-pointer inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
                    >
                      Import all rows
                    </button>
                  </div>
                </div>
                <div className="mt-3 max-h-32 overflow-y-auto border-t border-border/60 pt-2 text-xs text-muted-foreground">
                  {csvPreview.slice(0, 5).map((r, i) => {
                    const matched = getSubsidiaryById(r.subsidiaryId, subsidiaries);
                    return (
                      <div key={i} className="flex justify-between gap-3 py-1 font-mono tabular-nums">
                        <span className="truncate">
                          {r.month} · {matched ? matched.town : 'HQ'} · {r.material} · {r.category}
                        </span>
                        <span className="shrink-0">
                          {r.weightKg.toLocaleString()} kg ({r.recycledPct}% PCR)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {csvStatus && (
              <p role="status" className="mt-4 text-sm font-medium text-primary">
                {csvStatus}
              </p>
            )}
          </div>

          <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
            Upload your procurement or ERP sheet as CSV (.csv) or Excel (.xlsx / .xls). Multi-tab
            workbooks can be imported all at once—name each tab after a town or branch to tag rows
            automatically. Files stay under 10 MB and invalid rows are flagged before saving.
          </p>
        </section>
      </div>
      )}

      {/* Ledger Table */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-foreground">
              Recorded plastic entries
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Showing{' '}
              <span className="font-mono tabular-nums">{visibleEntries.length}</span> of{' '}
              <span className="font-mono tabular-nums">{filteredEntries.length}</span> matching
              records
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notes, month, polymer..."
                className="h-9 w-56 rounded-lg border border-border bg-background pl-9 pr-3 text-sm text-foreground"
              />
            </label>

            {subsidiaries.length > 0 && activeSubsidiaryId === 'ALL' && (
              <select
                aria-label="Filter by subsidiary"
                value={filterSubsidiary}
                onChange={(e) => setFilterSubsidiary(e.target.value)}
                className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              >
                <option value="ALL">All branches</option>
                {subsidiaries.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} ({sub.town})
                  </option>
                ))}
                <option value="__unassigned__">Unassigned / HQ</option>
              </select>
            )}

            <select
              aria-label="Filter by polymer"
              value={filterMaterial}
              onChange={(e) => setFilterMaterial(e.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="ALL">All polymers</option>
              {POLYMERS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-border bg-background/60 p-10 text-center">
            <p className="font-display text-base font-bold text-foreground">
              No matching records found
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Clear your search filter or log a new plastic packaging entry above.
            </p>
            {(searchQuery || filterMaterial !== 'ALL' || filterSubsidiary !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFilterMaterial('ALL');
                  setFilterSubsidiary('ALL');
                }}
                className="cursor-pointer mt-4 inline-flex h-9 items-center rounded-lg border border-border bg-card px-4 text-xs font-medium text-foreground hover:bg-muted"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 pr-4">
                    <button
                      type="button"
                      onClick={() => handleSort('month')}
                      className="cursor-pointer hover:text-foreground"
                    >
                      Month {sortKey === 'month' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                    </button>
                  </th>
                  <th className="py-3 pr-4">Branch / Town</th>
                  <th className="py-3 pr-4">Polymer</th>
                  <th className="py-3 pr-4">Category</th>
                  <th className="py-3 pr-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('weightKg')}
                      className="cursor-pointer hover:text-foreground"
                    >
                      Weight (kg) {sortKey === 'weightKg' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                    </button>
                  </th>
                  <th className="py-3 pr-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('recycledPct')}
                      className="cursor-pointer hover:text-foreground"
                    >
                      Recycled {sortKey === 'recycledPct' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                    </button>
                  </th>
                  <th className="py-3 pr-4">Notes &amp; Audit</th>
                  {canEdit && <th className="py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {visibleEntries.map((entry) => {
                  const isEditing = editingId === entry.id;
                  const sub = getSubsidiaryById(entry.subsidiaryId, subsidiaries);
                  return (
                    <tr key={entry.id} className="hover:bg-muted/40 transition-colors">
                      <td className="py-2.5 pr-4 font-mono text-xs font-medium tabular-nums text-foreground whitespace-nowrap">
                        {entry.month}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground whitespace-nowrap">
                        {sub ? (
                          <span>
                            <span className="font-medium">{sub.town}</span>
                            <span className="ml-1 text-muted-foreground">({sub.name})</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Unassigned / HQ</span>
                        )}
                      </td>
                      <td
                        className={`py-2.5 pr-4 text-xs font-semibold whitespace-nowrap ${
                          entry.material === 'Multi-layer' ? 'text-clay' : 'text-foreground'
                        }`}
                      >
                        {entry.material}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                        {entry.category}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs font-medium tabular-nums text-foreground">
                        {isEditing ? (
                          <input
                            type="number"
                            min="1"
                            aria-label="Edit weight in kg"
                            value={editWeight}
                            onChange={(e) => setEditWeight(e.target.value)}
                            className="h-8 w-24 rounded border border-primary bg-background px-2 text-right font-mono text-xs"
                          />
                        ) : (
                          entry.weightKg.toLocaleString()
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs tabular-nums text-foreground">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            max="100"
                            aria-label="Edit recycled percentage"
                            value={editRecycled}
                            onChange={(e) => setEditRecycled(e.target.value)}
                            className="h-8 w-16 rounded border border-primary bg-background px-2 text-right font-mono text-xs"
                          />
                        ) : (
                          `${entry.recycledPct}%`
                        )}
                      </td>
                      <td className="py-2.5 pr-4 max-w-[240px] text-xs text-muted-foreground">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label="Edit notes"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className="h-8 w-full rounded border border-primary bg-background px-2 text-xs text-foreground"
                          />
                        ) : (
                          <div>
                            <span className="block truncate">{entry.notes ?? '—'}</span>
                            {entry.submittedBy && (
                              <span className="block truncate font-mono text-[10px] text-muted-foreground/80">
                                by {entry.submittedBy}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      {canEdit && (
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => saveEdit(entry.id)}
                                aria-label="Save changes"
                                className="cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded text-primary hover:bg-secondary"
                              >
                                <Check className="size-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                aria-label="Cancel editing"
                                className="cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:bg-muted"
                              >
                                <X className="size-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => beginEdit(entry)}
                                aria-label={`Edit ${entry.material} entry from ${entry.month}`}
                                className="cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                              >
                                <Pencil className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteEntry(entry.id)}
                                aria-label={`Delete ${entry.material} entry from ${entry.month}`}
                                className="cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-destructive-surface hover:text-destructive"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredEntries.length > 20 && (
              <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
                <p className="text-xs text-muted-foreground">
                  {showAllRows
                    ? `Showing all ${filteredEntries.length} matching records.`
                    : `Showing first 20 of ${filteredEntries.length} matching records.`}
                </p>
                <button
                  type="button"
                  onClick={() => setShowAllRows((prev) => !prev)}
                  className="cursor-pointer text-xs font-semibold text-primary hover:underline underline-offset-4"
                >
                  {showAllRows ? 'Show fewer rows' : `Show all ${filteredEntries.length} rows`}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
