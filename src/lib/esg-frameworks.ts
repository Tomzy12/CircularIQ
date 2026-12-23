import type { CompanyIndustry, CompanyProfile } from './company';
import { assessCompliance } from './compliance-check';
import type { EsgSocialProfile, EsgSummary } from './esg';
import type { ComplianceItem, DashboardMetrics } from './circulariq';

export type FrameworkId = 'GRI' | 'SASB' | 'SDG';
export type DisclosureStatus = 'populated' | 'partial' | 'missing';

export interface FrameworkDisclosure {
  code: string;
  title: string;
  pillar: 'E' | 'S' | 'G';
  status: DisclosureStatus;
  value: string;
  source: string;
  guidance: string;
}

export interface MappedFramework {
  id: FrameworkId;
  name: string;
  subtitle: string;
  readinessPct: number;
  populatedCount: number;
  partialCount: number;
  missingCount: number;
  disclosures: FrameworkDisclosure[];
}

export interface FrameworkMappingResult {
  sasbSectorLabel: string;
  overallReadinessPct: number;
  frameworks: MappedFramework[];
}

function getSasbSectorInfo(industry: CompanyIndustry): { code: string; label: string } {
  switch (industry) {
    case 'Beverage & Bottling':
      return { code: 'FB-NB', label: 'Non-Alcoholic Beverages (FB-NB)' };
    case 'FMCG & Food':
      return { code: 'FB-PF', label: 'Processed Foods (FB-PF)' };
    case 'Retail & Logistics':
      return { code: 'CG-MR', label: 'Multiline & Specialty Retailers (CG-MR)' };
    case 'Cosmetics & Personal Care':
      return { code: 'CG-HP', label: 'Household & Personal Products (CG-HP)' };
    case 'Manufacturing':
      return { code: 'RT-CP', label: 'Containers & Packaging (RT-CP)' };
    default:
      return { code: 'SV-PS', label: 'General Circular Operations' };
  }
}

function hasNum(val: number | undefined): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function buildFramework(
  id: FrameworkId,
  name: string,
  subtitle: string,
  disclosures: FrameworkDisclosure[],
): MappedFramework {
  const populatedCount = disclosures.filter((d) => d.status === 'populated').length;
  const partialCount = disclosures.filter((d) => d.status === 'partial').length;
  const missingCount = disclosures.filter((d) => d.status === 'missing').length;
  const readinessPct =
    disclosures.length > 0
      ? Math.round(((populatedCount + partialCount * 0.5) / disclosures.length) * 100)
      : 0;

  return {
    id,
    name,
    subtitle,
    readinessPct,
    populatedCount,
    partialCount,
    missingCount,
    disclosures,
  };
}

