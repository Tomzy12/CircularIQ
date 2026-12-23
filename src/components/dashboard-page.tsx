import { useState, type CSSProperties } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  Building2,
  Calculator,
  ClipboardList,
  Download,
  FileDown,
  Leaf,
  Lightbulb,
  LogIn,
  MapPin,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Users,
} from 'lucide-react';

import {
  ACCENT_PALETTES,
  type CompanyProfile,
  type WidgetId,
} from '@/src/lib/company';
import {
  calculateSubsidiaryBreakdown,
  exportAuditCsv,
  type ComplianceItem,
  type ComplianceStatus,
  type DashboardMetrics,
  type PlasticEntry,
  type Recommendation,
  type Subsidiary,
} from '@/src/lib/circulariq';
import type { CompanyAccess } from '@/src/lib/access';
import type { EsgSocialProfile } from '@/src/lib/esg';
import { CompanyCustomizer } from './circulariq/company-customizer';
import { ComplianceAndActions } from './circulariq/compliance-and-actions';
import { DataIntake } from './circulariq/data-intake';
import { EsgSnapshot } from './circulariq/esg-snapshot';
import { PdfReportModal } from './circulariq/pdf-report-modal';
import { PlasticCalculator } from './circulariq/plastic-calculator';
import { SubsidiariesManager } from './circulariq/subsidiaries-manager';
import { TeamAccessModal } from './circulariq/team-access-modal';

export type DashboardTab = 'overview' | 'calculator' | 'data' | 'compliance' | 'esg';

interface DashboardPageProps {
  user: User | null;
  signingIn: boolean;
  onSignIn: () => void;
  companies: CompanyProfile[];
  activeCompany: CompanyProfile;
  activeAccess: CompanyAccess;
  loadingData: boolean;
  savingCompany: boolean;
  onSelectCompany: (companyId: string) => void;
  onCreateCompany: (
    data: Omit<CompanyProfile, 'id' | 'ownerId'>,
    options?: { seedSampleData?: boolean },
  ) => Promise<void>;
  onUpdateCompany: (data: Omit<CompanyProfile, 'id' | 'ownerId'>) => Promise<void>;
  onDeleteCompany: () => Promise<void>;
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
  allEntries: PlasticEntry[];
  entries: PlasticEntry[];
  subsidiaries: Subsidiary[];
  activeSubsidiaryId: string;
  savingSubsidiary: boolean;
  onSelectSubsidiary: (id: string) => void;
  onAddSubsidiary: (input: Omit<Subsidiary, 'id'>) => Promise<void>;
  onUpdateSubsidiary: (subId: string, patch: Omit<Subsidiary, 'id'>) => Promise<void>;
  onDeleteSubsidiary: (subId: string) => Promise<void>;
  compliance: ComplianceItem[];
  metrics: DashboardMetrics;
  recommendations: Recommendation[];
  onAddEntry: (entry: Omit<PlasticEntry, 'id'>) => void;
  onUpdateEntry: (id: string, patch: Partial<Omit<PlasticEntry, 'id'>>) => void;
  onAddBulkEntries: (entries: Array<Omit<PlasticEntry, 'id'>>) => void;
  onDeleteEntry: (id: string) => void;
  onUpdateComplianceStatus: (id: string, status: ComplianceStatus) => void;
  onAddComplianceItem: (item: Omit<ComplianceItem, 'id'>) => void;
  onDeleteComplianceItem: (id: string) => void;
  esgSocial: EsgSocialProfile;
  savingEsg: boolean;
  onSaveEsgSocial: (profile: EsgSocialProfile) => Promise<void>;
  onResetDemoData: () => void;
}

