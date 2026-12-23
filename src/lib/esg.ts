import { POLYMER_FACTORS } from './calculator';
import type { CompanyProfile } from './company';
import { assessCompliance } from './compliance-check';
import type { ComplianceItem, DashboardMetrics, PlasticEntry } from './circulariq';

export interface EsgSocialProfile {
  // Core packaging-linked social impact
  collectorPartners: number;
  workersSupported: number;
  recoveredTonnes: number;
  safeWorkVerified: boolean;
  communityDrives: number;
  socialNotes?: string;

  // Expanded Environmental (E)
  gridEnergyKwh?: number;
  renewableEnergyKwh?: number;
  scope1EmissionsTonnes?: number;
  scope2EmissionsTonnes?: number;
  waterUsageM3?: number;
  generalWasteRecycledPct?: number;

  // Expanded Social (S)
  womenInWorkforcePct?: number;
  employeeTurnoverPct?: number;
  safetyIncidents?: number;
  communityInvestment?: number;

  // Expanded Governance (G)
  boardDiversityPct?: number;
  antiCorruptionPolicy?: boolean;
  esgTrainingPct?: number;
  executiveEsgIncentives?: boolean;
}

export const DEFAULT_ESG_SOCIAL_DEMO: EsgSocialProfile = {
  collectorPartners: 3,
  workersSupported: 48,
  recoveredTonnes: 64,
  safeWorkVerified: true,
  communityDrives: 4,
  socialNotes:
    'Active take-back partnership with Nairobi collector cooperatives covering sorted PET and HDPE bales.',

  // Expanded demo operational metrics
  gridEnergyKwh: 320000,
  renewableEnergyKwh: 140000,
  scope1EmissionsTonnes: 82,
  scope2EmissionsTonnes: 118,
  waterUsageM3: 18500,
  generalWasteRecycledPct: 58,

  womenInWorkforcePct: 38,
  employeeTurnoverPct: 11,
  safetyIncidents: 1,
  communityInvestment: 1200000,

  boardDiversityPct: 33,
  antiCorruptionPolicy: true,
  esgTrainingPct: 76,
  executiveEsgIncentives: false,
};

export const EMPTY_ESG_SOCIAL: EsgSocialProfile = {
  collectorPartners: 0,
  workersSupported: 0,
  recoveredTonnes: 0,
  safeWorkVerified: false,
  communityDrives: 0,
  antiCorruptionPolicy: false,
  executiveEsgIncentives: false,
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
  renewableEnergySharePct: number | null;
  totalScope12Tonnes: number | null;
  ownerAssignedPct: number;
  missingFieldCount: number;
  pillars: {
    environmental: EsgPillarResult;
    social: EsgPillarResult;
    governance: EsgPillarResult;
  };
}

