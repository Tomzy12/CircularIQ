import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

import { ACCENT_PALETTES, type CompanyProfile } from './company';
import { assessCompliance, type ComplianceAssessment } from './compliance-check';
import { calculateEsgSummary, EMPTY_ESG_SOCIAL, type EsgSocialProfile } from './esg';
import { mapEsgToFrameworks } from './esg-frameworks';
import {
  calculateSubsidiaryBreakdown,
  type ComplianceItem,
  type DashboardMetrics,
  type PlasticEntry,
  type Recommendation,
  type Subsidiary,
} from './circulariq';

export interface PdfReportOptions {
  title: string;
  preparedBy?: string;
  executiveNote?: string;
  includeExecutiveSummary: boolean;
  includeSubsidiaryBreakdown?: boolean;
  includeEsgSnapshot: boolean;
  includeComplianceScorecard: boolean;
  includeMonthlyTrend: boolean;
  includeBreakdowns: boolean;
  includeComplianceRegister: boolean;
  includeRecommendations: boolean;
}

export const REPORT_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  options: Omit<PdfReportOptions, 'preparedBy' | 'executiveNote'>;
}> = [
  {
    id: 'executive',
    label: 'Full Executive Report',
    description: 'Complete footprint, ESG snapshot, compliance measurement, trend tables, and action plan.',
    options: {
      title: 'Plastic Footprint, ESG & EPR Report',
      includeExecutiveSummary: true,
      includeEsgSnapshot: true,
      includeComplianceScorecard: true,
      includeMonthlyTrend: true,
      includeBreakdowns: true,
      includeComplianceRegister: true,
      includeRecommendations: true,
    },
  },
  {
    id: 'esg',
    label: 'ESG & Sustainability Brief',
    description: 'Board, lender, and buyer pack covering E/S/G scores, collector impact, and plastic trends.',
    options: {
      title: 'Packaging ESG & Sustainability Brief',
      includeExecutiveSummary: true,
      includeEsgSnapshot: true,
      includeComplianceScorecard: true,
      includeMonthlyTrend: false,
      includeBreakdowns: true,
      includeComplianceRegister: false,
      includeRecommendations: true,
    },
  },
  {
    id: 'compliance',
    label: 'EPR Compliance Filing Summary',
    description: 'Focused pack for auditors, regulators, and PRO reporting reviews.',
    options: {
      title: 'EPR Compliance Readiness Summary',
      includeExecutiveSummary: true,
      includeEsgSnapshot: false,
      includeComplianceScorecard: true,
      includeMonthlyTrend: false,
      includeBreakdowns: true,
      includeComplianceRegister: true,
      includeRecommendations: false,
    },
  },
  {
    id: 'operations',
    label: 'Operations & Reduction Brief',
    description: 'Monthly mass trends, polymer hotspots, and prioritised reduction actions.',
    options: {
      title: 'Packaging Reduction & Operations Brief',
      includeExecutiveSummary: true,
      includeEsgSnapshot: false,
      includeComplianceScorecard: false,
      includeMonthlyTrend: true,
      includeBreakdowns: true,
      includeComplianceRegister: false,
      includeRecommendations: true,
    },
  },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

async function loadImageAsDataUrl(url: string): Promise<{ dataUrl: string; ratio: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          ratio: img.naturalWidth / Math.max(1, img.naturalHeight),
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function getLastAutoTableY(doc: jsPDF, fallback: number): number {
  const d = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return d.lastAutoTable?.finalY ?? fallback;
}

export async function generateCircularIqPdfReport(params: {
  company: CompanyProfile;
  entries?: PlasticEntry[];
  subsidiaries?: Subsidiary[];
  scopeSubsidiary?: Subsidiary;
  metrics: DashboardMetrics;
  compliance: ComplianceItem[];
  recommendations: Recommendation[];
  esgSocial?: EsgSocialProfile;
  options: PdfReportOptions;
}): Promise<string> {
  const {
    company,
    entries = [],
    subsidiaries = [],
    scopeSubsidiary,
    metrics,
    compliance,
    recommendations,
    esgSocial = EMPTY_ESG_SOCIAL,
    options,
  } = params;
  const isConsolidated = !scopeSubsidiary && subsidiaries.length > 0;
  const assessment: ComplianceAssessment = assessCompliance(compliance, metrics, company);
  const esg = calculateEsgSummary({ company, entries, metrics, compliance, social: esgSocial });
  const palette = ACCENT_PALETTES[company.accentColor] ?? ACCENT_PALETTES.forest;
  const primaryRgb = hexToRgb(palette.primary);
  const softRgb = hexToRgb(palette.softBg);
  const mutedRgb: [number, number, number] = [82, 96, 88];
  const inkRgb: [number, number, number] = [17, 26, 22];
  const clayRgb: [number, number, number] = [180, 77, 45];

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const reportDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // Top accent strip
  doc.setFillColor(...primaryRgb);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Logo + report header
  const logo = await loadImageAsDataUrl('/assets/aistudio/CircularIQ_Eco-Tech_Logo_0deae537.png');
  if (logo) {
    const logoH = 12;
    const logoW = Math.min(54, logoH * logo.ratio);
    doc.addImage(logo.dataUrl, 'PNG', margin, 11, logoW, logoH);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...primaryRgb);
    doc.text('CircularIQ', margin, 19);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...mutedRgb);
  doc.text(`Generated ${reportDate}`, pageWidth - margin, 15, { align: 'right' });
  if (options.preparedBy?.trim()) {
    doc.text(`Prepared by: ${options.preparedBy.trim()}`, pageWidth - margin, 20, { align: 'right' });
  }

  // Title block
  let y = 31;
  doc.setDrawColor(225, 229, 224);
  doc.line(margin, y - 3, pageWidth - margin, y - 3);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(...inkRgb);
  doc.text(options.title, margin, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...mutedRgb);
  const scopeLabel = scopeSubsidiary
    ? `${company.name} — ${scopeSubsidiary.name} (${scopeSubsidiary.town})`
    : isConsolidated
      ? `${company.name} (Consolidated: ${subsidiaries.length} branches)`
      : company.name;
  doc.text(
    `${scopeLabel}  |  ${company.industry}  |  ${company.country}  |  Currency: ${company.currency}`,
    margin,
    y + 12,
  );
  y += 20;

  if (options.executiveNote?.trim()) {
    doc.setFillColor(...softRgb);
    doc.roundedRect(margin, y, contentWidth, 16, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...primaryRgb);
    doc.text('EXECUTIVE NOTE', margin + 4, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...inkRgb);
    const wrapped = doc.splitTextToSize(options.executiveNote.trim(), contentWidth - 8);
    doc.text(wrapped.slice(0, 2), margin + 4, y + 10.5);
    y += 22;
  }

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 20) {
      doc.addPage();
      doc.setFillColor(...primaryRgb);
      doc.rect(0, 0, pageWidth, 2.5, 'F');
      y = 14;
    }
  };

  const drawSectionHeading = (label: string, subtitle?: string) => {
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...primaryRgb);
    doc.text(label, margin, y);
    y += 4.5;
    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...mutedRgb);
      doc.text(subtitle, margin, y);
      y += 4;
    }
    doc.setDrawColor(225, 229, 224);
    doc.line(margin, y, pageWidth - margin, y);
    y += 4;
  };

  // 1. Executive Summary KPI Strip
  if (options.includeExecutiveSummary) {
    drawSectionHeading('Executive Summary', 'Key 12-month plastic footprint and readiness indicators.');

    const gap = 3;
    const cardW = (contentWidth - gap * 3) / 4;
    const cardH = 22;
    const estimatedFee = Math.round(metrics.totalKg * company.eprRatePerKg);

    const kpis = [
      {
        label: '12-Month Footprint',
        value: `${metrics.totalTonnes} t`,
        sub: `${metrics.totalKg.toLocaleString()} kg logged`,
      },
      {
        label: 'Recycled Content',
        value: `${metrics.avgRecycledPct}%`,
        sub: `Target: ${company.targetRecycledPct}%`,
      },
      {
        label: 'Readiness Score',
        value: `${assessment.overallScorePct}%`,
        sub: assessment.band,
      },
      {
        label: 'Est. EPR Liability',
        value: `${company.currency} ${estimatedFee.toLocaleString()}`,
        sub: `${company.currency} ${company.eprRatePerKg}/kg tariff`,
      },
    ];

    kpis.forEach((k, idx) => {
      const x = margin + idx * (cardW + gap);
      const cardBg: [number, number, number] = idx === 2 ? softRgb : [248, 249, 247];
      doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
      doc.setDrawColor(225, 229, 224);
      doc.roundedRect(x, y, cardW, cardH, 2, 2, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...mutedRgb);
      doc.text(k.label, x + 3, y + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...inkRgb);
      doc.text(k.value, x + 3, y + 12.5, { maxWidth: cardW - 6 });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...(idx === 2 ? primaryRgb : mutedRgb));
      doc.text(k.sub, x + 3, y + 18, { maxWidth: cardW - 6 });
    });

    y += cardH + 9;
  }

  // 1a. Subsidiary / Branch Consolidation Table (only for Consolidated Group reports)
  if (isConsolidated && options.includeSubsidiaryBreakdown !== false) {
    const subRows = calculateSubsidiaryBreakdown(entries, subsidiaries, company.eprRatePerKg);
    drawSectionHeading(
      'Subsidiary & Branch Consolidation',
      `Collective footprint rolled up across ${subsidiaries.length} registered branch${
        subsidiaries.length === 1 ? '' : 'es'
      }.`,
    );

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Branch / Subsidiary', 'Town', 'Total (kg)', 'Share', 'PCR %', 'Latest vs Ceiling', `EPR (${company.currency})`]],
      body: subRows.map((row) => {
        const ceilingText =
          row.subsidiary.monthlyTargetKg > 0
            ? `${row.latestMonthKg.toLocaleString()} / ${row.subsidiary.monthlyTargetKg.toLocaleString()} kg${row.isOverTarget ? ' (Over)' : ''}`
            : `${row.latestMonthKg.toLocaleString()} kg`;
        return [
          row.subsidiary.isHeadquarters ? `${row.subsidiary.name} (HQ)` : row.subsidiary.name,
          row.subsidiary.town,
          row.totalKg.toLocaleString(),
          `${row.sharePct}%`,
          `${row.avgRecycledPct}%`,
          ceilingText,
          row.estimatedEprFee.toLocaleString(),
        ];
      }),
      foot: [[
        'Consolidated Group Total',
        `${subsidiaries.length} towns`,
        metrics.totalKg.toLocaleString(),
        '100%',
        `${metrics.avgRecycledPct}%`,
        '—',
        Math.round(metrics.totalKg * company.eprRatePerKg).toLocaleString(),
      ]],
      theme: 'grid',
      headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontSize: 8 },
      bodyStyles: { fontSize: 7.8, textColor: inkRgb },
      footStyles: { fillColor: softRgb, textColor: inkRgb, fontStyle: 'bold', fontSize: 7.8 },
      alternateRowStyles: { fillColor: [248, 249, 247] },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 5 && String(data.cell.raw).includes('(Over)')) {
          data.cell.styles.textColor = clayRgb;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });
    y = getLastAutoTableY(doc, y + 30) + 9;
  }

  // 1b. Packaging ESG Snapshot (E / S / G)
  if (options.includeEsgSnapshot) {
    const frameworkMapping = mapEsgToFrameworks({
      company,
      metrics,
      compliance,
      esgProfile: esgSocial,
      esgSummary: esg,
    });
    const envExtras = [
      esg.renewableEnergySharePct !== null ? `Renewable: ${esg.renewableEnergySharePct}%` : null,
      esg.totalScope12Tonnes !== null ? `Scope 1+2: ${esg.totalScope12Tonnes} tCO2e` : null,
      esgSocial.waterUsageM3 !== undefined ? `Water: ${esgSocial.waterUsageM3.toLocaleString()} m3` : null,
    ].filter(Boolean);
    const socialExtras = [
      esgSocial.womenInWorkforcePct !== undefined ? `Women: ${esgSocial.womenInWorkforcePct}%` : null,
      esgSocial.safetyIncidents !== undefined ? `Safety incidents: ${esgSocial.safetyIncidents}` : null,
    ].filter(Boolean);
    const govExtras = [
      esgSocial.boardDiversityPct !== undefined ? `Board diversity: ${esgSocial.boardDiversityPct}%` : null,
      esgSocial.antiCorruptionPolicy !== undefined
        ? `Anti-corruption: ${esgSocial.antiCorruptionPolicy ? 'Yes' : 'No'}`
        : null,
      esgSocial.esgTrainingPct !== undefined ? `ESG training: ${esgSocial.esgTrainingPct}%` : null,
    ].filter(Boolean);

    drawSectionHeading(
      'ESG Snapshot & Framework Readiness (GRI / SASB / SDGs)',
      `Overall ESG score: ${esg.overallScorePct}% (${esg.band}) — Framework readiness: ${frameworkMapping.overallReadinessPct}%.`,
    );

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Pillar / Standard', 'Score', 'Key Highlights']],
      body: [
        [
          'E — Environmental',
          `${esg.pillars.environmental.scorePct}%`,
          [`PCR: ${metrics.avgRecycledPct}% (target ${company.targetRecycledPct}%)`, `Recyclable mix: ${esg.recyclableSharePct}%`, `Avoided CO2e: ${esg.avoidedCo2eTonnes} t`, `Recovery ratio: ${esg.recoveryRatePct}%`, ...envExtras].join('  |  '),
        ],
        [
          'S — Social',
          `${esg.pillars.social.scorePct}%`,
          [`Partners: ${esgSocial.collectorPartners}`, `Workers: ${esgSocial.workersSupported}`, `Fair-pay & PPE: ${esgSocial.safeWorkVerified ? 'Yes' : 'Not yet'}`, `Drives: ${esgSocial.communityDrives}`, ...socialExtras].join('  |  '),
        ],
        [
          'G — Governance',
          `${esg.pillars.governance.scorePct}%`,
          [`EPR readiness: ${assessment.overallScorePct}%`, `Owners: ${esg.ownerAssignedPct}%`, `Coverage: ${assessment.monthsWithData}/12 mo`, `Overdue: ${assessment.overdueItems.length}`, ...govExtras].join('  |  '),
        ],
        [
          'Framework Mapper',
          `${frameworkMapping.overallReadinessPct}%`,
          frameworkMapping.frameworks
            .map((fw) => `${fw.id}: ${fw.populatedCount}/${fw.disclosures.length} populated (${fw.readinessPct}%)`)
            .join('  |  '),
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontSize: 8.5 },
      bodyStyles: { fontSize: 7.8, textColor: inkRgb, cellPadding: 2.5 },
      alternateRowStyles: { fillColor: [248, 249, 247] },
      columnStyles: {
        0: { cellWidth: 34, fontStyle: 'bold' },
        1: { halign: 'right', cellWidth: 16, fontStyle: 'bold' },
      },
    });
    y = getLastAutoTableY(doc, y + 30) + 9;
  }

  // 2. Compliance Readiness Scorecard
  if (options.includeComplianceScorecard) {
    drawSectionHeading(
      'Compliance Readiness Assessment',
      `Composite score: ${assessment.overallScorePct}% (${assessment.band}) — ${assessment.bandSummary}`,
    );

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Measurement Dimension', 'Score', 'Status', 'Evidence Detail']],
      body: assessment.dimensions.map((d) => [
        d.label,
        `${d.scorePct}%`,
        d.status === 'good' ? 'On Track' : d.status === 'warn' ? 'In Progress' : 'Action Needed',
        d.detail,
      ]),
      theme: 'grid',
      headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: inkRgb },
      alternateRowStyles: { fillColor: [248, 249, 247] },
      columnStyles: {
        1: { halign: 'right', cellWidth: 18 },
        2: { cellWidth: 28 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 2) {
          if (data.cell.raw === 'Action Needed') {
            data.cell.styles.textColor = clayRgb;
            data.cell.styles.fontStyle = 'bold';
          } else if (data.cell.raw === 'On Track') {
            data.cell.styles.textColor = primaryRgb;
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });
    y = getLastAutoTableY(doc, y + 30) + 8;

    if (assessment.byFramework.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Regulatory / Buyer Framework', 'Met', 'Partly Met', 'Open', 'Score']],
        body: assessment.byFramework.map((f) => [
          f.framework,
          String(f.met),
          String(f.partlyMet),
          String(f.open),
          `${f.scorePct}%`,
        ]),
        theme: 'grid',
        headStyles: { fillColor: [60, 72, 66], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 8, textColor: inkRgb },
        columnStyles: {
          1: { halign: 'right', cellWidth: 16 },
          2: { halign: 'right', cellWidth: 20 },
          3: { halign: 'right', cellWidth: 16 },
          4: { halign: 'right', cellWidth: 18 },
        },
      });
      y = getLastAutoTableY(doc, y + 25) + 9;
    }
  }

  // 3. Polymer & Packaging Format Breakdowns
  if (options.includeBreakdowns && (metrics.byPolymer.length > 0 || metrics.byCategory.length > 0)) {
    drawSectionHeading('Material & Packaging Breakdown', 'Share of total logged plastic mass across resins and formats.');

    if (metrics.byPolymer.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Polymer Resin', 'Total Weight (kg)', 'Share of Footprint', 'Recyclability Flag']],
        body: metrics.byPolymer.map((row) => [
          row.material,
          row.weightKg.toLocaleString(),
          `${row.sharePct}%`,
          row.material === 'Multi-layer'
            ? 'Low recyclability'
            : row.material === 'PVC' || row.material === 'PS'
              ? 'Limited recovery'
              : 'Mechanically recyclable',
        ]),
        theme: 'grid',
        headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontSize: 8.5 },
        bodyStyles: { fontSize: 8.5, textColor: inkRgb },
        alternateRowStyles: { fillColor: [248, 249, 247] },
        columnStyles: {
          1: { halign: 'right' },
          2: { halign: 'right' },
        },
      });
      y = getLastAutoTableY(doc, y + 30) + 7;
    }

    if (metrics.byCategory.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Packaging Format', 'Total Weight (kg)', 'Share of Footprint']],
        body: metrics.byCategory.map((row) => [
          row.category,
          row.weightKg.toLocaleString(),
          `${row.sharePct}%`,
        ]),
        theme: 'grid',
        headStyles: { fillColor: [60, 72, 66], textColor: [255, 255, 255], fontSize: 8.5 },
        bodyStyles: { fontSize: 8.5, textColor: inkRgb },
        alternateRowStyles: { fillColor: [248, 249, 247] },
        columnStyles: {
          1: { halign: 'right' },
          2: { halign: 'right' },
        },
      });
      y = getLastAutoTableY(doc, y + 30) + 9;
    }
  }

  // 4. Monthly Footprint Trend
  if (options.includeMonthlyTrend) {
    drawSectionHeading('12-Month Footprint Trend', 'Monthly virgin versus recycled plastic mass and anomaly flags.');
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Month', 'Total (kg)', 'Virgin (kg)', 'Recycled PCR (kg)', 'Note']],
      body: metrics.monthlySeries.map((m) => [
        m.fullLabel,
        m.totalKg.toLocaleString(),
        m.virginKg.toLocaleString(),
        m.recycledKg.toLocaleString(),
        m.isSpike ? 'Spike >15% above avg' : m.totalKg === 0 ? 'No data logged' : 'Normal',
      ]),
      theme: 'grid',
      headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: inkRgb },
      alternateRowStyles: { fillColor: [248, 249, 247] },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 4 && String(data.cell.raw).startsWith('Spike')) {
          data.cell.styles.textColor = clayRgb;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });
    y = getLastAutoTableY(doc, y + 40) + 9;
  }

  // 5. EPR Compliance Register
  if (options.includeComplianceRegister) {
    drawSectionHeading(
      'EPR Compliance Register',
      `${compliance.length} tracked obligation${compliance.length === 1 ? '' : 's'} with owner, due date, and status.`,
    );

    if (compliance.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(...mutedRgb);
      doc.text('No compliance obligations recorded for this workspace.', margin, y + 4);
      y += 12;
    } else {
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Requirement', 'Framework', 'Status', 'Owner', 'Due Date']],
        body: compliance.map((c) => [
          c.title,
          c.framework,
          c.status === 'met' ? 'Met' : c.status === 'partly_met' ? 'Partly met' : 'Open',
          c.owner,
          c.dueDate,
        ]),
        theme: 'grid',
        headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 8, textColor: inkRgb },
        alternateRowStyles: { fillColor: [248, 249, 247] },
        columnStyles: {
          0: { cellWidth: 62 },
          2: { cellWidth: 22 },
          4: { cellWidth: 22 },
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index === 2) {
            if (data.cell.raw === 'Open') {
              data.cell.styles.textColor = clayRgb;
              data.cell.styles.fontStyle = 'bold';
            } else if (data.cell.raw === 'Met') {
              data.cell.styles.textColor = primaryRgb;
              data.cell.styles.fontStyle = 'bold';
            }
          }
        },
      });
      y = getLastAutoTableY(doc, y + 35) + 9;
    }
  }

  // 6. Prioritised Reduction Recommendations
  if (options.includeRecommendations && recommendations.length > 0) {
    drawSectionHeading('Prioritised Reduction Actions', 'Data-driven next steps to cut virgin plastic and compliance risk.');

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Priority', 'Action & Rationale', 'Next Step', 'Est. Savings/yr']],
      body: recommendations.map((r) => [
        r.priority.toUpperCase(),
        `${r.title}\n${r.rationale}`,
        r.actionStep,
        r.estimatedSavingsKg > 0 ? `~${r.estimatedSavingsKg.toLocaleString()} kg` : 'Compliance risk',
      ]),
      theme: 'grid',
      headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontSize: 8 },
      bodyStyles: { fontSize: 7.8, textColor: inkRgb, cellPadding: 2.5 },
      alternateRowStyles: { fillColor: [248, 249, 247] },
      columnStyles: {
        0: { cellWidth: 18, fontStyle: 'bold' },
        3: { halign: 'right', cellWidth: 24 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 0) {
          if (data.cell.raw === 'HIGH') data.cell.styles.textColor = clayRgb;
          else data.cell.styles.textColor = primaryRgb;
        }
      },
    });
  }

  // Page footers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(225, 229, 224);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...mutedRgb);
    doc.text(
      `CircularIQ  ·  ${scopeLabel}  ·  Screening report prepared for internal and EPR review`,
      margin,
      pageHeight - 7.5,
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 7.5, {
      align: 'right',
    });
  }

  const companySlug = company.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const branchSlug = scopeSubsidiary
    ? scopeSubsidiary.town.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    : isConsolidated
      ? 'consolidated'
      : '';
  const suffix = branchSlug ? `-${branchSlug}` : '';
  const filename = `circulariq-${companySlug || 'company'}${suffix}-report-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return filename;
}