export function DashboardPage({
  user,
  signingIn,
  onSignIn,
  companies,
  activeCompany,
  activeAccess,
  loadingData,
  savingCompany,
  onSelectCompany,
  onCreateCompany,
  onUpdateCompany,
  onDeleteCompany,
  activeTab,
  onChangeTab,
  allEntries,
  entries,
  subsidiaries,
  activeSubsidiaryId,
  savingSubsidiary,
  onSelectSubsidiary,
  onAddSubsidiary,
  onUpdateSubsidiary,
  onDeleteSubsidiary,
  compliance,
  metrics,
  recommendations,
  onAddEntry,
  onUpdateEntry,
  onAddBulkEntries,
  onDeleteEntry,
  onUpdateComplianceStatus,
  onAddComplianceItem,
  onDeleteComplianceItem,
  esgSocial,
  savingEsg,
  onSaveEsgSocial,
  onResetDemoData,
}: DashboardPageProps) {
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [customizerMode, setCustomizerMode] = useState<'edit' | 'create' | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfScopeId, setPdfScopeId] = useState<string>('ALL');
  const [branchesModalOpen, setBranchesModalOpen] = useState(false);
  const [teamModalOpen, setTeamModalOpen] = useState(false);

  const activeSubsidiary =
    activeSubsidiaryId !== 'ALL'
      ? subsidiaries.find((s) => s.id === activeSubsidiaryId) ?? null
      : null;
  const subsidiaryRows =
    activeSubsidiaryId === 'ALL' && subsidiaries.length > 0
      ? calculateSubsidiaryBreakdown(allEntries, subsidiaries, activeCompany.eprRatePerKg)
      : [];

  const palette = ACCENT_PALETTES[activeCompany.accentColor] ?? ACCENT_PALETTES.forest;
  const themedStyle = {
    '--color-primary': palette.primary,
    '--color-primary-hover': palette.primaryHover,
    '--color-secondary': palette.softBg,
    '--color-secondary-foreground': palette.softText,
  } as CSSProperties;

  const hasWidget = (id: WidgetId) => activeCompany.visibleWidgets.includes(id);

  const kpiCount = [
    hasWidget('kpi_footprint'),
    hasWidget('kpi_recycled'),
    hasWidget('kpi_compliance'),
    hasWidget('kpi_insights'),
  ].filter(Boolean).length;

  const maxMonthlyKg = Math.max(1, ...metrics.monthlySeries.map((m) => m.totalKg));
  const latestMonthKg =
    metrics.monthlySeries.length > 0
      ? metrics.monthlySeries[metrics.monthlySeries.length - 1].totalKg
      : 0;
  const inspectedMonth =
    hoveredMonthIdx !== null
      ? metrics.monthlySeries[hoveredMonthIdx]
      : metrics.monthlySeries[metrics.monthlySeries.length - 1] ?? null;

  const effectiveMonthlyCeiling =
    activeSubsidiary && activeSubsidiary.monthlyTargetKg > 0
      ? activeSubsidiary.monthlyTargetKg
      : activeCompany.monthlyTargetKg;

  const estimatedAnnualEprFee = Math.round(metrics.totalKg * activeCompany.eprRatePerKg);
  const pcrTargetRatio =
    activeCompany.targetRecycledPct > 0
      ? Math.min(100, Math.round((metrics.avgRecycledPct / activeCompany.targetRecycledPct) * 100))
      : 100;
  const monthlyCeilingRatio =
    effectiveMonthlyCeiling > 0
      ? Math.min(100, Math.round((latestMonthKg / effectiveMonthlyCeiling) * 100))
      : 0;
  const overMonthlyCeiling =
    effectiveMonthlyCeiling > 0 && latestMonthKg > effectiveMonthlyCeiling;

  function openPdfReport(scopeId: string) {
    setPdfScopeId(scopeId);
    setPdfModalOpen(true);
  }

  function handleExportAudit() {
    const csv = exportAuditCsv(entries, subsidiaries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeSlug = activeCompany.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const scopeSlug = activeSubsidiary
      ? `-${activeSubsidiary.town.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
      : subsidiaries.length > 0
        ? '-consolidated'
        : '';
    a.href = url;
    a.download = `circulariq-${safeSlug}${scopeSlug}-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main style={themedStyle} className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      {/* Guest Sign-In Banner */}
      {!user && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-secondary/70 px-5 py-3.5 text-sm">
          <p className="text-secondary-foreground">
            <span className="font-semibold">Local preview mode.</span> Sign in with Google to save
            custom dashboards for multiple companies in the cloud.
          </p>
          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="cursor-pointer inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground whitespace-nowrap transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            <LogIn className="size-3.5" aria-hidden="true" />
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      )}

      {/* Company Switcher & Workspace Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            {activeCompany.industry} <span aria-hidden="true">·</span> {activeCompany.country}{' '}
            <span aria-hidden="true">·</span> {activeCompany.currency}
            {activeSubsidiary ? (
              <>
                {' '}
                <span aria-hidden="true">·</span>{' '}
                <span className="font-semibold text-primary">
                  Viewing {activeSubsidiary.name} ({activeSubsidiary.town})
                </span>
              </>
            ) : subsidiaries.length > 0 ? (
              <>
                {' '}
                <span aria-hidden="true">·</span> Consolidated ({subsidiaries.length} branches)
              </>
            ) : null}
            {user && !activeAccess.isOwner && (
              <>
                {' '}
                <span aria-hidden="true">·</span>{' '}
                <span className="font-semibold text-foreground">
                  {activeAccess.role === 'admin'
                    ? 'Admin'
                    : activeAccess.role === 'contributor'
                      ? 'Contributor'
                      : 'Viewer (read-only)'}
                </span>
              </>
            )}
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            {activeCompany.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Company Switcher */}
          <div className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3">
            <Building2 className="size-4 text-primary shrink-0" aria-hidden="true" />
            <label className="sr-only" htmlFor="company-switcher">
              Select company workspace
            </label>
            <select
              id="company-switcher"
              value={activeCompany.id}
              onChange={(e) => {
                if (e.target.value === '__create__') {
                  setCustomizerMode('create');
                } else {
                  onSelectCompany(e.target.value);
                }
              }}
              className="max-w-[180px] cursor-pointer bg-transparent text-xs font-semibold text-foreground focus:outline-none"
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="__create__">+ New company dashboard</option>
            </select>
          </div>

          {/* Subsidiary / Branch Scope Switcher */}
          <div className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3">
            <MapPin className="size-4 text-primary shrink-0" aria-hidden="true" />
            <label className="sr-only" htmlFor="subsidiary-switcher">
              Filter by subsidiary or consolidated view
            </label>
            <select
              id="subsidiary-switcher"
              disabled={Boolean(activeAccess.assignedSubsidiaryId)}
              value={
                activeAccess.assignedSubsidiaryId
                  ? activeAccess.assignedSubsidiaryId
                  : activeSubsidiary
                    ? activeSubsidiary.id
                    : 'ALL'
              }
              onChange={(e) => {
                if (e.target.value === '__manage__') {
                  setBranchesModalOpen(true);
                } else {
                  onSelectSubsidiary(e.target.value);
                }
              }}
              className="max-w-[190px] cursor-pointer bg-transparent text-xs font-semibold text-foreground focus:outline-none disabled:cursor-not-allowed disabled:opacity-70"
            >
              {!activeAccess.assignedSubsidiaryId && (
                <option value="ALL">
                  {subsidiaries.length > 0
                    ? `All branches (${subsidiaries.length})`
                    : 'All branches'}
                </option>
              )}
              {subsidiaries.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name} — {sub.town}
                </option>
              ))}
              {activeAccess.canManageBranches && (
                <option value="__manage__">+ Manage branches</option>
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setTeamModalOpen(true)}
            className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-muted"
          >
            <Users className="size-3.5 text-primary" aria-hidden="true" />
            Team
          </button>

          <button
            type="button"
            onClick={() => setCustomizerMode('create')}
            className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-muted"
          >
            <Plus className="size-3.5 text-primary" aria-hidden="true" />
            New company
          </button>

          {activeAccess.canManageCompany && (
            <button
              type="button"
              onClick={() => setCustomizerMode('edit')}
              className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-muted"
            >
              <SlidersHorizontal className="size-3.5 text-primary" aria-hidden="true" />
              Customize
            </button>
          )}

          {!user && (
            confirmReset ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
                <span className="text-muted-foreground">Reset sample data?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetDemoData();
                    setConfirmReset(false);
                  }}
                  className="cursor-pointer font-semibold text-clay hover:underline"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="cursor-pointer font-medium text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-muted-foreground whitespace-nowrap transition-colors hover:bg-muted hover:text-foreground"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Reset
              </button>
            )
          )}

          <button
            type="button"
            onClick={handleExportAudit}
            disabled={entries.length === 0}
            className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground whitespace-nowrap transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => openPdfReport(activeSubsidiary ? activeSubsidiary.id : 'ALL')}
            className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-primary-hover"
          >
            <FileDown className="size-3.5" aria-hidden="true" />
            Export report
          </button>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Workspace sections"
        className="mt-7 inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          onClick={() => onChangeTab('overview')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            activeTab === 'overview'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <BarChart3 className="size-4" aria-hidden="true" />
          Overview &amp; Trends
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'calculator'}
          onClick={() => onChangeTab('calculator')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            activeTab === 'calculator'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <Calculator className="size-4" aria-hidden="true" />
          Calculator
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'data'}
          onClick={() => onChangeTab('data')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            activeTab === 'data'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <ClipboardList className="size-4" aria-hidden="true" />
          Log &amp; Import ({entries.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'compliance'}
          onClick={() => onChangeTab('compliance')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            activeTab === 'compliance'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <ShieldCheck className="size-4" aria-hidden="true" />
          Compliance &amp; Actions ({recommendations.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'esg'}
          onClick={() => onChangeTab('esg')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            activeTab === 'esg'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <Leaf className="size-4" aria-hidden="true" />
          ESG Snapshot
        </button>
      </div>

      {/* Loading skeleton */}
      {loadingData ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl border border-border bg-card p-5 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="mt-8">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Customizable KPI Strip */}
              {kpiCount > 0 && (
                <section
                  aria-label="Key footprint metrics"
                  className={`grid gap-4 sm:grid-cols-2 ${
                    kpiCount >= 4
                      ? 'lg:grid-cols-4'
                      : kpiCount === 3
                        ? 'lg:grid-cols-3'
                        : kpiCount === 2
                          ? 'lg:grid-cols-2'
                          : 'lg:grid-cols-1'
                  }`}
                >
                  {hasWidget('kpi_footprint') && (
                    <div className="rounded-2xl border border-border bg-card p-5">
                      <p className="text-xs font-medium text-muted-foreground">12-month footprint</p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-foreground">
                        {metrics.totalTonnes}{' '}
                        <span className="font-sans text-base font-normal text-muted-foreground">t</span>
                      </p>
                      <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
                        {metrics.totalKg.toLocaleString()} kg logged
                      </p>
                    </div>
                  )}

                  {hasWidget('kpi_recycled') && (
                    <div className="rounded-2xl border border-border bg-secondary p-5">
                      <p className="text-xs font-medium text-secondary-foreground/80">
                        Recycled content
                      </p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-secondary-foreground">
                        {metrics.avgRecycledPct}%
                      </p>
                      <p className="mt-1 font-mono text-xs tabular-nums text-secondary-foreground/80">
                        {metrics.recycledKg.toLocaleString()} kg PCR ·{' '}
                        {metrics.virginKg.toLocaleString()} kg virgin
                      </p>
                    </div>
                  )}

                  {hasWidget('kpi_compliance') && (
                    <div className="rounded-2xl border border-border bg-sand-surface p-5">
                      <p className="text-xs font-medium text-muted-foreground">
                        Compliance readiness
                      </p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-foreground">
                        {metrics.compliancePct}%
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {metrics.metCount} met · {metrics.partlyMetCount} partial ·{' '}
                        {metrics.openCount} open
                      </p>
                    </div>
                  )}

                  {hasWidget('kpi_insights') && (
                    <div className="rounded-2xl border border-border bg-card p-5">
                      <p className="text-xs font-medium text-muted-foreground">Actionable insights</p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-foreground">
                        {recommendations.length}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {metrics.momDeltaPct === null ? (
                          'Add 2+ months for trend'
                        ) : (
                          <>
                            <span className="font-mono tabular-nums font-medium text-foreground">
                              {metrics.momDeltaPct > 0
                                ? `+${metrics.momDeltaPct}%`
                                : `${metrics.momDeltaPct}%`}
                            </span>{' '}
                            vs previous month
                          </>
                        )}
                      </p>
                    </div>
                  )}
                </section>
              )}

              {/* Optional Planning Row: Company Targets & EPR Exposure */}
              {(hasWidget('target_progress') || hasWidget('epr_exposure')) && (
                <div
                  className={`grid gap-6 ${
                    hasWidget('target_progress') && hasWidget('epr_exposure')
                      ? 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)]'
                      : ''
                  }`}
                >
                  {hasWidget('target_progress') && (
                    <section className="rounded-2xl border border-border bg-card p-6">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Target className="size-4 text-primary" aria-hidden="true" />
                          <h2 className="font-display text-lg font-bold text-foreground">
                            Company sustainability targets
                          </h2>
                        </div>
                        {activeAccess.canManageCompany && (
                          <button
                            type="button"
                            onClick={() => setCustomizerMode('edit')}
                            className="cursor-pointer text-xs font-semibold text-primary hover:underline underline-offset-4"
                          >
                            Edit targets
                          </button>
                        )}
                      </div>

                      <div className="mt-5 grid gap-5 sm:grid-cols-2">
                        <div>
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="font-medium text-foreground">
                              PCR recycled content goal
                            </span>
                            <span className="font-mono tabular-nums text-muted-foreground">
                              {metrics.avgRecycledPct}% / {activeCompany.targetRecycledPct}%
                            </span>
                          </div>
                          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${pcrTargetRatio}%` }}
                            />
                          </div>
                          <p className="mt-1.5 text-[11px] text-muted-foreground">
                            {metrics.avgRecycledPct >= activeCompany.targetRecycledPct
                              ? 'On or above annual recycled content target.'
                              : `${activeCompany.targetRecycledPct - metrics.avgRecycledPct} percentage points below target.`}
                          </p>
                        </div>

                        <div>
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="font-medium text-foreground">
                              {activeSubsidiary
                                ? `${activeSubsidiary.town} monthly ceiling`
                                : 'Latest month ceiling'}
                            </span>
                            <span className="font-mono tabular-nums text-muted-foreground">
                              {latestMonthKg.toLocaleString()} /{' '}
                              {effectiveMonthlyCeiling.toLocaleString()} kg
                            </span>
                          </div>
                          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className={`h-full rounded-full transition-all ${
                                overMonthlyCeiling ? 'bg-clay' : 'bg-primary'
                              }`}
                              style={{ width: `${monthlyCeilingRatio}%` }}
                            />
                          </div>
                          <p
                            className={`mt-1.5 text-[11px] ${
                              overMonthlyCeiling
                                ? 'font-medium text-clay'
                                : 'text-muted-foreground'
                            }`}
                          >
                            {overMonthlyCeiling
                              ? `Over monthly ceiling by ${(latestMonthKg - effectiveMonthlyCeiling).toLocaleString()} kg.`
                              : 'Within monthly plastic ceiling.'}
                          </p>
                        </div>
                      </div>
                    </section>
                  )}

                  {hasWidget('epr_exposure') && (
                    <section className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">
                          Estimated annual EPR liability
                        </p>
                        <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground sm:text-3xl">
                          {activeCompany.currency} {estimatedAnnualEprFee.toLocaleString()}
                        </p>
                        <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
                          Tariff: {activeCompany.currency} {activeCompany.eprRatePerKg}/kg
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onChangeTab('calculator')}
                        className="cursor-pointer mt-4 text-left text-xs font-semibold text-primary hover:underline underline-offset-4"
                      >
                        Simulate fee reduction in calculator
                      </button>
                    </section>
                  )}
                </div>
              )}

              {/* Consolidated Subsidiary Comparison Table */}
              {activeSubsidiaryId === 'ALL' && subsidiaries.length >= 2 && (
                <section className="rounded-2xl border border-border bg-card p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <MapPin className="size-4 text-primary" aria-hidden="true" />
                        <h2 className="font-display text-xl font-bold text-foreground">
                          Subsidiary consolidation breakdown
                        </h2>
                      </div>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        Collective footprint rolled up across {subsidiaries.length} branches. View
                        or export any town separately.
                      </p>
                    </div>
                    {activeAccess.canManageBranches && (
                      <button
                        type="button"
                        onClick={() => setBranchesModalOpen(true)}
                        className="cursor-pointer inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground whitespace-nowrap transition-colors hover:bg-muted"
                      >
                        Manage branches
                      </button>
                    )}
                  </div>

                  <div className="mt-5 overflow-x-auto">
                    <table className="w-full min-w-[740px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                          <th className="py-2.5 pr-4">Branch / Subsidiary</th>
                          <th className="py-2.5 pr-4">Town</th>
                          <th className="py-2.5 pr-4 text-right">12-mo Total (kg)</th>
                          <th className="py-2.5 pr-4 text-right">Share</th>
                          <th className="py-2.5 pr-4 text-right">PCR %</th>
                          <th className="py-2.5 pr-4 text-right">Latest vs Ceiling</th>
                          <th className="py-2.5 pr-4 text-right">Est. EPR ({activeCompany.currency})</th>
                          <th className="py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {subsidiaryRows.map((row) => (
                          <tr key={row.subsidiary.id} className="hover:bg-muted/40 transition-colors">
                            <td className="py-3 pr-4 font-medium text-foreground whitespace-nowrap">
                              {row.subsidiary.name}
                              {row.subsidiary.isHeadquarters && (
                                <span className="ml-1.5 text-xs font-normal text-primary">
                                  · HQ
                                </span>
                              )}
                            </td>
                            <td className="py-3 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                              {row.subsidiary.town}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs font-semibold tabular-nums text-foreground">
                              {row.totalKg.toLocaleString()}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-muted-foreground">
                              {row.sharePct}%
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-foreground">
                              {row.avgRecycledPct}%
                            </td>
                            <td
                              className={`py-3 pr-4 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                                row.isOverTarget ? 'font-semibold text-clay' : 'text-muted-foreground'
                              }`}
                            >
                              {row.subsidiary.monthlyTargetKg > 0
                                ? `${row.latestMonthKg.toLocaleString()} / ${row.subsidiary.monthlyTargetKg.toLocaleString()} kg`
                                : `${row.latestMonthKg.toLocaleString()} kg`}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-foreground">
                              {row.estimatedEprFee.toLocaleString()}
                            </td>
                            <td className="py-3 text-right whitespace-nowrap">
                              {row.isUnassigned ? (
                                <span className="text-[11px] text-muted-foreground">
                                  Legacy rows
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-3 text-xs font-semibold">
                                  <button
                                    type="button"
                                    onClick={() => onSelectSubsidiary(row.subsidiary.id)}
                                    className="cursor-pointer text-primary hover:underline underline-offset-4"
                                  >
                                    View
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openPdfReport(row.subsidiary.id)}
                                    className="cursor-pointer text-foreground hover:text-primary hover:underline underline-offset-4 whitespace-nowrap"
                                  >
                                    Report
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-border bg-secondary/40 text-xs font-semibold text-foreground">
                          <td className="py-3 pr-4">Consolidated Group Total</td>
                          <td className="py-3 pr-4 text-muted-foreground">
                            {subsidiaries.length} branches
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">
                            {metrics.totalKg.toLocaleString()}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">100%</td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">
                            {metrics.avgRecycledPct}%
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums text-muted-foreground">
                            —
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">
                            {estimatedAnnualEprFee.toLocaleString()}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openPdfReport('ALL')}
                              className="cursor-pointer text-xs font-semibold text-primary hover:underline underline-offset-4 whitespace-nowrap"
                            >
                              Group report
                            </button>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </section>
              )}

              {/* 12-Month Stacked Bar Chart */}
              {hasWidget('chart_monthly') && (
                <section className="rounded-2xl border border-border bg-card p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="font-display text-xl font-bold text-foreground">
                        Monthly plastic trend
                      </h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        Virgin versus recycled plastic mass over the past 12 months.
                      </p>
                    </div>

                    {inspectedMonth && (
                      <div className="text-right">
                        <p className="text-xs font-medium text-muted-foreground">
                          {inspectedMonth.fullLabel}
                          {inspectedMonth.isSpike ? (
                            <span className="ml-1.5 font-semibold text-clay">· Spike flagged</span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
                          {inspectedMonth.totalKg.toLocaleString()} kg{' '}
                          <span className="font-normal text-muted-foreground">
                            ({inspectedMonth.recycledKg.toLocaleString()} kg recycled)
                          </span>
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-block size-3 rounded-sm bg-primary" aria-hidden="true" />
                      Virgin plastic
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-block size-3 rounded-sm bg-sand" aria-hidden="true" />
                      Recycled content (PCR)
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-block size-3 rounded-sm bg-clay" aria-hidden="true" />
                      Spike above monthly average
                    </span>
                  </div>

                  {metrics.totalKg === 0 ? (
                    <div className="mt-6 rounded-xl border border-dashed border-border bg-background/60 p-10 text-center">
                      <p className="font-display text-base font-bold text-foreground">
                        No monthly data yet for {activeCompany.name}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Log your first entry, import a CSV spreadsheet, or estimate your footprint
                        using the calculator.
                      </p>
                      <div className="mt-4 flex flex-wrap justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => onChangeTab('data')}
                          className="cursor-pointer inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
                        >
                          Log first entry
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeTab('calculator')}
                          className="cursor-pointer inline-flex h-10 items-center rounded-lg border border-border bg-card px-5 text-sm font-medium text-foreground hover:bg-muted"
                        >
                          Open calculator
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-6 flex h-60 items-end gap-2 sm:gap-3">
                      {metrics.monthlySeries.map((m, i) => {
                        const totalPct =
                          m.totalKg > 0 ? Math.max(5, (m.totalKg / maxMonthlyKg) * 100) : 0;
                        const recycledShare = m.totalKg > 0 ? (m.recycledKg / m.totalKg) * 100 : 0;
                        const isFocused = hoveredMonthIdx === i;
                        return (
                          <button
                            key={m.month}
                            type="button"
                            onMouseEnter={() => setHoveredMonthIdx(i)}
                            onMouseLeave={() => setHoveredMonthIdx(null)}
                            onFocus={() => setHoveredMonthIdx(i)}
                            onBlur={() => setHoveredMonthIdx(null)}
                            aria-label={`${m.fullLabel}: ${m.totalKg.toLocaleString()} kg total, ${m.recycledKg.toLocaleString()} kg recycled`}
                            className="cursor-pointer flex h-full flex-1 flex-col items-center justify-end gap-2"
                          >
                            <div className="flex w-full flex-1 items-end">
                              {totalPct > 0 ? (
                                <div
                                  className={`flex w-full flex-col justify-end overflow-hidden rounded-t-md transition-opacity ${
                                    m.isSpike ? 'bg-clay' : 'bg-primary'
                                  } ${
                                    hoveredMonthIdx === null || isFocused
                                      ? 'opacity-95'
                                      : 'opacity-45'
                                  }`}
                                  style={{ height: `${totalPct}%` }}
                                >
                                  <div
                                    className="w-full bg-sand"
                                    style={{ height: `${recycledShare}%` }}
                                  />
                                </div>
                              ) : (
                                <div className="h-1 w-full rounded bg-muted" />
                              )}
                            </div>
                            <span
                              className={`font-mono text-[11px] tabular-nums ${
                                isFocused
                                  ? 'font-semibold text-foreground'
                                  : 'text-muted-foreground'
                              }`}
                            >
                              {m.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Polymer & Category Breakdowns */}
              {(hasWidget('breakdown_polymer') ||
                hasWidget('breakdown_category') ||
                hasWidget('top_recommendation')) && (
                <div
                  className={`grid gap-6 ${
                    hasWidget('breakdown_polymer') &&
                    (hasWidget('breakdown_category') || hasWidget('top_recommendation'))
                      ? 'lg:grid-cols-2'
                      : ''
                  }`}
                >
                  {hasWidget('breakdown_polymer') && (
                    <section className="rounded-2xl border border-border bg-card p-6">
                      <h2 className="font-display text-xl font-bold text-foreground">
                        Footprint by polymer
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Identify high-volume resins and hard-to-recycle multi-layer plastics.
                      </p>
                      {metrics.byPolymer.length === 0 ? (
                        <p className="mt-6 text-sm text-muted-foreground">
                          No polymer records logged yet.
                        </p>
                      ) : (
                        <div className="mt-6 space-y-4">
                          {metrics.byPolymer.map((row) => (
                            <div key={row.material}>
                              <div className="flex items-center justify-between text-sm">
                                <span
                                  className={`font-medium ${
                                    row.material === 'Multi-layer'
                                      ? 'text-clay'
                                      : 'text-foreground'
                                  }`}
                                >
                                  {row.material}
                                  {row.material === 'Multi-layer' && (
                                    <span className="ml-1.5 text-xs font-normal text-clay">
                                      · low recyclability
                                    </span>
                                  )}
                                </span>
                                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                                  {row.weightKg.toLocaleString()} kg ({row.sharePct}%)
                                </span>
                              </div>
                              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                                <div
                                  className={`h-full rounded-full ${
                                    row.material === 'Multi-layer' ? 'bg-clay' : 'bg-primary'
                                  }`}
                                  style={{ width: `${row.sharePct}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {(hasWidget('breakdown_category') || hasWidget('top_recommendation')) && (
                    <section className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6">
                      {hasWidget('breakdown_category') && (
                        <div>
                          <h2 className="font-display text-xl font-bold text-foreground">
                            Footprint by packaging format
                          </h2>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Pinpoint which product formats drive your total plastic mass.
                          </p>
                          {metrics.byCategory.length === 0 ? (
                            <p className="mt-6 text-sm text-muted-foreground">
                              No packaging format records logged yet.
                            </p>
                          ) : (
                            <div className="mt-6 space-y-4">
                              {metrics.byCategory.map((row) => (
                                <div key={row.category}>
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="font-medium text-foreground">
                                      {row.category}
                                    </span>
                                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                                      {row.weightKg.toLocaleString()} kg ({row.sharePct}%)
                                    </span>
                                  </div>
                                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                                    <div
                                      className="h-full rounded-full bg-primary/80"
                                      style={{ width: `${row.sharePct}%` }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {hasWidget('top_recommendation') && recommendations[0] && (
                        <div
                          className={`flex items-start justify-between gap-4 ${
                            hasWidget('breakdown_category')
                              ? 'mt-6 border-t border-border pt-5'
                              : ''
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <Lightbulb
                              className="mt-0.5 size-4 shrink-0 text-primary"
                              aria-hidden="true"
                            />
                            <div className="text-xs leading-relaxed">
                              <p className="font-semibold text-foreground">Top recommendation</p>
                              <p className="mt-0.5 text-muted-foreground">
                                {recommendations[0].title}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onChangeTab('compliance')}
                            className="cursor-pointer shrink-0 text-xs font-semibold text-primary hover:underline underline-offset-4 whitespace-nowrap"
                          >
                            View all
                          </button>
                        </div>
                      )}
                    </section>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'calculator' && (
            <PlasticCalculator
              key={`${activeCompany.id}-${activeCompany.currency}-${activeCompany.eprRatePerKg}-${activeSubsidiaryId}-${activeAccess.assignedSubsidiaryId ?? 'all'}-${activeAccess.canEditData}`}
              companyId={activeCompany.id}
              currency={activeCompany.currency}
              defaultEprRate={activeCompany.eprRatePerKg}
              subsidiaries={subsidiaries}
              defaultSubsidiaryId={activeSubsidiary ? activeSubsidiary.id : ''}
              assignedSubsidiaryId={activeAccess.assignedSubsidiaryId}
              canSendToTracker={activeAccess.canEditData}
              onSendToTracker={onAddBulkEntries}
            />
          )}

          {activeTab === 'data' && (
            <DataIntake
              entries={entries}
              subsidiaries={subsidiaries}
              activeSubsidiaryId={activeSubsidiary ? activeSubsidiary.id : 'ALL'}
              canEdit={activeAccess.canEditData}
              canManageBranches={activeAccess.canManageBranches}
              assignedSubsidiaryId={activeAccess.assignedSubsidiaryId}
              onOpenManageBranches={() => setBranchesModalOpen(true)}
              onAddEntry={onAddEntry}
              onUpdateEntry={onUpdateEntry}
              onAddBulkEntries={onAddBulkEntries}
              onDeleteEntry={onDeleteEntry}
            />
          )}

          {activeTab === 'compliance' && (
            <ComplianceAndActions
              company={activeCompany}
              metrics={metrics}
              compliance={compliance}
              recommendations={recommendations}
              canEdit={activeAccess.canEditCompliance}
              onUpdateStatus={onUpdateComplianceStatus}
              onAddCompliance={onAddComplianceItem}
              onDeleteCompliance={onDeleteComplianceItem}
              onOpenPdfModal={() => openPdfReport(activeSubsidiary ? activeSubsidiary.id : 'ALL')}
            />
          )}
          {activeTab === 'esg' && (
            <EsgSnapshot
              company={activeCompany}
              entries={entries}
              metrics={metrics}
              compliance={compliance}
              social={esgSocial}
              savingSocial={savingEsg}
              canEdit={activeAccess.canEditEsg}
              onSaveSocial={onSaveEsgSocial}
              onOpenPdfModal={() => openPdfReport(activeSubsidiary ? activeSubsidiary.id : 'ALL')}
            />
          )}
        </div>
      )}

      {/* Branded PDF Report Builder Modal */}
      {pdfModalOpen && (
        <PdfReportModal
          company={activeCompany}
          entries={allEntries}
          subsidiaries={subsidiaries}
          initialScopeId={pdfScopeId}
          compliance={compliance}
          esgSocial={esgSocial}
          defaultPreparedBy={user?.displayName ?? ''}
          onClose={() => setPdfModalOpen(false)}
        />
      )}

      {/* Subsidiaries & Town Branches Manager Modal */}
      {branchesModalOpen && (
        <SubsidiariesManager
          companyName={activeCompany.name}
          subsidiaries={subsidiaries}
          entries={allEntries}
          saving={savingSubsidiary}
          onAdd={onAddSubsidiary}
          onUpdate={onUpdateSubsidiary}
          onDelete={onDeleteSubsidiary}
          onClose={() => setBranchesModalOpen(false)}
        />
      )}

      {/* Team & Role-Based Access Modal */}
      {teamModalOpen && (
        <TeamAccessModal
          company={activeCompany}
          subsidiaries={subsidiaries}
          access={activeAccess}
          isSignedIn={Boolean(user)}
          currentUserEmail={user?.email}
          onSignIn={onSignIn}
          onClose={() => setTeamModalOpen(false)}
        />
      )}

      {/* Company Customizer Modal */}
      {customizerMode && (
        <CompanyCustomizer
          mode={customizerMode}
          company={activeCompany}
          canDelete={activeAccess.isOwner && companies.length > 1}
          saving={savingCompany}
          onClose={() => setCustomizerMode(null)}
          onSave={async (data, options) => {
            if (customizerMode === 'create') {
              await onCreateCompany(data, options);
            } else {
              await onUpdateCompany(data);
            }
          }}
          onDelete={customizerMode === 'edit' && activeAccess.isOwner ? onDeleteCompany : undefined}
        />
      )}
    </main>
  );
}