function isPositiveNum(val: number | undefined): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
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

  // Track missing expanded disclosures for quick alerts
  let missingFieldCount = 0;
  if (!isPositiveNum(social.gridEnergyKwh) && !isPositiveNum(social.renewableEnergyKwh)) missingFieldCount++;
  if (!isPositiveNum(social.scope1EmissionsTonnes)) missingFieldCount++;
  if (!isPositiveNum(social.scope2EmissionsTonnes)) missingFieldCount++;
  if (!isPositiveNum(social.waterUsageM3)) missingFieldCount++;
  if (!isPositiveNum(social.generalWasteRecycledPct)) missingFieldCount++;
  if (!isPositiveNum(social.womenInWorkforcePct)) missingFieldCount++;
  if (!isPositiveNum(social.employeeTurnoverPct)) missingFieldCount++;
  if (!isPositiveNum(social.safetyIncidents)) missingFieldCount++;
  if (!isPositiveNum(social.communityInvestment)) missingFieldCount++;
  if (!isPositiveNum(social.boardDiversityPct)) missingFieldCount++;
  if (!isPositiveNum(social.esgTrainingPct)) missingFieldCount++;

  // ---- ENVIRONMENTAL (E) ----
  const hardToRecycleKg = entries
    .filter((e) => e.material === 'Multi-layer' || e.material === 'PVC' || e.material === 'PS')
    .reduce((sum, e) => sum + e.weightKg, 0);
  const recyclableSharePct =
    metrics.totalKg > 0
      ? Math.round(((metrics.totalKg - hardToRecycleKg) / metrics.totalKg) * 100)
      : 0;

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

  const pcrTargetScore =
    company.targetRecycledPct > 0
      ? Math.min(100, Math.round((metrics.avgRecycledPct / company.targetRecycledPct) * 100))
      : 100;

  const recoveryRatePct =
    metrics.totalTonnes > 0
      ? Math.min(100, Math.round((social.recoveredTonnes / metrics.totalTonnes) * 100))
      : 0;

  const totalEnergyKwh = (social.gridEnergyKwh ?? 0) + (social.renewableEnergyKwh ?? 0);
  const renewableEnergySharePct =
    totalEnergyKwh > 0
      ? Math.round(((social.renewableEnergyKwh ?? 0) / totalEnergyKwh) * 100)
      : null;

  const hasEmissions =
    isPositiveNum(social.scope1EmissionsTonnes) || isPositiveNum(social.scope2EmissionsTonnes);
  const totalScope12Tonnes = hasEmissions
    ? Number(((social.scope1EmissionsTonnes ?? 0) + (social.scope2EmissionsTonnes ?? 0)).toFixed(1))
    : null;

  const generalWasteScore = isPositiveNum(social.generalWasteRecycledPct)
    ? social.generalWasteRecycledPct
    : null;

  // Blend core packaging metrics with expanded operational metrics when provided
  let envBaseWeight = 0.4 + 0.35 + 0.25;
  let envWeightedSum =
    recyclableSharePct * 0.4 + pcrTargetScore * 0.35 + recoveryRatePct * 0.25;

  if (renewableEnergySharePct !== null) {
    envWeightedSum += renewableEnergySharePct * 0.2;
    envBaseWeight += 0.2;
  }
  if (generalWasteScore !== null) {
    envWeightedSum += generalWasteScore * 0.15;
    envBaseWeight += 0.15;
  }
  const envScorePct = Math.round(envWeightedSum / envBaseWeight);

  // ---- SOCIAL (S) ----
  const partnerScore = Math.min(100, social.collectorPartners * 30);
  const workerScore = Math.min(100, social.workersSupported >= 25 ? 100 : social.workersSupported * 4);
  const safetyVerifiedScore = social.safeWorkVerified ? 100 : 0;
  const communityScore = Math.min(100, social.communityDrives * 25);

  let socialWeight = 0.3 + 0.25 + 0.3 + 0.15;
  let socialWeightedSum =
    partnerScore * 0.3 +
    workerScore * 0.25 +
    safetyVerifiedScore * 0.3 +
    communityScore * 0.15;

  if (isPositiveNum(social.womenInWorkforcePct)) {
    const diversityScore = Math.min(100, Math.round((social.womenInWorkforcePct / 40) * 100));
    socialWeightedSum += diversityScore * 0.15;
    socialWeight += 0.15;
  }
  if (isPositiveNum(social.employeeTurnoverPct)) {
    const retentionScore = Math.max(0, Math.min(100, Math.round(100 - social.employeeTurnoverPct * 2.5)));
    socialWeightedSum += retentionScore * 0.1;
    socialWeight += 0.1;
  }
  if (isPositiveNum(social.safetyIncidents)) {
    const incidentScore = Math.max(0, 100 - social.safetyIncidents * 20);
    socialWeightedSum += incidentScore * 0.15;
    socialWeight += 0.15;
  }
  const socialScorePct = Math.round(socialWeightedSum / socialWeight);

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

  let govWeight = 0.45 + 0.25 + 0.15 + 0.15;
  let govWeightedSum =
    assessment.overallScorePct * 0.45 +
    ownerAssignedPct * 0.25 +
    coveragePct * 0.15 +
    timelinessPct * 0.15;

  if (isPositiveNum(social.boardDiversityPct)) {
    const boardScore = Math.min(100, Math.round((social.boardDiversityPct / 35) * 100));
    govWeightedSum += boardScore * 0.15;
    govWeight += 0.15;
  }
  if (typeof social.antiCorruptionPolicy === 'boolean') {
    govWeightedSum += (social.antiCorruptionPolicy ? 100 : 0) * 0.15;
    govWeight += 0.15;
  }
  if (isPositiveNum(social.esgTrainingPct)) {
    govWeightedSum += social.esgTrainingPct * 0.15;
    govWeight += 0.15;
  }
  if (typeof social.executiveEsgIncentives === 'boolean') {
    govWeightedSum += (social.executiveEsgIncentives ? 100 : 0) * 0.1;
    govWeight += 0.1;
  }
  const govScorePct = Math.round(govWeightedSum / govWeight);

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
    renewableEnergySharePct,
    totalScope12Tonnes,
    ownerAssignedPct,
    missingFieldCount,
    pillars: {
      environmental: {
        id: 'E',
        name: 'Environmental',
        scorePct: envScorePct,
        summary: 'Circular packaging, energy mix, Scope 1 & 2 emissions, water, and waste recovery.',
        reference: 'GRI 301 / 302 / 303 / 305 / 306 · SDG 6, 7, 12, 13',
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
          {
            label: 'Renewable energy share',
            value: renewableEnergySharePct !== null ? `${renewableEnergySharePct}%` : 'Not entered',
            note:
              totalEnergyKwh > 0
                ? `${(social.renewableEnergyKwh ?? 0).toLocaleString()} renewable / ${totalEnergyKwh.toLocaleString()} kWh total`
                : 'Add grid & solar electricity in ESG data capture',
          },
          {
            label: 'Scope 1 & 2 emissions',
            value: totalScope12Tonnes !== null ? `${totalScope12Tonnes} tCO₂e` : 'Not entered',
            note: hasEmissions
              ? `Scope 1: ${social.scope1EmissionsTonnes ?? 0} t · Scope 2: ${social.scope2EmissionsTonnes ?? 0} t`
              : 'Add direct fuel & electricity emissions',
          },
          {
            label: 'Water withdrawal',
            value: isPositiveNum(social.waterUsageM3)
              ? `${social.waterUsageM3.toLocaleString()} m³`
              : 'Not entered',
            note: 'Annual operational water consumption',
          },
          {
            label: 'Non-plastic waste recycled',
            value: isPositiveNum(social.generalWasteRecycledPct)
              ? `${social.generalWasteRecycledPct}%`
              : 'Not entered',
            note: 'Cardboard, organics, pallets & scrap diversion',
          },
        ],
      },
      social: {
        id: 'S',
        name: 'Social',
        scorePct: socialScorePct,
        summary: 'Collector livelihoods, workforce diversity, turnover, occupational safety, and community.',
        reference: 'GRI 401 / 403 / 405 / 413 · SDG 5 & 8',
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
            label: 'Workforce diversity (% women)',
            value: isPositiveNum(social.womenInWorkforcePct)
              ? `${social.womenInWorkforcePct}%`
              : 'Not entered',
            note: 'Share of women in full-time staff',
          },
          {
            label: 'Annual employee turnover',
            value: isPositiveNum(social.employeeTurnoverPct)
              ? `${social.employeeTurnoverPct}%`
              : 'Not entered',
            note: 'Lower turnover reflects stronger retention',
          },
          {
            label: 'Safety incidents (12 mo)',
            value: isPositiveNum(social.safetyIncidents)
              ? String(social.safetyIncidents)
              : 'Not entered',
            note: 'Recordable occupational injuries or incidents',
          },
          {
            label: 'Community investment',
            value: isPositiveNum(social.communityInvestment)
              ? `${company.currency} ${social.communityInvestment.toLocaleString()}`
              : 'Not entered',
            note: `${social.communityDrives} recovery drives logged`,
          },
        ],
      },
      governance: {
        id: 'G',
        name: 'Governance',
        scorePct: govScorePct,
        summary: 'EPR readiness, accountability, board diversity, anti-corruption, training, and incentives.',
        reference: 'GRI 205 / 404 / 405 · Kenya NEMA EPR · SDG 16',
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
            label: 'Board diversity (% women)',
            value: isPositiveNum(social.boardDiversityPct)
              ? `${social.boardDiversityPct}%`
              : 'Not entered',
            note: 'Underrepresented / women board seats',
          },
          {
            label: 'Anti-corruption policy',
            value: social.antiCorruptionPolicy ? 'Active' : 'Not confirmed',
            note: 'Written ethics & anti-bribery policy in force',
          },
          {
            label: 'ESG & safety training',
            value: isPositiveNum(social.esgTrainingPct)
              ? `${social.esgTrainingPct}%`
              : 'Not entered',
            note: 'Share of staff completing annual training',
          },
          {
            label: 'Executive ESG incentives',
            value: social.executiveEsgIncentives ? 'Linked' : 'Not linked',
            note: 'Leadership bonuses tied to sustainability KPIs',
          },
        ],
      },
    },
  };
}
