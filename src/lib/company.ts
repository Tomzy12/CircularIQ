import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import {
  DEFAULT_SEED_SUBSIDIARIES,
  SEED_COMPLIANCE,
  createSeedEntries,
  type ComplianceItem,
  type ComplianceStatus,
  type PlasticEntry,
  type Subsidiary,
} from './circulariq';
import { EMPTY_ESG_SOCIAL, type EsgSocialProfile } from './esg';
import {
  buildFullOwnerAccess,
  buildMemberAccess,
  loadUserMemberships,
  normalizeEmail,
  type CompanyAccess,
  type CompanyRole,
} from './access';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

export const INDUSTRIES = [
  'Beverage & Bottling',
  'FMCG & Food',
  'Retail & Logistics',
  'Cosmetics & Personal Care',
  'Manufacturing',
  'NGO & Programme',
  'Other',
] as const;

export type CompanyIndustry = (typeof INDUSTRIES)[number];

export const CURRENCIES = ['KES', 'UGX', 'TZS', 'NGN', 'ZAR', 'GHS', 'USD'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const ACCENT_COLORS = ['forest', 'slate', 'ocean', 'amber', 'earth'] as const;
export type AccentColorKey = (typeof ACCENT_COLORS)[number];

export const DASHBOARD_WIDGETS = [
  { id: 'kpi_footprint', label: '12-month footprint KPI', group: 'KPI Strip' },
  { id: 'kpi_recycled', label: 'Recycled content KPI', group: 'KPI Strip' },
  { id: 'kpi_compliance', label: 'Compliance readiness KPI', group: 'KPI Strip' },
  { id: 'kpi_insights', label: 'Actionable insights KPI', group: 'KPI Strip' },
  { id: 'target_progress', label: 'Company sustainability targets', group: 'Planning' },
  { id: 'epr_exposure', label: 'Estimated EPR fee exposure', group: 'Planning' },
  { id: 'chart_monthly', label: 'Monthly plastic trend chart', group: 'Analytics' },
  { id: 'breakdown_polymer', label: 'Footprint by polymer', group: 'Analytics' },
  { id: 'breakdown_category', label: 'Footprint by packaging format', group: 'Analytics' },
  { id: 'top_recommendation', label: 'Top recommendation spotlight', group: 'Analytics' },
] as const;

export type WidgetId = (typeof DASHBOARD_WIDGETS)[number]['id'];

export const DEFAULT_WIDGETS: WidgetId[] = [
  'kpi_footprint',
  'kpi_recycled',
  'kpi_compliance',
  'kpi_insights',
  'target_progress',
  'epr_exposure',
  'chart_monthly',
  'breakdown_polymer',
  'breakdown_category',
  'top_recommendation',
];

export interface AccentPalette {
  label: string;
  primary: string;
  primaryHover: string;
  softBg: string;
  softText: string;
}

export const ACCENT_PALETTES: Record<AccentColorKey, AccentPalette> = {
  forest: {
    label: 'Forest Green',
    primary: '#14533c',
    primaryHover: '#0e3d2c',
    softBg: '#e6efe9',
    softText: '#113c2c',
  },
  slate: {
    label: 'Industrial Slate',
    primary: '#1e3a4c',
    primaryHover: '#152a38',
    softBg: '#e8eef2',
    softText: '#183040',
  },
  ocean: {
    label: 'Coastal Teal',
    primary: '#0f5c63',
    primaryHover: '#0a4348',
    softBg: '#e6f2f3',
    softText: '#0c464b',
  },
  amber: {
    label: 'Savanna Ochre',
    primary: '#7c4a12',
    primaryHover: '#5e370c',
    softBg: '#f6efe4',
    softText: '#5c360b',
  },
  earth: {
    label: 'Highland Umber',
    primary: '#4b3b32',
    primaryHover: '#362a24',
    softBg: '#f0ece9',
    softText: '#382c25',
  },
};

export interface CompanyProfile {
  id: string;
  ownerId: string;
  name: string;
  industry: CompanyIndustry;
  country: string;
  currency: CurrencyCode;
  eprRatePerKg: number;
  targetRecycledPct: number;
  monthlyTargetKg: number;
  accentColor: AccentColorKey;
  visibleWidgets: WidgetId[];
}

export const DEFAULT_DEMO_COMPANY: CompanyProfile = {
  id: 'demo-company',
  ownerId: 'local-demo',
  name: 'Nairobi Beverages Ltd (Demo)',
  industry: 'Beverage & Bottling',
  country: 'Kenya',
  currency: 'KES',
  eprRatePerKg: 5,
  targetRecycledPct: 35,
  monthlyTargetKg: 20000,
  accentColor: 'forest',
  visibleWidgets: [...DEFAULT_WIDGETS],
};

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

export function clampCompanyPayload(input: Omit<CompanyProfile, 'id' | 'ownerId'>) {
  const name = input.name.trim().slice(0, 80) || 'My Company';
  const country = input.country.trim().slice(0, 60) || 'Kenya';
  const eprRatePerKg = Math.min(10000, Math.max(0, Number(input.eprRatePerKg) || 0));
  const targetRecycledPct = Math.min(100, Math.max(0, Math.round(Number(input.targetRecycledPct) || 0)));
  const monthlyTargetKg = Math.min(100000000, Math.max(0, Math.round(Number(input.monthlyTargetKg) || 0)));
  const allowedWidgetSet = new Set<string>(DASHBOARD_WIDGETS.map((w) => w.id));
  const deduped = Array.from(new Set(input.visibleWidgets)).filter((id) =>
    allowedWidgetSet.has(id),
  ) as WidgetId[];
  const visibleWidgets: WidgetId[] = deduped.length > 0 ? deduped.slice(0, 10) : ['kpi_footprint', 'chart_monthly'];

  return {
    name,
    industry: input.industry,
    country,
    currency: input.currency,
    eprRatePerKg,
    targetRecycledPct,
    monthlyTargetKg,
    accentColor: input.accentColor,
    visibleWidgets,
  };
}

export async function loadUserCompanies(uid: string): Promise<CompanyProfile[]> {
  const path = 'companies';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapCompanyDoc(d.id, d.data(), uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function mapCompanyDoc(
  id: string,
  data: Record<string, unknown>,
  fallbackOwnerId: string,
): CompanyProfile {
  return {
    id,
    ownerId: String(data.ownerId ?? fallbackOwnerId),
    name: String(data.name ?? 'Company'),
    industry: (data.industry as CompanyIndustry) ?? 'Other',
    country: String(data.country ?? 'Kenya'),
    currency: (data.currency as CurrencyCode) ?? 'KES',
    eprRatePerKg: Number(data.eprRatePerKg ?? 5),
    targetRecycledPct: Number(data.targetRecycledPct ?? 30),
    monthlyTargetKg: Number(data.monthlyTargetKg ?? 20000),
    accentColor: (data.accentColor as AccentColorKey) ?? 'forest',
    visibleWidgets:
      Array.isArray(data.visibleWidgets) && data.visibleWidgets.length > 0
        ? (data.visibleWidgets as WidgetId[])
        : [...DEFAULT_WIDGETS],
  };
}

export async function loadAccessibleCompanies(
  uid: string,
  emailRaw: string | null | undefined,
): Promise<{
  companies: CompanyProfile[];
  accessByCompanyId: Record<string, CompanyAccess>;
}> {
  const owned = await loadUserCompanies(uid);
  const byId = new Map<string, CompanyProfile>();
  const accessByCompanyId: Record<string, CompanyAccess> = {};

  for (const co of owned) {
    byId.set(co.id, co);
    accessByCompanyId[co.id] = buildFullOwnerAccess();
  }

  const email = emailRaw ? normalizeEmail(emailRaw) : '';
  if (email) {
    let pointers: Awaited<ReturnType<typeof loadUserMemberships>> = [];
    try {
      pointers = await loadUserMemberships(email);
    } catch {
      // Non-fatal: still return owned workspaces if membership lookup fails
      pointers = [];
    }

    await Promise.all(
      pointers
        .filter((ptr) => !byId.has(ptr.companyId))
        .map(async (ptr) => {
          try {
            const [companySnap, memberSnap] = await Promise.all([
              getDoc(doc(db, 'companies', ptr.companyId)),
              getDoc(doc(db, 'companies', ptr.companyId, 'members', email)),
            ]);
            if (!companySnap.exists() || !memberSnap.exists()) return;
            const company = mapCompanyDoc(companySnap.id, companySnap.data(), '');
            const mData = memberSnap.data();
            const rawRole = String(mData.role ?? ptr.role);
            const role: CompanyRole =
              rawRole === 'admin' || rawRole === 'contributor' || rawRole === 'viewer'
                ? rawRole
                : 'viewer';
            const subId =
              typeof mData.subsidiaryId === 'string' && mData.subsidiaryId
                ? mData.subsidiaryId
                : undefined;
            byId.set(company.id, company);
            accessByCompanyId[company.id] = buildMemberAccess(role, subId);
          } catch {
            // Skip revoked or deleted company pointers cleanly
          }
        }),
    );
  }

  return {
    companies: Array.from(byId.values()),
    accessByCompanyId,
  };
}

export async function createCompanyWorkspace(
  uid: string,
  input: Omit<CompanyProfile, 'id' | 'ownerId'>,
  seedSampleData: boolean,
): Promise<CompanyProfile> {
  const companyId = makeDocId('co');
  const path = `companies/${companyId}`;
  const clean = clampCompanyPayload(input);

  try {
    await setDoc(doc(db, 'companies', companyId), {
      ownerId: uid,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (seedSampleData) {
      // Seed a concise starter set once on explicit user creation
      const batch = writeBatch(db);

      const seededSubs: Subsidiary[] = DEFAULT_SEED_SUBSIDIARIES.map((sub, idx) => {
        const subId = makeDocId(`sub${idx}`);
        const ref = doc(db, 'companies', companyId, 'subsidiaries', subId);
        batch.set(ref, {
          ownerId: uid,
          companyId,
          name: sub.name.slice(0, 80),
          town: sub.town.slice(0, 60),
          isHeadquarters: Boolean(sub.isHeadquarters),
          monthlyTargetKg: Math.min(100000000, Math.max(0, Math.round(sub.monthlyTargetKg))),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { ...sub, id: subId };
      });

      const seedEntries = createSeedEntries(seededSubs).slice(-6);
      seedEntries.forEach((entry, idx) => {
        const entryId = makeDocId(`seed${idx}`);
        const ref = doc(db, 'companies', companyId, 'entries', entryId);
        const payload: Record<string, unknown> = {
          ownerId: uid,
          companyId,
          month: entry.month,
          material: entry.material,
          category: entry.category,
          weightKg: Math.min(100000000, Math.max(1, Math.round(entry.weightKg))),
          recycledPct: Math.min(100, Math.max(0, Math.round(entry.recycledPct))),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (entry.notes) payload.notes = entry.notes.slice(0, 300);
        if (entry.subsidiaryId) payload.subsidiaryId = sanitizeId(entry.subsidiaryId);
        const submitter = auth.currentUser?.email ? normalizeEmail(auth.currentUser.email).slice(0, 128) : '';
        if (submitter) payload.submittedBy = submitter;
        batch.set(ref, payload);
      });

      SEED_COMPLIANCE.slice(0, 4).forEach((item, idx) => {
        const compId = makeDocId(`comp${idx}`);
        const ref = doc(db, 'companies', companyId, 'compliance', compId);
        const payload: Record<string, unknown> = {
          ownerId: uid,
          companyId,
          title: item.title.slice(0, 160),
          framework: item.framework.slice(0, 100),
          status: item.status,
          owner: item.owner.slice(0, 80),
          dueDate: item.dueDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (item.notes) payload.notes = item.notes.slice(0, 400);
        batch.set(ref, payload);
      });

      await batch.commit();
    }

    return {
      id: companyId,
      ownerId: uid,
      ...clean,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCompanyWorkspace(
  companyId: string,
  input: Omit<CompanyProfile, 'id' | 'ownerId'>,
): Promise<Omit<CompanyProfile, 'id' | 'ownerId'>> {
  const path = `companies/${companyId}`;
  const clean = clampCompanyPayload(input);
  try {
    await updateDoc(doc(db, 'companies', companyId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCompanyWorkspace(companyId: string): Promise<void> {
  const path = `companies/${companyId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadCompanyRecords(
  _uid: string,
  companyId: string,
  assignedSubsidiaryId?: string,
): Promise<{
  entries: PlasticEntry[];
  compliance: ComplianceItem[];
}> {
  const entriesPath = `companies/${companyId}/entries`;
  const compliancePath = `companies/${companyId}/compliance`;

  try {
    const entriesQuery = assignedSubsidiaryId
      ? query(
          collection(db, entriesPath),
          where('companyId', '==', companyId),
          where('subsidiaryId', '==', assignedSubsidiaryId),
          limit(200),
        )
      : query(
          collection(db, entriesPath),
          where('companyId', '==', companyId),
          limit(200),
        );
    const compQuery = query(
      collection(db, compliancePath),
      where('companyId', '==', companyId),
      limit(100),
    );

    const [entriesSnap, compSnap] = await Promise.all([
      getDocs(entriesQuery),
      getDocs(compQuery),
    ]);

    const entries: PlasticEntry[] = entriesSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        month: String(data.month),
        material: data.material as PlasticEntry['material'],
        category: data.category as PlasticEntry['category'],
        weightKg: Number(data.weightKg),
        recycledPct: Number(data.recycledPct),
        notes: typeof data.notes === 'string' ? data.notes : undefined,
        subsidiaryId: typeof data.subsidiaryId === 'string' ? data.subsidiaryId : undefined,
        submittedBy: typeof data.submittedBy === 'string' ? data.submittedBy : undefined,
      };
    });

    const compliance: ComplianceItem[] = compSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title),
        framework: String(data.framework),
        status: data.status as ComplianceStatus,
        owner: String(data.owner),
        dueDate: String(data.dueDate),
        notes: typeof data.notes === 'string' ? data.notes : undefined,
      };
    });

    return { entries, compliance };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, entriesPath);
  }
}

export async function addEntryToFirestore(
  companyId: string,
  entry: Omit<PlasticEntry, 'id'>,
): Promise<PlasticEntry> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const entryId = makeDocId('ent');
  const path = `companies/${companyId}/entries/${entryId}`;

  const weightKg = Math.min(100000000, Math.max(1, Math.round(entry.weightKg)));
  const recycledPct = Math.min(100, Math.max(0, Math.round(entry.recycledPct)));
  const notes = entry.notes?.trim().slice(0, 300);
  const subId = entry.subsidiaryId ? sanitizeId(entry.subsidiaryId) : '';

  const submitter = auth.currentUser?.email ? normalizeEmail(auth.currentUser.email).slice(0, 128) : undefined;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    companyId,
    month: entry.month,
    material: entry.material,
    category: entry.category,
    weightKg,
    recycledPct,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (notes) payload.notes = notes;
  if (subId) payload.subsidiaryId = subId;
  if (submitter) payload.submittedBy = submitter;

  try {
    await setDoc(doc(db, 'companies', companyId, 'entries', entryId), payload);
    return {
      id: entryId,
      month: entry.month,
      material: entry.material,
      category: entry.category,
      weightKg,
      recycledPct,
      notes: notes || undefined,
      subsidiaryId: subId || undefined,
      submittedBy: submitter,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addBulkEntriesToFirestore(
  companyId: string,
  entries: Array<Omit<PlasticEntry, 'id'>>,
): Promise<PlasticEntry[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const path = `companies/${companyId}/entries`;

  const created: PlasticEntry[] = [];
  // Chunk into batches of 400 to stay safely within Firestore batch limits
  for (let start = 0; start < entries.length; start += 400) {
    const slice = entries.slice(start, start + 400);
    const batch = writeBatch(db);
    slice.forEach((entry, idx) => {
      const entryId = makeDocId(`blk${start + idx}`);
      const weightKg = Math.min(100000000, Math.max(1, Math.round(entry.weightKg)));
      const recycledPct = Math.min(100, Math.max(0, Math.round(entry.recycledPct)));
      const notes = entry.notes?.trim().slice(0, 300);
      const subId = entry.subsidiaryId ? sanitizeId(entry.subsidiaryId) : '';

      const submitter = auth.currentUser?.email ? normalizeEmail(auth.currentUser.email).slice(0, 128) : undefined;
      const payload: Record<string, unknown> = {
        ownerId: uid,
        companyId,
        month: entry.month,
        material: entry.material,
        category: entry.category,
        weightKg,
        recycledPct,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (notes) payload.notes = notes;
      if (subId) payload.subsidiaryId = subId;
      if (submitter) payload.submittedBy = submitter;
      batch.set(doc(db, 'companies', companyId, 'entries', entryId), payload);
      created.push({
        id: entryId,
        month: entry.month,
        material: entry.material,
        category: entry.category,
        weightKg,
        recycledPct,
        notes: notes || undefined,
        subsidiaryId: subId || undefined,
        submittedBy: submitter,
      });
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
  return created;
}

export async function updateEntryInFirestore(
  companyId: string,
  entryId: string,
  patch: Partial<Omit<PlasticEntry, 'id'>>,
): Promise<void> {
  const path = `companies/${companyId}/entries/${entryId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.weightKg !== undefined) {
    payload.weightKg = Math.min(100000000, Math.max(1, Math.round(patch.weightKg)));
  }
  if (patch.recycledPct !== undefined) {
    payload.recycledPct = Math.min(100, Math.max(0, Math.round(patch.recycledPct)));
  }
  if ('notes' in patch) {
    const clean = patch.notes?.trim().slice(0, 300);
    payload.notes = clean ? clean : deleteField();
  }
  if ('subsidiaryId' in patch) {
    const cleanSub = patch.subsidiaryId ? sanitizeId(patch.subsidiaryId) : '';
    payload.subsidiaryId = cleanSub ? cleanSub : deleteField();
  }
  const submitter = auth.currentUser?.email ? normalizeEmail(auth.currentUser.email).slice(0, 128) : '';
  if (submitter) {
    payload.submittedBy = submitter;
  }
  try {
    await updateDoc(doc(db, 'companies', companyId, 'entries', entryId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEntryFromFirestore(
  companyId: string,
  entryId: string,
): Promise<void> {
  const path = `companies/${companyId}/entries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId, 'entries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addComplianceToFirestore(
  companyId: string,
  item: Omit<ComplianceItem, 'id'>,
): Promise<ComplianceItem> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const itemId = makeDocId('cmp');
  const path = `companies/${companyId}/compliance/${itemId}`;

  const title = item.title.trim().slice(0, 160);
  const framework = item.framework.trim().slice(0, 100) || 'Internal Policy';
  const owner = item.owner.trim().slice(0, 80) || 'Unassigned';
  const notes = item.notes?.trim().slice(0, 400);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    companyId,
    title,
    framework,
    status: item.status,
    owner,
    dueDate: item.dueDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (notes) payload.notes = notes;

  try {
    await setDoc(doc(db, 'companies', companyId, 'compliance', itemId), payload);
    return {
      id: itemId,
      title,
      framework,
      status: item.status,
      owner,
      dueDate: item.dueDate,
      notes: notes || undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateComplianceStatusInFirestore(
  companyId: string,
  itemId: string,
  status: ComplianceStatus,
): Promise<void> {
  const path = `companies/${companyId}/compliance/${itemId}`;
  try {
    await updateDoc(doc(db, 'companies', companyId, 'compliance', itemId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteComplianceFromFirestore(
  companyId: string,
  itemId: string,
): Promise<void> {
  const path = `companies/${companyId}/compliance/${itemId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId, 'compliance', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function optNum(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
}

function clampOptNum(val: number | undefined, max: number, round = true): number | undefined {
  if (val === undefined || !Number.isFinite(val)) return undefined;
  const clamped = Math.min(max, Math.max(0, Number(val)));
  return round ? Math.round(clamped) : Number(clamped.toFixed(2));
}

export async function loadEsgSocialFromFirestore(
  companyId: string,
): Promise<EsgSocialProfile | null> {
  const docRef = doc(db, 'companies', companyId, 'esg', 'profile');
  const path = `companies/${companyId}/esg/profile`;
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      collectorPartners: Number(data.collectorPartners ?? 0),
      workersSupported: Number(data.workersSupported ?? 0),
      recoveredTonnes: Number(data.recoveredTonnes ?? 0),
      safeWorkVerified: Boolean(data.safeWorkVerified),
      communityDrives: Number(data.communityDrives ?? 0),
      socialNotes: typeof data.socialNotes === 'string' ? data.socialNotes : undefined,
      gridEnergyKwh: optNum(data.gridEnergyKwh),
      renewableEnergyKwh: optNum(data.renewableEnergyKwh),
      scope1EmissionsTonnes: optNum(data.scope1EmissionsTonnes),
      scope2EmissionsTonnes: optNum(data.scope2EmissionsTonnes),
      waterUsageM3: optNum(data.waterUsageM3),
      generalWasteRecycledPct: optNum(data.generalWasteRecycledPct),
      womenInWorkforcePct: optNum(data.womenInWorkforcePct),
      employeeTurnoverPct: optNum(data.employeeTurnoverPct),
      safetyIncidents: optNum(data.safetyIncidents),
      communityInvestment: optNum(data.communityInvestment),
      boardDiversityPct: optNum(data.boardDiversityPct),
      antiCorruptionPolicy:
        typeof data.antiCorruptionPolicy === 'boolean' ? data.antiCorruptionPolicy : undefined,
      esgTrainingPct: optNum(data.esgTrainingPct),
      executiveEsgIncentives:
        typeof data.executiveEsgIncentives === 'boolean' ? data.executiveEsgIncentives : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveEsgSocialToFirestore(
  companyId: string,
  profile: EsgSocialProfile,
): Promise<EsgSocialProfile> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const docRef = doc(db, 'companies', companyId, 'esg', 'profile');
  const path = `companies/${companyId}/esg/profile`;

  const clean: EsgSocialProfile = {
    collectorPartners: Math.min(10000, Math.max(0, Math.round(Number(profile.collectorPartners) || 0))),
    workersSupported: Math.min(1000000, Math.max(0, Math.round(Number(profile.workersSupported) || 0))),
    recoveredTonnes: Math.min(10000000, Math.max(0, Number(profile.recoveredTonnes) || 0)),
    safeWorkVerified: Boolean(profile.safeWorkVerified),
    communityDrives: Math.min(10000, Math.max(0, Math.round(Number(profile.communityDrives) || 0))),
    socialNotes: profile.socialNotes?.trim().slice(0, 300) || undefined,
    gridEnergyKwh: clampOptNum(profile.gridEnergyKwh, 1000000000),
    renewableEnergyKwh: clampOptNum(profile.renewableEnergyKwh, 1000000000),
    scope1EmissionsTonnes: clampOptNum(profile.scope1EmissionsTonnes, 10000000, false),
    scope2EmissionsTonnes: clampOptNum(profile.scope2EmissionsTonnes, 10000000, false),
    waterUsageM3: clampOptNum(profile.waterUsageM3, 1000000000),
    generalWasteRecycledPct: clampOptNum(profile.generalWasteRecycledPct, 100),
    womenInWorkforcePct: clampOptNum(profile.womenInWorkforcePct, 100),
    employeeTurnoverPct: clampOptNum(profile.employeeTurnoverPct, 100),
    safetyIncidents: clampOptNum(profile.safetyIncidents, 100000),
    communityInvestment: clampOptNum(profile.communityInvestment, 10000000000),
    boardDiversityPct: clampOptNum(profile.boardDiversityPct, 100),
    antiCorruptionPolicy:
      typeof profile.antiCorruptionPolicy === 'boolean'
        ? profile.antiCorruptionPolicy
        : undefined,
    esgTrainingPct: clampOptNum(profile.esgTrainingPct, 100),
    executiveEsgIncentives:
      typeof profile.executiveEsgIncentives === 'boolean'
        ? profile.executiveEsgIncentives
        : undefined,
  };

  const optionalNumericKeys = [
    'gridEnergyKwh',
    'renewableEnergyKwh',
    'scope1EmissionsTonnes',
    'scope2EmissionsTonnes',
    'waterUsageM3',
    'generalWasteRecycledPct',
    'womenInWorkforcePct',
    'employeeTurnoverPct',
    'safetyIncidents',
    'communityInvestment',
    'boardDiversityPct',
    'esgTrainingPct',
  ] as const;

  const optionalBoolKeys = ['antiCorruptionPolicy', 'executiveEsgIncentives'] as const;

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const updatePayload: Record<string, unknown> = {
        collectorPartners: clean.collectorPartners,
        workersSupported: clean.workersSupported,
        recoveredTonnes: clean.recoveredTonnes,
        safeWorkVerified: clean.safeWorkVerified,
        communityDrives: clean.communityDrives,
        socialNotes: clean.socialNotes ? clean.socialNotes : deleteField(),
        updatedAt: serverTimestamp(),
      };
      for (const key of optionalNumericKeys) {
        updatePayload[key] = clean[key] !== undefined ? clean[key] : deleteField();
      }
      for (const key of optionalBoolKeys) {
        updatePayload[key] = clean[key] !== undefined ? clean[key] : deleteField();
      }
      await updateDoc(docRef, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        ownerId: uid,
        companyId,
        collectorPartners: clean.collectorPartners,
        workersSupported: clean.workersSupported,
        recoveredTonnes: clean.recoveredTonnes,
        safeWorkVerified: clean.safeWorkVerified,
        communityDrives: clean.communityDrives,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (clean.socialNotes) createPayload.socialNotes = clean.socialNotes;
      for (const key of optionalNumericKeys) {
        if (clean[key] !== undefined) createPayload[key] = clean[key];
      }
      for (const key of optionalBoolKeys) {
        if (clean[key] !== undefined) createPayload[key] = clean[key];
      }
      await setDoc(docRef, createPayload);
    }
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSubsidiariesFromFirestore(
  _uid: string,
  companyId: string,
): Promise<Subsidiary[]> {
  const path = `companies/${companyId}/subsidiaries`;
  try {
    const q = query(collection(db, path), where('companyId', '==', companyId), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name ?? 'Branch'),
          town: String(data.town ?? 'Kenya'),
          isHeadquarters: Boolean(data.isHeadquarters),
          monthlyTargetKg: Number(data.monthlyTargetKg ?? 0),
        };
      })
      .sort((a, b) => {
        if (a.isHeadquarters !== b.isHeadquarters) return a.isHeadquarters ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSubsidiaryInFirestore(
  companyId: string,
  input: Omit<Subsidiary, 'id'>,
): Promise<Subsidiary> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const subId = makeDocId('sub');
  const path = `companies/${companyId}/subsidiaries/${subId}`;

  const clean: Omit<Subsidiary, 'id'> = {
    name: input.name.trim().slice(0, 80) || 'Branch',
    town: input.town.trim().slice(0, 60) || 'Nairobi',
    isHeadquarters: Boolean(input.isHeadquarters),
    monthlyTargetKg: Math.min(100000000, Math.max(0, Math.round(Number(input.monthlyTargetKg) || 0))),
  };

  try {
    await setDoc(doc(db, 'companies', companyId, 'subsidiaries', subId), {
      ownerId: uid,
      companyId,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id: subId, ...clean };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubsidiaryInFirestore(
  companyId: string,
  subId: string,
  patch: Omit<Subsidiary, 'id'>,
): Promise<Subsidiary> {
  const path = `companies/${companyId}/subsidiaries/${subId}`;
  const clean: Omit<Subsidiary, 'id'> = {
    name: patch.name.trim().slice(0, 80) || 'Branch',
    town: patch.town.trim().slice(0, 60) || 'Nairobi',
    isHeadquarters: Boolean(patch.isHeadquarters),
    monthlyTargetKg: Math.min(100000000, Math.max(0, Math.round(Number(patch.monthlyTargetKg) || 0))),
  };

  try {
    await updateDoc(doc(db, 'companies', companyId, 'subsidiaries', subId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return { id: subId, ...clean };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubsidiaryFromFirestore(
  companyId: string,
  subId: string,
): Promise<void> {
  const path = `companies/${companyId}/subsidiaries/${subId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId, 'subsidiaries', subId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export { EMPTY_ESG_SOCIAL };