export function mapEsgToFrameworks(params: {
  company: CompanyProfile;
  metrics: DashboardMetrics;
  compliance: ComplianceItem[];
  esgProfile: EsgSocialProfile;
  esgSummary: EsgSummary;
}): FrameworkMappingResult {
  const { company, metrics, compliance, esgProfile, esgSummary } = params;
  const assessment = assessCompliance(compliance, metrics, company);
  const sasbSector = getSasbSectorInfo(company.industry);

  const totalEnergyKwh = (esgProfile.gridEnergyKwh ?? 0) + (esgProfile.renewableEnergyKwh ?? 0);
  const hasEnergy = totalEnergyKwh > 0;
  const hasScope1 = hasNum(esgProfile.scope1EmissionsTonnes);
  const hasScope2 = hasNum(esgProfile.scope2EmissionsTonnes);
  const hasWater = hasNum(esgProfile.waterUsageM3);
  const hasWastePct = hasNum(esgProfile.generalWasteRecycledPct);
  const hasWomenPct = hasNum(esgProfile.womenInWorkforcePct);
  const hasTurnover = hasNum(esgProfile.employeeTurnoverPct);
  const hasSafety = hasNum(esgProfile.safetyIncidents);
  const hasInvestment = hasNum(esgProfile.communityInvestment);
  const hasBoardDiv = hasNum(esgProfile.boardDiversityPct);
  const hasTraining = hasNum(esgProfile.esgTrainingPct);

  const griDisclosures: FrameworkDisclosure[] = [
    {
      code: 'GRI 301-1',
      title: 'Materials used by weight',
      pillar: 'E',
      status: metrics.totalKg > 0 ? 'populated' : 'missing',
      value: metrics.totalKg > 0 ? `${metrics.totalTonnes} t (${metrics.totalKg.toLocaleString()} kg)` : 'No data logged',
      source: 'Plastic Ledger',
      guidance: 'Log monthly packaging weights or upload a CSV/Excel sheet.',
    },
    {
      code: 'GRI 301-2',
      title: 'Recycled input materials used',
      pillar: 'E',
      status: metrics.totalKg > 0 ? 'populated' : 'missing',
      value: metrics.totalKg > 0 ? `${metrics.avgRecycledPct}% PCR` : 'No data logged',
      source: 'Plastic Ledger',
      guidance: 'Include post-consumer recycled (%) on each logged resin entry.',
    },
    {
      code: 'GRI 302-1',
      title: 'Energy consumption within organization',
      pillar: 'E',
      status: hasEnergy ? 'populated' : 'missing',
      value: hasEnergy
        ? `${totalEnergyKwh.toLocaleString()} kWh (${esgSummary.renewableEnergySharePct ?? 0}% renewable)`
        : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Enter annual grid and solar/renewable electricity (kWh).',
    },
    {
      code: 'GRI 303-3',
      title: 'Water withdrawal',
      pillar: 'E',
      status: hasWater ? 'populated' : 'missing',
      value: hasWater ? `${esgProfile.waterUsageM3!.toLocaleString()} m³` : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Enter total annual operational water consumption in m³.',
    },
    {
      code: 'GRI 305-1',
      title: 'Direct (Scope 1) GHG emissions',
      pillar: 'E',
      status: hasScope1 ? 'populated' : 'missing',
      value: hasScope1 ? `${esgProfile.scope1EmissionsTonnes} tCO₂e` : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Enter emissions from company vehicles, generators, or boilers.',
    },
    {
      code: 'GRI 305-2',
      title: 'Indirect (Scope 2) GHG emissions',
      pillar: 'E',
      status: hasScope2 ? 'populated' : 'missing',
      value: hasScope2 ? `${esgProfile.scope2EmissionsTonnes} tCO₂e` : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Enter emissions from purchased grid electricity.',
    },
    {
      code: 'GRI 306-4',
      title: 'Waste diverted from disposal & recovery',
      pillar: 'E',
      status: hasWastePct && esgProfile.recoveredTonnes > 0 ? 'populated' : hasWastePct || esgProfile.recoveredTonnes > 0 ? 'partial' : 'missing',
      value: `${esgProfile.recoveredTonnes} t plastic recovered · ${hasWastePct ? `${esgProfile.generalWasteRecycledPct}% general waste` : 'general % missing'}`,
      source: 'ESG Profile',
      guidance: 'Record both plastic recovered (tonnes) and non-plastic waste recycled (%).',
    },
    {
      code: 'GRI 401-1',
      title: 'Employee turnover rate',
      pillar: 'S',
      status: hasTurnover ? 'populated' : 'missing',
      value: hasTurnover ? `${esgProfile.employeeTurnoverPct}%` : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Enter annual staff turnover percentage.',
    },
    {
      code: 'GRI 403-9',
      title: 'Work-related injuries & safety',
      pillar: 'S',
      status: hasSafety && esgProfile.safeWorkVerified ? 'populated' : hasSafety || esgProfile.safeWorkVerified ? 'partial' : 'missing',
      value: `${hasSafety ? `${esgProfile.safetyIncidents} incident(s)` : 'Count missing'} · PPE ${esgProfile.safeWorkVerified ? 'verified' : 'unverified'}`,
      source: 'ESG Profile',
      guidance: 'Log 12-month incident count and verify fair-pay/PPE standards.',
    },
    {
      code: 'GRI 404-1',
      title: 'ESG & safety training completion',
      pillar: 'G',
      status: hasTraining ? 'populated' : 'missing',
      value: hasTraining ? `${esgProfile.esgTrainingPct}% of staff` : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Enter percentage of staff trained on ESG, EPR, or safety.',
    },
    {
      code: 'GRI 405-1',
      title: 'Diversity of governance bodies & workforce',
      pillar: 'S',
      status: hasBoardDiv && hasWomenPct ? 'populated' : hasBoardDiv || hasWomenPct ? 'partial' : 'missing',
      value: `Workforce: ${hasWomenPct ? `${esgProfile.womenInWorkforcePct}%` : '—'} · Board: ${hasBoardDiv ? `${esgProfile.boardDiversityPct}%` : '—'}`,
      source: 'ESG Profile',
      guidance: 'Enter both workforce and board diversity percentages.',
    },
    {
      code: 'GRI 205-2',
      title: 'Anti-corruption & ethics policy',
      pillar: 'G',
      status: esgProfile.antiCorruptionPolicy ? 'populated' : 'partial',
      value: esgProfile.antiCorruptionPolicy ? 'Policy active' : 'Not confirmed',
      source: 'ESG Profile',
      guidance: 'Confirm whether a written anti-corruption policy is in force.',
    },
    {
      code: 'GRI 413-1',
      title: 'Local communities & collector programmes',
      pillar: 'S',
      status: hasInvestment && esgProfile.communityDrives > 0 ? 'populated' : hasInvestment || esgProfile.communityDrives > 0 ? 'partial' : 'missing',
      value: `${esgProfile.communityDrives} drives · ${hasInvestment ? `${company.currency} ${esgProfile.communityInvestment!.toLocaleString()}` : 'spend missing'}`,
      source: 'ESG Profile',
      guidance: 'Record community recovery drives and annual local investment.',
    },
  ];

  const sasbDisclosures: FrameworkDisclosure[] = [
    {
      code: `${sasbSector.code}-410a.1`,
      title: 'Total packaging weight & % recyclable',
      pillar: 'E',
      status: metrics.totalKg > 0 ? 'populated' : 'missing',
      value: metrics.totalKg > 0 ? `${metrics.totalTonnes} t · ${esgSummary.recyclableSharePct}% recyclable` : 'No data logged',
      source: 'Plastic Ledger',
      guidance: 'Upload monthly plastic packaging records broken down by resin.',
    },
    {
      code: `${sasbSector.code}-410a.2`,
      title: 'Post-consumer recycled packaging share',
      pillar: 'E',
      status: metrics.totalKg > 0 ? 'populated' : 'missing',
      value: metrics.totalKg > 0 ? `${metrics.avgRecycledPct}% PCR (${esgSummary.avoidedCo2eTonnes} tCO₂e avoided)` : 'No data logged',
      source: 'Plastic Ledger',
      guidance: 'Enter PCR percentages to track virgin plastic displacement.',
    },
    {
      code: `${sasbSector.code}-130a.1`,
      title: 'Total energy consumed & % renewable',
      pillar: 'E',
      status: hasEnergy ? 'populated' : 'missing',
      value: hasEnergy ? `${totalEnergyKwh.toLocaleString()} kWh · ${esgSummary.renewableEnergySharePct ?? 0}% renewable` : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Add grid and renewable kWh in Environmental data capture.',
    },
    {
      code: `${sasbSector.code}-140a.1`,
      title: 'Total water withdrawn',
      pillar: 'E',
      status: hasWater ? 'populated' : 'missing',
      value: hasWater ? `${esgProfile.waterUsageM3!.toLocaleString()} m³` : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Log annual water usage for bottling/processing operations.',
    },
    {
      code: `${sasbSector.code}-110a.1`,
      title: 'Gross Scope 1 & 2 GHG emissions',
      pillar: 'E',
      status: hasScope1 && hasScope2 ? 'populated' : hasScope1 || hasScope2 ? 'partial' : 'missing',
      value: esgSummary.totalScope12Tonnes !== null ? `${esgSummary.totalScope12Tonnes} tCO₂e` : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Enter both Scope 1 direct and Scope 2 electricity emissions.',
    },
    {
      code: `${sasbSector.code}-320a.1`,
      title: 'Workforce safety & EPR compliance oversight',
      pillar: 'G',
      status: hasSafety && compliance.length > 0 ? 'populated' : hasSafety || compliance.length > 0 ? 'partial' : 'missing',
      value: `${hasSafety ? `${esgProfile.safetyIncidents} incidents` : 'Safety missing'} · ${assessment.overallScorePct}% EPR ready`,
      source: 'ESG Profile & Compliance',
      guidance: 'Keep compliance obligations current and log annual safety incidents.',
    },
    {
      code: `${sasbSector.code}-510a.1`,
      title: 'Business ethics & executive ESG alignment',
      pillar: 'G',
      status: esgProfile.antiCorruptionPolicy && esgProfile.executiveEsgIncentives ? 'populated' : esgProfile.antiCorruptionPolicy || esgProfile.executiveEsgIncentives ? 'partial' : 'missing',
      value: `Ethics policy: ${esgProfile.antiCorruptionPolicy ? 'Yes' : 'No'} · Exec incentives: ${esgProfile.executiveEsgIncentives ? 'Yes' : 'No'}`,
      source: 'ESG Profile',
      guidance: 'Confirm anti-corruption controls and ESG-linked leadership KPIs.',
    },
  ];

  const sdgDisclosures: FrameworkDisclosure[] = [
    {
      code: 'SDG 5',
      title: 'Gender Equality',
      pillar: 'S',
      status: hasWomenPct && hasBoardDiv ? 'populated' : hasWomenPct || hasBoardDiv ? 'partial' : 'missing',
      value: `Staff: ${hasWomenPct ? `${esgProfile.womenInWorkforcePct}%` : '—'} · Board: ${hasBoardDiv ? `${esgProfile.boardDiversityPct}%` : '—'}`,
      source: 'ESG Profile',
      guidance: 'Record women representation in staff and board leadership.',
    },
    {
      code: 'SDG 6',
      title: 'Clean Water & Sanitation',
      pillar: 'E',
      status: hasWater ? 'populated' : 'missing',
      value: hasWater ? `${esgProfile.waterUsageM3!.toLocaleString()} m³/yr tracked` : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Track operational water withdrawal annually.',
    },
    {
      code: 'SDG 7',
      title: 'Affordable & Clean Energy',
      pillar: 'E',
      status: hasEnergy ? 'populated' : 'missing',
      value: hasEnergy ? `${esgSummary.renewableEnergySharePct ?? 0}% clean electricity share` : 'Not entered',
      source: 'ESG Profile',
      guidance: 'Add solar/renewable kWh alongside grid power.',
    },
    {
      code: 'SDG 8',
      title: 'Decent Work & Economic Growth',
      pillar: 'S',
      status: esgProfile.workersSupported > 0 && esgProfile.safeWorkVerified ? 'populated' : esgProfile.workersSupported > 0 ? 'partial' : 'missing',
      value: `${esgProfile.workersSupported} livelihoods · PPE ${esgProfile.safeWorkVerified ? 'verified' : 'pending'}`,
      source: 'ESG Profile',
      guidance: 'Log collector livelihoods supported and safety verification.',
    },
    {
      code: 'SDG 12',
      title: 'Responsible Consumption & Production',
      pillar: 'E',
      status: metrics.totalKg > 0 && esgProfile.recoveredTonnes > 0 ? 'populated' : metrics.totalKg > 0 ? 'partial' : 'missing',
      value: `${metrics.avgRecycledPct}% PCR · ${esgSummary.recoveryRatePct}% recovery ratio`,
      source: 'Plastic Ledger & ESG',
      guidance: 'Track recycled resin share and plastic recovered via take-back.',
    },
    {
      code: 'SDG 13',
      title: 'Climate Action',
      pillar: 'E',
      status: hasScope1 || hasScope2 ? 'populated' : esgSummary.avoidedCo2eTonnes > 0 ? 'partial' : 'missing',
      value: `${esgSummary.avoidedCo2eTonnes} tCO₂e resin avoided${esgSummary.totalScope12Tonnes !== null ? ` · ${esgSummary.totalScope12Tonnes} t Scope 1&2` : ''}`,
      source: 'Plastic Ledger & ESG',
      guidance: 'Enter Scope 1 & 2 emissions to pair with avoided resin CO₂e.',
    },
    {
      code: 'SDG 16',
      title: 'Peace, Justice & Strong Institutions',
      pillar: 'G',
      status: esgProfile.antiCorruptionPolicy && assessment.overallScorePct >= 50 ? 'populated' : esgProfile.antiCorruptionPolicy ? 'partial' : 'missing',
      value: `Anti-corruption: ${esgProfile.antiCorruptionPolicy ? 'Active' : 'Pending'} · EPR: ${assessment.overallScorePct}%`,
      source: 'ESG & Compliance',
      guidance: 'Confirm anti-corruption policy and close open EPR obligations.',
    },
  ];

  const frameworks = [
    buildFramework('GRI', 'GRI Standards', 'Universal ESG disclosure mapping (301–413)', griDisclosures),
    buildFramework('SASB', 'SASB Sector Standard', sasbSector.label, sasbDisclosures),
    buildFramework('SDG', 'UN SDGs', 'Alignment with global sustainability goals', sdgDisclosures),
  ];

  const overallReadinessPct = Math.round(
    frameworks.reduce((sum, f) => sum + f.readinessPct, 0) / frameworks.length,
  );

  return {
    sasbSectorLabel: sasbSector.label,
    overallReadinessPct,
    frameworks,
  };
}
