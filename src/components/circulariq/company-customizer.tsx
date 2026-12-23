import { useState, type FormEvent } from 'react';
import { Building2, Check, Plus, Trash2, X } from 'lucide-react';

import {
  ACCENT_COLORS,
  ACCENT_PALETTES,
  CURRENCIES,
  DASHBOARD_WIDGETS,
  DEFAULT_WIDGETS,
  INDUSTRIES,
  type AccentColorKey,
  type CompanyIndustry,
  type CompanyProfile,
  type CurrencyCode,
  type WidgetId,
} from '@/src/lib/company';

interface CompanyCustomizerProps {
  mode: 'edit' | 'create';
  company: CompanyProfile;
  canDelete: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (
    data: Omit<CompanyProfile, 'id' | 'ownerId'>,
    options?: { seedSampleData?: boolean },
  ) => Promise<void>;
  onDelete?: () => Promise<void>;
}

const PRESET_TEMPLATES: Array<{
  label: string;
  widgets: WidgetId[];
  industry: CompanyIndustry;
  accent: AccentColorKey;
}> = [
  {
    label: 'Full executive view',
    widgets: [...DEFAULT_WIDGETS],
    industry: 'Beverage & Bottling',
    accent: 'forest',
  },
  {
    label: 'Compliance & EPR focus',
    widgets: [
      'kpi_footprint',
      'kpi_compliance',
      'epr_exposure',
      'target_progress',
      'breakdown_polymer',
      'top_recommendation',
    ],
    industry: 'Manufacturing',
    accent: 'slate',
  },
  {
    label: 'Operations & targets',
    widgets: [
      'kpi_footprint',
      'kpi_recycled',
      'target_progress',
      'chart_monthly',
      'breakdown_category',
    ],
    industry: 'Retail & Logistics',
    accent: 'ocean',
  },
];

