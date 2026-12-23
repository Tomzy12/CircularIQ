import { POLYMER_FACTORS } from './calculator';
import type { CompanyProfile } from './company';
import { assessCompliance } from './compliance-check';
import type { ComplianceItem, DashboardMetrics, PlasticEntry } from './circulariq';

export interface EsgSocialProfile {
  collectorPartners: number;
  workersSupported: number;
  recoveredTonnes: number;
  safeWorkVerified: boolean;
  communityDrives: number;
  socialNotes?: string;
}

export const DEFAULT_ESG_SOCIAL_DEMO: EsgSocialProfile = {
  collectorPartners: 3,
  workersSupported: 48,
  recoveredTonnes: 64,
  safeWorkVerified: true,
  communityDrives: 4,
  socialNotes:
    'Active take-back partnership with Nairobi collector cooperatives covering sorted PET and HDPE bales.',
};

export const EMPTY_ESG_SOCIAL: EsgSocialProfile = {
  collectorPartners: 0,
  workersSupported: 0,
  recoveredTonnes: 0,
  safeWorkVerified: false,
  communityDrives: 0,
};

export type EsgBand = 'Leading' | 'Established' | 'Developing' | 'Early Stage';

export interface EsgMetricLine {
  label: string;
  value: string;
  note: string;
}

export interface EsgPillarResult {
  id: 'E' | 'S' | 'G';
  name: string;
  scorePct: number;
  summary: string;
  metrics: EsgMetricLine[];
  reference: string;
}

export interface EsgSummary {
  overallScorePct: number;
  band: EsgBand;
  bandTone: 'good' | 'warn' | 'risk';
  avoidedCo2eTonnes: number;
  recyclableSharePct: number;
  recoveryRatePct: number;
  ownerAssignedPct: number;
  pillars: {
    environmental: EsgPillarResult;
    social: EsgPillarResult;
    governance: EsgPillarResult;
  };
}

