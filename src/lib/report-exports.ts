import * as XLSX from 'xlsx';

import type { CompanyProfile } from './company';
import { assessCompliance } from './compliance-check';
import { calculateEsgSummary, EMPTY_ESG_SOCIAL, type EsgSocialProfile } from './esg';
import { mapEsgToFrameworks } from './esg-frameworks';
import {
  calculateSubsidiaryBreakdown,
  getSubsidiaryById,
  type ComplianceItem,
  type DashboardMetrics,
  type PlasticEntry,
  type Recommendation,
  type Subsidiary,
} from './circulariq';

export interface StructuredExportParams {
  company: CompanyProfile;
  entries: PlasticEntry[];
  subsidiaries: Subsidiary[];
  scopeSubsidiary?: Subsidiary;
  metrics: DashboardMetrics;
  compliance: ComplianceItem[];
  recommendations: Recommendation[];
  esgSocial?: EsgSocialProfile;
  preparedBy?: string;
}

function buildFilenameBase(company: CompanyProfile, scopeSubsidiary?: Subsidiary, isConsolidated?: boolean): string {
  const companySlug = company.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const branchSlug = scopeSubsidiary
    ? `-${scopeSubsidiary.town.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
    : isConsolidated
      ? '-consolidated'
      : '';
  return `circulariq-${companySlug || 'company'}${branchSlug}-report-${new Date().toISOString().slice(0, 10)}`;
}

export function exportExcelReportWorkbook(params: StructuredExportParams): string {
  const {
    company,
    entries,
    subsidiaries,
    scopeSubsidiary,
    metrics,
    compliance,
    recommendations,
    esgSocial = EMPTY_ESG_SOCIAL,
    preparedBy = '',
  } = params;

  const isConsolidated = !scopeSubsidiary && subsidiaries.length > 0;
  const assessment = assessCompliance(compliance, metrics, company);
  const esg = calculateEsgSummary({ company, entries, metrics, compliance, social: esgSocial });
  const frameworks = mapEsgToFrameworks({
    company,
    metrics,
    compliance,
    esgProfile: esgSocial,
    esgSummary: esg,
  });

  const wb = XLSX.utils.book_new();

  // Sheet 1: Executive Summary
  const scopeLabel = scopeSubsidiary
    ? `${scopeSubsidiary.name} (${scopeSubsidiary.town})`
    : isConsolidated
      ? `Consolidated Group (${subsidiaries.length} branches)`
      : company.name;

  const summarySheet = XLSX.utils.json_to_sheet([
    { Metric: 'Company', Value: company.name },
    { Metric: 'Scope', Value: scopeLabel },
    { Metric: 'Industry', Value: company.industry },
    { Metric: 'Country', Value: company.country },
    { Metric: 'Currency', Value: company.currency },
    { Metric: 'Prepared By', Value: preparedBy || 'CircularIQ User' },
    { Metric: 'Report Date', Value: new Date().toISOString().slice(0, 10) },
    { Metric: '12-Month Plastic Footprint (tonnes)', Value: metrics.totalTonnes },
    { Metric: '12-Month Plastic Footprint (kg)', Value: metrics.totalKg },
    { Metric: 'Recycled Content PCR (%)', Value: metrics.avgRecycledPct },
    { Metric: 'Target PCR (%)', Value: company.targetRecycledPct },
    { Metric: `Estimated EPR Fee (${company.currency})`, Value: Math.round(metrics.totalKg * company.eprRatePerKg) },
    { Metric: 'Compliance Readiness (%)', Value: assessment.overallScorePct },
    { Metric: 'Compliance Band', Value: assessment.band },
    { Metric: 'Overall ESG Score (%)', Value: esg.overallScorePct },
    { Metric: 'ESG Band', Value: esg.band },
    { Metric: 'E — Environmental Score (%)', Value: esg.pillars.environmental.scorePct },
    { Metric: 'S — Social Score (%)', Value: esg.pillars.social.scorePct },
    { Metric: 'G — Governance Score (%)', Value: esg.pillars.governance.scorePct },
    { Metric: 'Framework Readiness Avg (%)', Value: frameworks.overallReadinessPct },
  ]);
  summarySheet['!cols'] = [{ wch: 38 }, { wch: 34 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Executive Summary');

  // Sheet 2: Subsidiary Breakdown (when consolidated)
  if (isConsolidated) {
    const subRows = calculateSubsidiaryBreakdown(entries, subsidiaries, company.eprRatePerKg);
    const subSheet = XLSX.utils.json_to_sheet(
      subRows.map((row) => ({
        Branch: row.subsidiary.name,
        Town: row.subsidiary.town,
        Headquarters: row.subsidiary.isHeadquarters ? 'Yes' : 'No',
        'Total (kg)': row.totalKg,
        'Share (%)': row.sharePct,
        'Virgin (kg)': row.virginKg,
        'Recycled PCR (kg)': row.recycledKg,
        'PCR (%)': row.avgRecycledPct,
        'Latest Month (kg)': row.latestMonthKg,
        'Monthly Ceiling (kg)': row.subsidiary.monthlyTargetKg,
        [`Est. EPR Fee (${company.currency})`]: row.estimatedEprFee,
        'Over Target': row.isOverTarget ? 'Yes' : 'No',
      })),
    );
    subSheet['!cols'] = [
      { wch: 24 },
      { wch: 14 },
      { wch: 13 },
      { wch: 12 },
      { wch: 10 },
      { wch: 12 },
      { wch: 16 },
      { wch: 9 },
      { wch: 16 },
      { wch: 18 },
      { wch: 18 },
      { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, subSheet, 'Subsidiaries');
  }

  // Sheet 3: Monthly Trend
  const trendSheet = XLSX.utils.json_to_sheet(
    metrics.monthlySeries.map((m) => ({
      Month: m.month,
      Label: m.fullLabel,
      'Total (kg)': m.totalKg,
      'Virgin (kg)': m.virginKg,
      'Recycled PCR (kg)': m.recycledKg,
      'Spike Flag': m.isSpike ? 'Yes (>15% above avg)' : 'No',
    })),
  );
  trendSheet['!cols'] = [{ wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 18 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, trendSheet, 'Monthly Trend');

  // Sheet 4: Polymers & Formats
  const polymerSheet = XLSX.utils.json_to_sheet(
    metrics.byPolymer.map((p) => ({
      Polymer: p.material,
      'Weight (kg)': p.weightKg,
      'Share (%)': p.sharePct,
    })),
  );
  polymerSheet['!cols'] = [{ wch: 16 }, { wch: 14 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, polymerSheet, 'By Polymer');

  // Sheet 5: ESG Indicators
  const esgRows = [esg.pillars.environmental, esg.pillars.social, esg.pillars.governance].flatMap(
    (pillar) =>
      pillar.metrics.map((m) => ({
        Pillar: `${pillar.id} — ${pillar.name}`,
        'Pillar Score (%)': pillar.scorePct,
        Indicator: m.label,
        Value: m.value,
        Notes: m.note,
      })),
  );
  const esgSheet = XLSX.utils.json_to_sheet(esgRows);
  esgSheet['!cols'] = [{ wch: 20 }, { wch: 16 }, { wch: 30 }, { wch: 20 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(wb, esgSheet, 'ESG Indicators');

  // Sheet 6: Framework Mapper (GRI, SASB, SDGs)
  const fwRows = frameworks.frameworks.flatMap((fw) =>
    fw.disclosures.map((d) => ({
      Framework: fw.id,
      Code: d.code,
      Disclosure: d.title,
      Pillar: d.pillar,
      Status: d.status,
      'Live Value': d.value,
      Source: d.source,
      Guidance: d.guidance,
    })),
  );
  const fwSheet = XLSX.utils.json_to_sheet(fwRows);
  fwSheet['!cols'] = [
    { wch: 12 },
    { wch: 16 },
    { wch: 36 },
    { wch: 8 },
    { wch: 12 },
    { wch: 32 },
    { wch: 20 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, fwSheet, 'Framework Mapper');

  // Sheet 7: Compliance Register
  const compSheet = XLSX.utils.json_to_sheet(
    compliance.map((c) => ({
      Obligation: c.title,
      Framework: c.framework,
      Status: c.status,
      Owner: c.owner,
      'Due Date': c.dueDate,
      Notes: c.notes ?? '',
    })),
  );
  compSheet['!cols'] = [{ wch: 44 }, { wch: 26 }, { wch: 14 }, { wch: 20 }, { wch: 14 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(wb, compSheet, 'Compliance');

  // Sheet 8: Recommendations
  if (recommendations.length > 0) {
    const recSheet = XLSX.utils.json_to_sheet(
      recommendations.map((r) => ({
        Priority: r.priority.toUpperCase(),
        Title: r.title,
        Category: r.category,
        'Est. Annual Savings (kg)': r.estimatedSavingsKg,
        Rationale: r.rationale,
        'Action Step': r.actionStep,
      })),
    );
    recSheet['!cols'] = [{ wch: 10 }, { wch: 42 }, { wch: 22 }, { wch: 22 }, { wch: 46 }, { wch: 46 }];
    XLSX.utils.book_append_sheet(wb, recSheet, 'Actions');
  }

  // Sheet 9: Raw Plastic Ledger Entries
  const rawSheet = XLSX.utils.json_to_sheet(
    entries.map((e) => {
      const sub = getSubsidiaryById(e.subsidiaryId, subsidiaries);
      return {
        Month: e.month,
        Subsidiary: sub?.name ?? 'Unassigned / HQ',
        Town: sub?.town ?? '',
        Material: e.material,
        Category: e.category,
        'Weight (kg)': e.weightKg,
        'Recycled PCR (%)': e.recycledPct,
        Notes: e.notes ?? '',
      };
    }),
  );
  rawSheet['!cols'] = [
    { wch: 10 },
    { wch: 22 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
    { wch: 12 },
    { wch: 16 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, rawSheet, 'Raw Entries');

  const filename = `${buildFilenameBase(company, scopeSubsidiary, isConsolidated)}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

export function exportJsonReport(params: StructuredExportParams): string {
  const {
    company,
    entries,
    subsidiaries,
    scopeSubsidiary,
    metrics,
    compliance,
    recommendations,
    esgSocial = EMPTY_ESG_SOCIAL,
    preparedBy = '',
  } = params;

  const isConsolidated = !scopeSubsidiary && subsidiaries.length > 0;
  const assessment = assessCompliance(compliance, metrics, company);
  const esg = calculateEsgSummary({ company, entries, metrics, compliance, social: esgSocial });
  const frameworks = mapEsgToFrameworks({
    company,
    metrics,
    compliance,
    esgProfile: esgSocial,
    esgSummary: esg,
  });

  const payload = {
    schema: 'circulariq.esg-epr-report.v1',
    generatedAt: new Date().toISOString(),
    preparedBy: preparedBy || null,
    company: {
      name: company.name,
      industry: company.industry,
      country: company.country,
      currency: company.currency,
      eprRatePerKg: company.eprRatePerKg,
      targetRecycledPct: company.targetRecycledPct,
      monthlyTargetKg: company.monthlyTargetKg,
    },
    scope: scopeSubsidiary
      ? { type: 'subsidiary', subsidiary: scopeSubsidiary }
      : isConsolidated
        ? { type: 'consolidated', branchCount: subsidiaries.length }
        : { type: 'entity' },
    metrics,
    subsidiaryBreakdown: isConsolidated
      ? calculateSubsidiaryBreakdown(entries, subsidiaries, company.eprRatePerKg)
      : [],
    compliance: {
      assessment,
      register: compliance,
    },
    esg: {
      profile: esgSocial,
      summary: esg,
      frameworkMapping: frameworks,
    },
    recommendations,
    entries,
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const filename = `${buildFilenameBase(company, scopeSubsidiary, isConsolidated)}.json`;
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}