export function CompanyCustomizer({
  mode,
  company,
  canDelete,
  saving,
  onClose,
  onSave,
  onDelete,
}: CompanyCustomizerProps) {
  const [name, setName] = useState(mode === 'create' ? '' : company.name);
  const [industry, setIndustry] = useState<CompanyIndustry>(company.industry);
  const [country, setCountry] = useState(company.country);
  const [currency, setCurrency] = useState<CurrencyCode>(company.currency);
  const [eprRatePerKg, setEprRatePerKg] = useState(String(company.eprRatePerKg));
  const [targetRecycledPct, setTargetRecycledPct] = useState(String(company.targetRecycledPct));
  const [monthlyTargetKg, setMonthlyTargetKg] = useState(String(company.monthlyTargetKg));
  const [accentColor, setAccentColor] = useState<AccentColorKey>(company.accentColor);
  const [visibleWidgets, setVisibleWidgets] = useState<WidgetId[]>(company.visibleWidgets);
  const [seedSampleData, setSeedSampleData] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleWidget(id: WidgetId) {
    setVisibleWidgets((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev; // Keep at least one widget visible
        return prev.filter((w) => w !== id);
      }
      return [...prev, id];
    });
  }

  function applyTemplate(tpl: (typeof PRESET_TEMPLATES)[number]) {
    setVisibleWidgets(tpl.widgets);
    setAccentColor(tpl.accent);
    if (mode === 'create') {
      setIndustry(tpl.industry);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a company name.');
      return;
    }
    setError(null);
    try {
      await onSave(
        {
          name: name.trim(),
          industry,
          country: country.trim() || 'Kenya',
          currency,
          eprRatePerKg: Math.max(0, Number(eprRatePerKg) || 0),
          targetRecycledPct: Math.min(100, Math.max(0, Number(targetRecycledPct) || 0)),
          monthlyTargetKg: Math.max(0, Number(monthlyTargetKg) || 0),
          accentColor,
          visibleWidgets,
        },
        { seedSampleData },
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save company dashboard.');
    }
  }

  const groups = ['KPI Strip', 'Planning', 'Analytics'] as const;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customizer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            {mode === 'create' ? (
              <Plus className="size-5 text-primary" aria-hidden="true" />
            ) : (
              <Building2 className="size-5 text-primary" aria-hidden="true" />
            )}
            <div>
              <h2 id="customizer-title" className="font-display text-lg font-bold text-foreground">
                {mode === 'create' ? 'Create company dashboard' : 'Customize company dashboard'}
              </h2>
              <p className="text-xs text-muted-foreground">
                Tailor branding, targets, currency, and visible modules for this organization.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customizer"
            className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form id="company-customizer-form" onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Quick Layout Templates */}
          <div>
            <p className="text-xs font-semibold text-foreground">Starter layout presets</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESET_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="cursor-pointer rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary/50"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Company Profile */}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
              Company name
              <input
                type="text"
                required
                maxLength={80}
                placeholder="e.g. Rift Valley Foods Ltd"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              />
            </label>

            <label className="block text-xs font-medium text-muted-foreground">
              Industry sector
              <select
                value={industry}
                onChange={(e) => setIndustry(e.target.value as CompanyIndustry)}
                className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              >
                {INDUSTRIES.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-muted-foreground">
              Country / market
              <input
                type="text"
                maxLength={60}
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              />
            </label>
          </div>

          {/* Targets & Currency */}
          <div className="border-t border-border pt-5">
            <p className="text-xs font-semibold text-foreground">Targets &amp; EPR tariff</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <label className="block text-xs font-medium text-muted-foreground">
                Currency
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                EPR rate ({currency}/kg)
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={eprRatePerKg}
                  onChange={(e) => setEprRatePerKg(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2.5 font-mono text-xs tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Target PCR (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={targetRecycledPct}
                  onChange={(e) => setTargetRecycledPct(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2.5 font-mono text-xs tabular-nums text-foreground"
                />
              </label>

              <label className="block text-xs font-medium text-muted-foreground">
                Monthly ceiling (kg)
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={monthlyTargetKg}
                  onChange={(e) => setMonthlyTargetKg(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2.5 font-mono text-xs tabular-nums text-foreground"
                />
              </label>
            </div>
          </div>

          {/* Dashboard Brand Accent */}
          <div className="border-t border-border pt-5">
            <p className="text-xs font-semibold text-foreground">Workspace accent theme</p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {ACCENT_COLORS.map((key) => {
                const pal = ACCENT_PALETTES[key];
                const active = accentColor === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAccentColor(key)}
                    className={`cursor-pointer inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'border-foreground bg-muted text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <span
                      className="inline-flex size-4 items-center justify-center rounded-sm text-white"
                      style={{ backgroundColor: pal.primary }}
                    >
                      {active && <Check className="size-3" />}
                    </span>
                    {pal.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visible Dashboard Widgets */}
          <div className="border-t border-border pt-5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">Visible dashboard modules</p>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {visibleWidgets.length} of {DASHBOARD_WIDGETS.length} enabled
              </span>
            </div>

            <div className="mt-3 space-y-4">
              {groups.map((group) => (
                <div key={group}>
                  <p className="text-[11px] font-medium text-muted-foreground">{group}</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {DASHBOARD_WIDGETS.filter((w) => w.group === group).map((widget) => {
                      const checked = visibleWidgets.includes(widget.id);
                      return (
                        <label
                          key={widget.id}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                            checked
                              ? 'border-primary/40 bg-secondary/50 text-foreground'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleWidget(widget.id)}
                            className="size-4 accent-primary"
                          />
                          <span>{widget.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {mode === 'create' && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-background/70 p-3.5 text-xs">
              <input
                type="checkbox"
                checked={seedSampleData}
                onChange={(e) => setSeedSampleData(e.target.checked)}
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                <span className="font-semibold text-foreground">
                  Start with sample plastic &amp; EPR compliance records
                </span>
                <span className="block mt-0.5 text-muted-foreground">
                  Uncheck this if you want a blank ledger ready for your company&apos;s own CSV upload.
                </span>
              </span>
            </label>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          )}
        </form>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/60 px-6 py-4">
          <div>
            {mode === 'edit' && canDelete && onDelete && (
              confirmDelete ? (
                <div className="inline-flex items-center gap-2 text-xs">
                  <span className="text-destructive font-medium">Delete company?</span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      await onDelete();
                      onClose();
                    }}
                    className="cursor-pointer font-semibold text-destructive underline"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium text-destructive hover:underline"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete workspace
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="company-customizer-form"
              disabled={saving}
              className="cursor-pointer inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : mode === 'create'
                  ? 'Create company'
                  : 'Save changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
