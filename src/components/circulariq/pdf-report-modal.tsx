import { useMemo, useState, type FormEvent } from 'react';
import { Braces, Check, FileDown, FileSpreadsheet, FileText, X } from 'lucide-react';

import type { CompanyProfile } from '@/src/lib/company';
import type { EsgSocialProfile } from '@/src/lib/esg';
import {
  REPORT_PRESETS,
  generateCircularIqPdfReport,
  type PdfReportOptions,
} from '@/src/lib/pdf-report';
import {
  exportExcelReportWorkbook,
  exportJsonReport,
} from '@/src/lib/report-exports';
import {
  calculateMetrics,
  generateRecommendations,
  type ComplianceItem,
  type PlasticEntry,
  type Subsidiary,
} from '@/src/lib/circulariq';

interface PdfReportModalProps {
  company: CompanyProfile;
  entries: PlasticEntry[];
  subsidiaries: Subsidiary[];
  initialScopeId?: string; // 'ALL' or subId
  compliance: ComplianceItem[];
  esgSocial: EsgSocialProfile;
  defaultPreparedBy?: string;
  onClose: () => void;
}

export function PdfReportModal({
  company,
  entries,
  subsidiaries,
  initialScopeId = 'ALL',
  compliance,
  esgSocial,
  defaultPreparedBy = '',
  onClose,
}: PdfReportModalProps) {
  const validInitialScope =
    initialScopeId !== 'ALL' && subsidiaries.some((s) => s.id === initialScopeId)
      ? initialScopeId
      : 'ALL';
  const [scopeId, setScopeId] = useState<string>(validInitialScope);
  const [selectedPreset, setSelectedPreset] = useState<string>(REPORT_PRESETS[0].id);
  const [options, setOptions] = useState<PdfReportOptions>({
    ...REPORT_PRESETS[0].options,
    includeSubsidiaryBreakdown: true,
    preparedBy: defaultPreparedBy,
    executiveNote: '',
  });
  const [generating, setGenerating] = useState(false);
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scopeSubsidiary = useMemo(
    () => (scopeId !== 'ALL' ? subsidiaries.find((s) => s.id === scopeId) : undefined),
    [scopeId, subsidiaries],
  );

  const scopedEntries = useMemo(
    () =>
      scopeSubsidiary
        ? entries.filter((e) => e.subsidiaryId === scopeSubsidiary.id)
        : entries,
    [entries, scopeSubsidiary],
  );

  const scopedMetrics = useMemo(
    () => calculateMetrics(scopedEntries, compliance),
    [scopedEntries, compliance],
  );

  const scopedRecommendations = useMemo(
    () => generateRecommendations(scopedEntries, compliance, scopedMetrics),
    [scopedEntries, compliance, scopedMetrics],
  );

  function selectPreset(presetId: string) {
    const preset = REPORT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPreset(presetId);
    setOptions((prev) => ({
      ...prev,
      ...preset.options,
    }));
    setDownloadedFile(null);
  }

  function toggleSection(
    key:
      | 'includeExecutiveSummary'
      | 'includeSubsidiaryBreakdown'
      | 'includeEsgSnapshot'
      | 'includeComplianceScorecard'
      | 'includeMonthlyTrend'
      | 'includeBreakdowns'
      | 'includeComplianceRegister'
      | 'includeRecommendations',
  ) {
    setSelectedPreset('custom');
    setOptions((prev) => ({ ...prev, [key]: !(prev[key] ?? false) }));
    setDownloadedFile(null);
  }

  async function handleDownload(e: FormEvent) {
    e.preventDefault();
    const anyIncluded =
      options.includeExecutiveSummary ||
      options.includeSubsidiaryBreakdown ||
      options.includeEsgSnapshot ||
      options.includeComplianceScorecard ||
      options.includeMonthlyTrend ||
      options.includeBreakdowns ||
      options.includeComplianceRegister ||
      options.includeRecommendations;

    if (!anyIncluded) {
      setError('Select at least one section to include in the PDF.');
      return;
    }

    setError(null);
    setGenerating(true);
    try {
      const filename = await generateCircularIqPdfReport({
        company,
        entries: scopedEntries,
        subsidiaries,
        scopeSubsidiary,
        metrics: scopedMetrics,
        compliance,
        recommendations: scopedRecommendations,
        esgSocial,
        options,
      });
      setDownloadedFile(filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate the PDF report.');
    } finally {
      setGenerating(false);
    }
  }

  function handleExportExcel() {
    setError(null);
    try {
      const filename = exportExcelReportWorkbook({
        company,
        entries: scopedEntries,
        subsidiaries,
        scopeSubsidiary,
        metrics: scopedMetrics,
        compliance,
        recommendations: scopedRecommendations,
        esgSocial,
        preparedBy: options.preparedBy,
      });
      setDownloadedFile(filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not export the Excel workbook.');
    }
  }

  function handleExportJson() {
    setError(null);
    try {
      const filename = exportJsonReport({
        company,
        entries: scopedEntries,
        subsidiaries,
        scopeSubsidiary,
        metrics: scopedMetrics,
        compliance,
        recommendations: scopedRecommendations,
        esgSocial,
        preparedBy: options.preparedBy,
      });
      setDownloadedFile(filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not export the JSON report.');
    }
  }

  const sections: Array<{
    key:
      | 'includeExecutiveSummary'
      | 'includeSubsidiaryBreakdown'
      | 'includeEsgSnapshot'
      | 'includeComplianceScorecard'
      | 'includeBreakdowns'
      | 'includeMonthlyTrend'
      | 'includeComplianceRegister'
      | 'includeRecommendations';
    label: string;
    detail: string;
  }> = [
    {
      key: 'includeExecutiveSummary',
      label: 'Executive Summary KPIs',
      detail: 'Footprint tonnage, PCR %, readiness score, and EPR liability.',
    },
    ...(scopeId === 'ALL' && subsidiaries.length > 0
      ? [
          {
            key: 'includeSubsidiaryBreakdown' as const,
            label: 'Subsidiary Comparison Table',
            detail: `Side-by-side totals and EPR fees across ${subsidiaries.length} branches.`,
          },
        ]
      : []),
    {
      key: 'includeEsgSnapshot',
      label: 'Packaging ESG Snapshot (E/S/G)',
      detail: 'Environmental, collector social impact, and governance scores.',
    },
    {
      key: 'includeComplianceScorecard',
      label: 'Compliance Readiness Scorecard',
      detail: 'Weighted dimension scores and framework breakdown.',
    },
    {
      key: 'includeBreakdowns',
      label: 'Polymer & Packaging Breakdowns',
      detail: 'Resin and format shares with recyclability notes.',
    },
    {
      key: 'includeMonthlyTrend',
      label: '12-Month Footprint Trend Table',
      detail: 'Virgin vs. recycled mass by month with spike flags.',
    },
    {
      key: 'includeComplianceRegister',
      label: 'EPR Compliance Register',
      detail: 'Tracked obligations, owners, statuses, and due dates.',
    },
    {
      key: 'includeRecommendations',
      label: 'Prioritised Reduction Actions',
      detail: 'Ranked next steps and estimated annual savings.',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileText className="size-5 text-primary" aria-hidden="true" />
            <div>
              <h2 id="pdf-modal-title" className="font-display text-lg font-bold text-foreground">
                Download report
              </h2>
              <p className="text-xs text-muted-foreground">
                {scopeSubsidiary
                  ? `${scopeSubsidiary.name} (${scopeSubsidiary.town}) · ${scopedEntries.length} records · PDF, Excel, or JSON`
                  : subsidiaries.length > 0
                    ? `Consolidated Group (${subsidiaries.length} branches) · ${scopedEntries.length} records · PDF, Excel, or JSON`
                    : `${company.name} (${company.country}) · PDF, Excel, or JSON`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Form Body */}
        <form id="pdf-report-form" onSubmit={handleDownload} className="overflow-y-auto px-6 py-5 space-y-5">
          {/* Entity / Subsidiary Scope Picker */}
          {subsidiaries.length > 0 && (
            <label className="block text-xs font-semibold text-foreground">
              Report entity scope
              <select
                value={scopeId}
                onChange={(e) => {
                  setScopeId(e.target.value);
                  setDownloadedFile(null);
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground"
              >
                <option value="ALL">
                  Consolidated Group — All {subsidiaries.length} branches ({entries.length} records)
                </option>
                {subsidiaries.map((sub) => {
                  const count = entries.filter((e) => e.subsidiaryId === sub.id).length;
                  return (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} — {sub.town} ({count} record{count === 1 ? '' : 's'})
                    </option>
                  );
                })}
              </select>
              <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                Showing {scopedMetrics.totalTonnes} t logged ({scopedMetrics.avgRecycledPct}% PCR) for this selection.
              </span>
            </label>
          )}

          {/* Report Presets */}
          <div>
            <p className="text-xs font-semibold text-foreground">Report focus</p>
            <div className="mt-2 grid gap-2">
              {REPORT_PRESETS.map((preset) => {
                const active = selectedPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectPreset(preset.id)}
                    className={`cursor-pointer rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-primary bg-secondary/60 text-foreground'
                        : 'border-border bg-background/60 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <p className="text-xs font-semibold text-foreground">{preset.label}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{preset.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title & Metadata */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
              Report title
              <input
                type="text"
                required
                maxLength={100}
                value={options.title}
                onChange={(e) => setOptions((prev) => ({ ...prev, title: e.target.value }))}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
              Prepared by (optional)
              <input
                type="text"
                maxLength={80}
                placeholder="e.g. Sustainability Manager"
                value={options.preparedBy ?? ''}
                onChange={(e) => setOptions((prev) => ({ ...prev, preparedBy: e.target.value }))}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
              Executive note / context (optional)
              <textarea
                rows={2}
                maxLength={240}
                placeholder="Short summary for board reviewers, PRO auditors, or buyers..."
                value={options.executiveNote ?? ''}
                onChange={(e) => setOptions((prev) => ({ ...prev, executiveNote: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
          </div>

          {/* Section Toggles */}
          <div className="border-t border-border pt-4">
            <p className="text-xs font-semibold text-foreground">Sections included in PDF</p>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              {sections.map((sec) => {
                const checked = Boolean(options[sec.key]);
                return (
                  <label
                    key={sec.key}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                      checked
                        ? 'border-primary/40 bg-secondary/40 text-foreground'
                        : 'border-border bg-background text-muted-foreground'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSection(sec.key)}
                      className="mt-0.5 size-4 accent-primary"
                    />
                    <span>
                      <span className="font-semibold text-foreground">{sec.label}</span>
                      <span className="block mt-0.5 text-[11px] text-muted-foreground">
                        {sec.detail}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          {downloadedFile && (
            <p role="status" className="flex items-start gap-2 rounded-lg bg-secondary px-3.5 py-2.5 text-xs font-medium text-secondary-foreground">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>Downloaded <span className="font-mono">{downloadedFile}</span></span>
            </p>
          )}
        </form>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border bg-background/60 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground whitespace-nowrap shrink-0 hover:bg-muted"
          >
            Close
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-semibold text-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-muted"
            >
              <Braces className="size-3.5 text-primary" aria-hidden="true" />
              JSON
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-semibold text-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-muted"
            >
              <FileSpreadsheet className="size-3.5 text-primary" aria-hidden="true" />
              Excel (.xlsx)
            </button>
            <button
              type="submit"
              form="pdf-report-form"
              disabled={generating}
              className="cursor-pointer inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              <FileDown className="size-4" aria-hidden="true" />
              {generating ? 'Generating...' : 'Download PDF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