export function calculateEsgSummary(params: {
  company: CompanyProfile;
  entries: PlasticEntry[];
  metrics: DashboardMetrics;
  compliance: ComplianceItem[];
  social: EsgSocialProfile;
}): EsgSummary {
  const { company, entries, metrics, compliance, social } = params;
  const assessment = assessCompliance(compliance, metrics, company);

  // ---- ENVIRONMENTAL (E) ----
  // Recyclable polymer share (excluding Multi-layer, PVC, PS)
  const hardToRecycleKg = entries
    .filter((e) => e.material === 'Multi-layer' || e.material === 'PVC' || e.material === 'PS')
    .reduce((sum, e) => sum + e.weightKg, 0);
  const recyclableSharePct =
    metrics.totalKg > 0
      ? Math.round(((metrics.totalKg - hardToRecycleKg) / metrics.totalKg) * 100)
      : 0;

  // CO2e avoided thanks to recycled (PCR) resin content vs. 100% virgin baseline
  let baselineCo2eKg = 0;
  let actualCo2eKg = 0;
  for (const e of entries) {
    const f = POLYMER_FACTORS[e.material] ?? POLYMER_FACTORS.Other;
    const pcrFrac = Math.min(1, Math.max(0, e.recycledPct / 100));
    baselineCo2eKg += e.weightKg * f.virginKgCo2ePerKg;
    actualCo2eKg +=
      e.weightKg * (f.virginKgCo2ePerKg * (1 - pcrFrac) + f.recycledKgCo2ePerKg * pcrFrac);
  }
  const avoidedCo2eTonnes = Number(Math.max(0, (baselineCo2eKg - actualCo2eKg) / 1000).toFixed(1));

  // PCR progress toward company target
  const pcrTargetScore =
    company.targetRecycledPct > 0
      ? Math.min(100, Math.round((metrics.avgRecycledPct / company.targetRecycledPct) * 100))
      : 100;

  // Recovery rate (recovered tonnes / total logged tonnes)
  const recoveryRatePct =
    metrics.totalTonnes > 0
      ? Math.min(100, Math.round((social.recoveredTonnes / metrics.totalTonnes) * 100))
      : 0;

  const envScorePct = Math.round(
    recyclableSharePct * 0.4 + pcrTargetScore * 0.35 + recoveryRatePct * 0.25,
  );

  // ---- SOCIAL (S) ----
  const partnerScore = Math.min(100, social.collectorPartners * 30);
  const workerScore = Math.min(100, social.workersSupported >= 25 ? 100 : social.workersSupported * 4);
  const safetyScore = social.safeWorkVerified ? 100 : 0;
  const communityScore = Math.min(100, social.communityDrives * 25);

  const socialScorePct = Math.round(
    partnerScore * 0.3 + workerScore * 0.25 + safetyScore * 0.3 + communityScore * 0.15,
  );

  // ---- GOVERNANCE (G) ----
  const assignedCount = compliance.filter(
    (c) => c.owner.trim() && c.owner.trim().toLowerCase() !== 'unassigned',
  ).length;
  const ownerAssignedPct =
    compliance.length > 0 ? Math.round((assignedCount / compliance.length) * 100) : 0;
  const coveragePct = Math.round((assessment.monthsWithData / 12) * 100);
  const timelinessPct =
    compliance.length === 0
      ? 0
      : Math.max(
          0,
          Math.round(((compliance.length - assessment.overdueItems.length) / compliance.length) * 100),
        );

  const govScorePct = Math.round(
    assessment.overallScorePct * 0.45 +
      ownerAssignedPct * 0.25 +
      coveragePct * 0.15 +
      timelinessPct * 0.15,
  );

  const overallScorePct = Math.round(envScorePct * 0.4 + socialScorePct * 0.25 + govScorePct * 0.35);

  const band: EsgBand =
    overallScorePct >= 80
      ? 'Leading'
      : overallScorePct >= 60
        ? 'Established'
        : overallScorePct >= 40
          ? 'Developing'
          : 'Early Stage';

  const bandTone: 'good' | 'warn' | 'risk' =
    overallScorePct >= 65 ? 'good' : overallScorePct >= 40 ? 'warn' : 'risk';

  return {
    overallScorePct,
    band,
    bandTone,
    avoidedCo2eTonnes,
    recyclableSharePct,
    recoveryRatePct,
    ownerAssignedPct,
    pillars: {
      environmental: {
        id: 'E',
        name: 'Environmental',
        scorePct: envScorePct,
        summary: 'Recycled resin share, recyclable packaging mix, avoided emissions, and recovery.',
        reference: 'GRI 301 (Materials) · GRI 306 (Waste) · SDG 12',
        metrics: [
          {
            label: 'Recycled content (PCR)',
            value: `${metrics.avgRecycledPct}%`,
            note: `Target: ${company.targetRecycledPct}%`,
          },
          {
            label: 'Recyclable polymer share',
            value: `${recyclableSharePct}%`,
            note: 'Excludes Multi-layer, PVC, and PS',
          },
          {
            label: 'Avoided embodied CO₂e',
            value: `${avoidedCo2eTonnes} t`,
            note: 'Screening estimate vs. 100% virgin resin',
          },
          {
            label: 'Recovered volume ratio',
            value: `${recoveryRatePct}%`,
            note: `${social.recoveredTonnes} t recovered vs. ${metrics.totalTonnes} t logged`,
          },
        ],
      },
      social: {
        id: 'S',
        name: 'Social',
        scorePct: socialScorePct,
        summary: 'Waste-picker livelihoods, recycler partnerships, fair pay, and safe collection.',
        reference: 'SDG 8 (Decent Work) · Inclusive Circular Economy',
        metrics: [
          {
            label: 'Collector / recycler partners',
            value: String(social.collectorPartners),
            note: 'Active signed or cooperative partnerships',
          },
          {
            label: 'Workers supported',
            value: String(social.workersSupported),
            note: 'Collection, sorting, and recycling livelihoods',
          },
          {
            label: 'Fair-pay & PPE verified',
            value: social.safeWorkVerified ? 'Yes' : 'Not yet',
            note: 'Safety gear and documented compensation checks',
          },
          {
            label: 'Community recovery drives',
            value: String(social.communityDrives),
            note: 'Education or collection events in last 12 months',
          },
        ],
      },
      governance: {
        id: 'G',
        name: 'Governance',
        scorePct: govScorePct,
        summary: 'EPR compliance readiness, owner accountability, and reporting consistency.',
        reference: 'Kenya NEMA EPR · Audit Trail Readiness',
        metrics: [
          {
            label: 'Compliance readiness',
            value: `${assessment.overallScorePct}%`,
            note: `${assessment.band} across tracked obligations`,
          },
          {
            label: 'Assigned owner coverage',
            value: `${ownerAssignedPct}%`,
            note: `${assignedCount} of ${compliance.length} items assigned`,
          },
          {
            label: '12-month data coverage',
            value: `${assessment.monthsWithData} / 12 mo`,
            note: 'Recent months with logged packaging weights',
          },
          {
            label: 'Overdue obligations',
            value: String(assessment.overdueItems.length),
            note:
              assessment.overdueItems.length === 0
                ? 'All active deadlines on schedule'
                : 'Requires immediate closure',
          },
        ],
      },
    },
  };
}
