import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';

import { DashboardPage, type DashboardTab } from '@/src/components/dashboard-page';
import { ErrorBoundary } from '@/src/components/error-boundary';
import { LandingPage } from '@/src/components/landing-page';
import { SiteFooter, SiteHeader, type AppRoute } from '@/src/components/site-chrome';
import {
  buildFullOwnerAccess,
  type CompanyAccess,
} from '@/src/lib/access';
import {
  DEFAULT_DEMO_COMPANY,
  addBulkEntriesToFirestore,
  addComplianceToFirestore,
  addEntryToFirestore,
  clampCompanyPayload,
  createCompanyWorkspace,
  createSubsidiaryInFirestore,
  deleteCompanyWorkspace,
  deleteComplianceFromFirestore,
  deleteEntryFromFirestore,
  deleteSubsidiaryFromFirestore,
  loadAccessibleCompanies,
  loadCompanyRecords,
  loadEsgSocialFromFirestore,
  loadSubsidiariesFromFirestore,
  saveEsgSocialToFirestore,
  updateCompanyWorkspace,
  updateComplianceStatusInFirestore,
  updateEntryInFirestore,
  updateSubsidiaryInFirestore,
  type CompanyProfile,
} from '@/src/lib/company';
import {
  DEFAULT_ESG_SOCIAL_DEMO,
  EMPTY_ESG_SOCIAL,
  type EsgSocialProfile,
} from '@/src/lib/esg';
import {
  DEFAULT_SEED_SUBSIDIARIES,
  SEED_COMPLIANCE,
  calculateMetrics,
  createSeedEntries,
  generateRecommendations,
  type ComplianceItem,
  type ComplianceStatus,
  type PlasticEntry,
  type Subsidiary,
} from '@/src/lib/circulariq';
import { auth, signInWithGoogle, signOutUser, testFirestoreConnection } from '@/src/lib/firebase';

const LOCAL_COMPANIES_KEY = 'circulariq_local_companies_v1';
const LOCAL_ACTIVE_ID_KEY = 'circulariq_local_active_id_v1';
const LOCAL_DATA_PREFIX = 'circulariq_local_data_v1_';
const LOCAL_ESG_PREFIX = 'circulariq_local_esg_v1_';
const LOCAL_SUBS_PREFIX = 'circulariq_local_subs_v1_';

function readLocalSubsidiaries(companyId: string): Subsidiary[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_SUBS_PREFIX + companyId);
    if (raw) {
      const parsed = JSON.parse(raw) as Subsidiary[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback
  }
  return companyId === DEFAULT_DEMO_COMPANY.id ? DEFAULT_SEED_SUBSIDIARIES : [];
}

function saveLocalSubsidiaries(companyId: string, subsidiaries: Subsidiary[]) {
  try {
    window.localStorage.setItem(LOCAL_SUBS_PREFIX + companyId, JSON.stringify(subsidiaries));
  } catch {
    // Ignore quota errors
  }
}

function readLocalEsg(companyId: string): EsgSocialProfile {
  try {
    const raw = window.localStorage.getItem(LOCAL_ESG_PREFIX + companyId);
    if (raw) {
      return JSON.parse(raw) as EsgSocialProfile;
    }
  } catch {
    // Fallback
  }
  return companyId === DEFAULT_DEMO_COMPANY.id ? DEFAULT_ESG_SOCIAL_DEMO : EMPTY_ESG_SOCIAL;
}

function saveLocalEsg(companyId: string, profile: EsgSocialProfile) {
  try {
    window.localStorage.setItem(LOCAL_ESG_PREFIX + companyId, JSON.stringify(profile));
  } catch {
    // Ignore quota errors
  }
}

function readRouteFromHash(): AppRoute {
  if (typeof window === 'undefined') return 'landing';
  const h = window.location.hash;
  return h.startsWith('#/dashboard') || h.startsWith('#/calculator') ? 'dashboard' : 'landing';
}

function readTabFromHash(): DashboardTab {
  if (typeof window === 'undefined') return 'overview';
  if (window.location.hash.startsWith('#/calculator')) return 'calculator';
  return 'overview';
}

function readLocalCompanies(): CompanyProfile[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_COMPANIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CompanyProfile[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback
  }
  return [DEFAULT_DEMO_COMPANY];
}

function readLocalRecords(companyId: string): {
  entries: PlasticEntry[];
  compliance: ComplianceItem[];
} {
  try {
    const raw = window.localStorage.getItem(LOCAL_DATA_PREFIX + companyId);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        entries: PlasticEntry[];
        compliance: ComplianceItem[];
      };
      if (Array.isArray(parsed.entries) && Array.isArray(parsed.compliance)) {
        return parsed;
      }
    }
  } catch {
    // Fallback
  }
  if (companyId === DEFAULT_DEMO_COMPANY.id) {
    return { entries: createSeedEntries(), compliance: SEED_COMPLIANCE };
  }
  return { entries: [], compliance: [] };
}

function saveLocalRecords(
  companyId: string,
  entries: PlasticEntry[],
  compliance: ComplianceItem[],
) {
  try {
    window.localStorage.setItem(
      LOCAL_DATA_PREFIX + companyId,
      JSON.stringify({ entries, compliance }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function CircularIQApp() {
  const [route, setRoute] = useState<AppRoute>(readRouteFromHash);
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>(readTabFromHash);

  // Firebase Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Multi-company state
  const [companies, setCompanies] = useState<CompanyProfile[]>(() =>
    typeof window !== 'undefined' ? readLocalCompanies() : [DEFAULT_DEMO_COMPANY],
  );
  const [accessByCompanyId, setAccessByCompanyId] = useState<Record<string, CompanyAccess>>({});
  const [activeCompanyId, setActiveCompanyId] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_DEMO_COMPANY.id;
    return window.localStorage.getItem(LOCAL_ACTIVE_ID_KEY) ?? DEFAULT_DEMO_COMPANY.id;
  });
  const [entries, setEntries] = useState<PlasticEntry[]>(() =>
    typeof window !== 'undefined' ? readLocalRecords(DEFAULT_DEMO_COMPANY.id).entries : [],
  );
  const [compliance, setCompliance] = useState<ComplianceItem[]>(() =>
    typeof window !== 'undefined' ? readLocalRecords(DEFAULT_DEMO_COMPANY.id).compliance : [],
  );
  const [loadingData, setLoadingData] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);
  const [esgSocial, setEsgSocial] = useState<EsgSocialProfile>(() =>
    typeof window !== 'undefined'
      ? readLocalEsg(DEFAULT_DEMO_COMPANY.id)
      : DEFAULT_ESG_SOCIAL_DEMO,
  );
  const [savingEsg, setSavingEsg] = useState(false);

  // Multi-subsidiary state
  const [subsidiaries, setSubsidiaries] = useState<Subsidiary[]>(() =>
    typeof window !== 'undefined'
      ? readLocalSubsidiaries(DEFAULT_DEMO_COMPANY.id)
      : DEFAULT_SEED_SUBSIDIARIES,
  );
  const [activeSubsidiaryId, setActiveSubsidiaryId] = useState<string>('ALL');
  const [savingSubsidiary, setSavingSubsidiary] = useState(false);

  const activeCompany = useMemo(
    () => companies.find((c) => c.id === activeCompanyId) ?? companies[0] ?? DEFAULT_DEMO_COMPANY,
    [companies, activeCompanyId],
  );

  const activeAccess: CompanyAccess = useMemo(() => {
    if (!user) return buildFullOwnerAccess();
    return accessByCompanyId[activeCompany.id] ?? buildFullOwnerAccess();
  }, [user, accessByCompanyId, activeCompany.id]);

  // Test Firestore connection on mount
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        setAuthError(null);
        setLoadingData(true);
        try {
          const loaded = await loadAccessibleCompanies(nextUser.uid, nextUser.email);
          let cloudCompanies = loaded.companies;
          const accessMap: Record<string, CompanyAccess> = { ...loaded.accessByCompanyId };

          if (cloudCompanies.length === 0) {
            // Auto-provision first customizable workspace with starter sample data for new users
            const first = await createCompanyWorkspace(
              nextUser.uid,
              {
                name: nextUser.displayName
                  ? `${nextUser.displayName.split(' ')[0]}'s Company`
                  : 'My Company',
                industry: 'Beverage & Bottling',
                country: 'Kenya',
                currency: 'KES',
                eprRatePerKg: 5,
                targetRecycledPct: 35,
                monthlyTargetKg: 20000,
                accentColor: 'forest',
                visibleWidgets: [...DEFAULT_DEMO_COMPANY.visibleWidgets],
              },
              true,
            );
            cloudCompanies = [first];
            accessMap[first.id] = buildFullOwnerAccess();
          }
          const initialCo = cloudCompanies[0];
          const initialAccess = accessMap[initialCo.id] ?? buildFullOwnerAccess();
          setCompanies(cloudCompanies);
          setAccessByCompanyId(accessMap);
          setActiveCompanyId(initialCo.id);
          setActiveSubsidiaryId(initialAccess.assignedSubsidiaryId ?? 'ALL');
          const [recs, social, subs] = await Promise.all([
            loadCompanyRecords(
              nextUser.uid,
              initialCo.id,
              initialAccess.assignedSubsidiaryId,
            ),
            loadEsgSocialFromFirestore(initialCo.id),
            loadSubsidiariesFromFirestore(nextUser.uid, initialCo.id),
          ]);
          setEntries(recs.entries);
          setCompliance(recs.compliance);
          setEsgSocial(social ?? DEFAULT_ESG_SOCIAL_DEMO);
          setSubsidiaries(subs);
        } catch (err) {
          console.error('Failed to load cloud workspaces:', err);
          setAuthError('Could not load your cloud workspaces. Please try again.');
        } finally {
          setLoadingData(false);
        }
      } else {
        const localCos = readLocalCompanies();
        setCompanies(localCos);
        setAccessByCompanyId({});
        const firstId = localCos[0].id;
        setActiveCompanyId(firstId);
        setActiveSubsidiaryId('ALL');
        const recs = readLocalRecords(firstId);
        setEntries(recs.entries);
        setCompliance(recs.compliance);
        setEsgSocial(readLocalEsg(firstId));
        setSubsidiaries(readLocalSubsidiaries(firstId));
      }
    });
    return unsubscribe;
  }, []);

  // Persist local guest workspaces
  useEffect(() => {
    if (!authReady || user) return;
    try {
      window.localStorage.setItem(LOCAL_COMPANIES_KEY, JSON.stringify(companies));
      window.localStorage.setItem(LOCAL_ACTIVE_ID_KEY, activeCompany.id);
    } catch {
      // Ignore
    }
  }, [authReady, user, companies, activeCompany.id]);

  // Persist local guest company records
  useEffect(() => {
    if (!authReady || user) return;
    saveLocalRecords(activeCompany.id, entries, compliance);
  }, [authReady, user, activeCompany.id, entries, compliance]);

  // Persist local guest subsidiaries
  useEffect(() => {
    if (!authReady || user) return;
    saveLocalSubsidiaries(activeCompany.id, subsidiaries);
  }, [authReady, user, activeCompany.id, subsidiaries]);

  // Hash navigation sync
  useEffect(() => {
    const onHashChange = () => {
      setRoute(readRouteFromHash());
      if (window.location.hash.startsWith('#/calculator')) {
        setDashboardTab('calculator');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (route === 'dashboard' && dashboardTab === 'calculator') {
      document.title = `Calculator — ${activeCompany.name} · CircularIQ`;
    } else if (route === 'dashboard') {
      document.title = `${activeCompany.name} — CircularIQ`;
    } else {
      document.title = 'CircularIQ — Track your plastic footprint';
    }
  }, [route, dashboardTab, activeCompany.name]);

  const navigate = useCallback((targetRoute: AppRoute, sectionId?: string) => {
    setRoute(targetRoute);
    const nextHash = targetRoute === 'dashboard' ? '#/dashboard' : '#/';
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash);
    }
    if (sectionId) {
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }, 40);
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const openDashboardTab = useCallback((tab: DashboardTab) => {
    setDashboardTab(tab);
    setRoute('dashboard');
    const nextHash = tab === 'calculator' ? '#/calculator' : '#/dashboard';
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleChangeTab = useCallback((tab: DashboardTab) => {
    setDashboardTab(tab);
    const nextHash = tab === 'calculator' ? '#/calculator' : '#/dashboard';
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
  }, []);

  // Auth handlers
  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
      setRoute('dashboard');
      window.history.pushState(null, '', '#/dashboard');
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user') {
        setAuthError('Sign-in did not complete. Please allow pop-ups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    setAuthError(null);
  }, []);

  // Company Workspace actions
  const handleSelectCompany = useCallback(
    async (companyId: string) => {
      const nextAccess = user
        ? accessByCompanyId[companyId] ?? buildFullOwnerAccess()
        : buildFullOwnerAccess();
      setActiveCompanyId(companyId);
      setActiveSubsidiaryId(nextAccess.assignedSubsidiaryId ?? 'ALL');
      if (user) {
        setLoadingData(true);
        try {
          const [recs, social, subs] = await Promise.all([
            loadCompanyRecords(user.uid, companyId, nextAccess.assignedSubsidiaryId),
            loadEsgSocialFromFirestore(companyId),
            loadSubsidiariesFromFirestore(user.uid, companyId),
          ]);
          setEntries(recs.entries);
          setCompliance(recs.compliance);
          setEsgSocial(social ?? EMPTY_ESG_SOCIAL);
          setSubsidiaries(subs);
        } finally {
          setLoadingData(false);
        }
      } else {
        const recs = readLocalRecords(companyId);
        setEntries(recs.entries);
        setCompliance(recs.compliance);
        setEsgSocial(readLocalEsg(companyId));
        setSubsidiaries(readLocalSubsidiaries(companyId));
      }
    },
    [user, accessByCompanyId],
  );

  const handleCreateCompany = useCallback(
    async (
      data: Omit<CompanyProfile, 'id' | 'ownerId'>,
      options?: { seedSampleData?: boolean },
    ) => {
      setSavingCompany(true);
      try {
        if (user) {
          const created = await createCompanyWorkspace(
            user.uid,
            data,
            Boolean(options?.seedSampleData),
          );
          setCompanies((prev) => [...prev, created]);
          setAccessByCompanyId((prev) => ({
            ...prev,
            [created.id]: buildFullOwnerAccess(),
          }));
          setActiveCompanyId(created.id);
          setActiveSubsidiaryId('ALL');
          const [recs, subs] = await Promise.all([
            loadCompanyRecords(user.uid, created.id),
            loadSubsidiariesFromFirestore(user.uid, created.id),
          ]);
          setEntries(recs.entries);
          setCompliance(recs.compliance);
          setSubsidiaries(subs);
          const initialSocial = options?.seedSampleData
            ? DEFAULT_ESG_SOCIAL_DEMO
            : EMPTY_ESG_SOCIAL;
          setEsgSocial(initialSocial);
        } else {
          const clean = clampCompanyPayload(data);
          const newCo: CompanyProfile = {
            id: `local-${Date.now()}`,
            ownerId: 'local-demo',
            ...clean,
          };
          const seededSubs = options?.seedSampleData ? DEFAULT_SEED_SUBSIDIARIES : [];
          const seededEntries = options?.seedSampleData ? createSeedEntries(seededSubs) : [];
          const seededCompliance = options?.seedSampleData ? SEED_COMPLIANCE : [];
          const initialSocial = options?.seedSampleData
            ? DEFAULT_ESG_SOCIAL_DEMO
            : EMPTY_ESG_SOCIAL;
          saveLocalSubsidiaries(newCo.id, seededSubs);
          saveLocalRecords(newCo.id, seededEntries, seededCompliance);
          saveLocalEsg(newCo.id, initialSocial);
          setCompanies((prev) => [...prev, newCo]);
          setActiveCompanyId(newCo.id);
          setActiveSubsidiaryId('ALL');
          setSubsidiaries(seededSubs);
          setEntries(seededEntries);
          setCompliance(seededCompliance);
          setEsgSocial(initialSocial);
        }
      } finally {
        setSavingCompany(false);
      }
    },
    [user],
  );

  const handleUpdateCompany = useCallback(
    async (data: Omit<CompanyProfile, 'id' | 'ownerId'>) => {
      setSavingCompany(true);
      try {
        if (user) {
          const clean = await updateCompanyWorkspace(activeCompany.id, data);
          setCompanies((prev) =>
            prev.map((c) => (c.id === activeCompany.id ? { ...c, ...clean } : c)),
          );
        } else {
          const clean = clampCompanyPayload(data);
          setCompanies((prev) =>
            prev.map((c) => (c.id === activeCompany.id ? { ...c, ...clean } : c)),
          );
        }
      } finally {
        setSavingCompany(false);
      }
    },
    [user, activeCompany.id],
  );

  const handleDeleteCompany = useCallback(async () => {
    if (companies.length <= 1) return;
    setSavingCompany(true);
    try {
      const removedId = activeCompany.id;
      const remaining = companies.filter((c) => c.id !== removedId);
      if (user) {
        await deleteCompanyWorkspace(removedId);
      }
      setCompanies(remaining);
      const nextCoId = remaining[0].id;
      const nextAccess = user
        ? accessByCompanyId[nextCoId] ?? buildFullOwnerAccess()
        : buildFullOwnerAccess();
      setActiveCompanyId(nextCoId);
      setActiveSubsidiaryId(nextAccess.assignedSubsidiaryId ?? 'ALL');
      if (user) {
        const [recs, social, subs] = await Promise.all([
          loadCompanyRecords(user.uid, nextCoId, nextAccess.assignedSubsidiaryId),
          loadEsgSocialFromFirestore(nextCoId),
          loadSubsidiariesFromFirestore(user.uid, nextCoId),
        ]);
        setEntries(recs.entries);
        setCompliance(recs.compliance);
        setEsgSocial(social ?? EMPTY_ESG_SOCIAL);
        setSubsidiaries(subs);
      } else {
        const recs = readLocalRecords(nextCoId);
        setEntries(recs.entries);
        setCompliance(recs.compliance);
        setEsgSocial(readLocalEsg(nextCoId));
        setSubsidiaries(readLocalSubsidiaries(nextCoId));
      }
    } finally {
      setSavingCompany(false);
    }
  }, [companies, activeCompany.id, user, accessByCompanyId]);

  // Entry CRUD
  const addEntry = useCallback(
    (entry: Omit<PlasticEntry, 'id'>) => {
      if (user) {
        void addEntryToFirestore(activeCompany.id, entry).then((saved) => {
          setEntries((prev) => [saved, ...prev]);
        });
      } else {
        const saved: PlasticEntry = {
          ...entry,
          id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        };
        setEntries((prev) => [saved, ...prev]);
      }
    },
    [user, activeCompany.id],
  );

  const addBulkEntries = useCallback(
    (bulk: Array<Omit<PlasticEntry, 'id'>>) => {
      if (user) {
        void addBulkEntriesToFirestore(activeCompany.id, bulk).then((saved) => {
          setEntries((prev) => [...saved, ...prev]);
        });
      } else {
        const stamped = bulk.map((entry, i) => ({
          ...entry,
          id: `blk-${Date.now()}-${i}`,
        }));
        setEntries((prev) => [...stamped, ...prev]);
      }
    },
    [user, activeCompany.id],
  );

  const updateEntry = useCallback(
    (id: string, patch: Partial<Omit<PlasticEntry, 'id'>>) => {
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
      if (user) {
        void updateEntryInFirestore(activeCompany.id, id, patch);
      }
    },
    [user, activeCompany.id],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      setEntries((prev) => prev.filter((e) => e.id !== id));
      if (user) {
        void deleteEntryFromFirestore(activeCompany.id, id);
      }
    },
    [user, activeCompany.id],
  );

  // Compliance CRUD
  const addComplianceItem = useCallback(
    (item: Omit<ComplianceItem, 'id'>) => {
      if (user) {
        void addComplianceToFirestore(activeCompany.id, item).then((saved) => {
          setCompliance((prev) => [...prev, saved]);
        });
      } else {
        setCompliance((prev) => [...prev, { ...item, id: `comp-${Date.now()}` }]);
      }
    },
    [user, activeCompany.id],
  );

  const updateComplianceStatus = useCallback(
    (id: string, status: ComplianceStatus) => {
      setCompliance((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)));
      if (user) {
        void updateComplianceStatusInFirestore(activeCompany.id, id, status);
      }
    },
    [user, activeCompany.id],
  );

  const deleteComplianceItem = useCallback(
    (id: string) => {
      setCompliance((prev) => prev.filter((c) => c.id !== id));
      if (user) {
        void deleteComplianceFromFirestore(activeCompany.id, id);
      }
    },
    [user, activeCompany.id],
  );

  const handleSaveEsgSocial = useCallback(
    async (profile: EsgSocialProfile) => {
      setSavingEsg(true);
      try {
        if (user) {
          const saved = await saveEsgSocialToFirestore(activeCompany.id, profile);
          setEsgSocial(saved);
        } else {
          setEsgSocial(profile);
          saveLocalEsg(activeCompany.id, profile);
        }
      } finally {
        setSavingEsg(false);
      }
    },
    [user, activeCompany.id],
  );

  // Subsidiary CRUD
  const handleAddSubsidiary = useCallback(
    async (input: Omit<Subsidiary, 'id'>) => {
      setSavingSubsidiary(true);
      try {
        if (user) {
          const created = await createSubsidiaryInFirestore(activeCompany.id, input);
          setSubsidiaries((prev) =>
            [...prev, created].sort((a, b) => {
              if (a.isHeadquarters !== b.isHeadquarters) return a.isHeadquarters ? -1 : 1;
              return a.name.localeCompare(b.name);
            }),
          );
        } else {
          const created: Subsidiary = {
            ...input,
            id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          };
          setSubsidiaries((prev) =>
            [...prev, created].sort((a, b) => {
              if (a.isHeadquarters !== b.isHeadquarters) return a.isHeadquarters ? -1 : 1;
              return a.name.localeCompare(b.name);
            }),
          );
        }
      } finally {
        setSavingSubsidiary(false);
      }
    },
    [user, activeCompany.id],
  );

  const handleUpdateSubsidiary = useCallback(
    async (subId: string, patch: Omit<Subsidiary, 'id'>) => {
      setSavingSubsidiary(true);
      try {
        if (user) {
          const updated = await updateSubsidiaryInFirestore(activeCompany.id, subId, patch);
          setSubsidiaries((prev) => prev.map((s) => (s.id === subId ? updated : s)));
        } else {
          setSubsidiaries((prev) =>
            prev.map((s) => (s.id === subId ? { id: subId, ...patch } : s)),
          );
        }
      } finally {
        setSavingSubsidiary(false);
      }
    },
    [user, activeCompany.id],
  );

  const handleDeleteSubsidiary = useCallback(
    async (subId: string) => {
      setSavingSubsidiary(true);
      try {
        if (user) {
          await deleteSubsidiaryFromFirestore(activeCompany.id, subId);
        }
        setSubsidiaries((prev) => prev.filter((s) => s.id !== subId));
        setActiveSubsidiaryId((prev) => (prev === subId ? 'ALL' : prev));
      } finally {
        setSavingSubsidiary(false);
      }
    },
    [user, activeCompany.id],
  );

  const resetDemoData = useCallback(() => {
    setSubsidiaries(DEFAULT_SEED_SUBSIDIARIES);
    setActiveSubsidiaryId('ALL');
    setEntries(createSeedEntries(DEFAULT_SEED_SUBSIDIARIES));
    setCompliance(SEED_COMPLIANCE);
    setEsgSocial(DEFAULT_ESG_SOCIAL_DEMO);
  }, []);

  const validActiveSubsidiaryId =
    activeSubsidiaryId !== 'ALL' && subsidiaries.some((s) => s.id === activeSubsidiaryId)
      ? activeSubsidiaryId
      : 'ALL';

  const scopedEntries = useMemo(
    () =>
      validActiveSubsidiaryId === 'ALL'
        ? entries
        : entries.filter((e) => e.subsidiaryId === validActiveSubsidiaryId),
    [entries, validActiveSubsidiaryId],
  );

  const landingMetrics = useMemo(
    () => calculateMetrics(entries, compliance),
    [entries, compliance],
  );
  const landingRecommendations = useMemo(
    () => generateRecommendations(entries, compliance, landingMetrics),
    [entries, compliance, landingMetrics],
  );

  const metrics = useMemo(
    () => calculateMetrics(scopedEntries, compliance),
    [scopedEntries, compliance],
  );
  const recommendations = useMemo(
    () => generateRecommendations(scopedEntries, compliance, metrics),
    [scopedEntries, compliance, metrics],
  );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader
        route={route}
        isCalculatorActive={dashboardTab === 'calculator'}
        user={user}
        authReady={authReady}
        signingIn={signingIn}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onNavigate={navigate}
        onOpenCalculator={() => openDashboardTab('calculator')}
      />

      {authError && (
        <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive-surface px-4 py-3 text-sm text-destructive"
          >
            {authError}
          </p>
        </div>
      )}

      <div className="flex-1">
        {route === 'landing' ? (
          <LandingPage
            metrics={landingMetrics}
            recommendationsCount={landingRecommendations.length}
            onNavigate={navigate}
            onOpenDashboardTab={openDashboardTab}
          />
        ) : (
          <DashboardPage
            user={user}
            signingIn={signingIn}
            onSignIn={handleSignIn}
            companies={companies}
            activeCompany={activeCompany}
            activeAccess={activeAccess}
            loadingData={loadingData}
            savingCompany={savingCompany}
            onSelectCompany={handleSelectCompany}
            onCreateCompany={handleCreateCompany}
            onUpdateCompany={handleUpdateCompany}
            onDeleteCompany={handleDeleteCompany}
            activeTab={dashboardTab}
            onChangeTab={handleChangeTab}
            allEntries={entries}
            entries={scopedEntries}
            subsidiaries={subsidiaries}
            activeSubsidiaryId={validActiveSubsidiaryId}
            savingSubsidiary={savingSubsidiary}
            onSelectSubsidiary={setActiveSubsidiaryId}
            onAddSubsidiary={handleAddSubsidiary}
            onUpdateSubsidiary={handleUpdateSubsidiary}
            onDeleteSubsidiary={handleDeleteSubsidiary}
            compliance={compliance}
            metrics={metrics}
            recommendations={recommendations}
            onAddEntry={addEntry}
            onUpdateEntry={updateEntry}
            onAddBulkEntries={addBulkEntries}
            onDeleteEntry={deleteEntry}
            onUpdateComplianceStatus={updateComplianceStatus}
            onAddComplianceItem={addComplianceItem}
            onDeleteComplianceItem={deleteComplianceItem}
            esgSocial={esgSocial}
            savingEsg={savingEsg}
            onSaveEsgSocial={handleSaveEsgSocial}
            onResetDemoData={resetDemoData}
          />
        )}
      </div>

      <SiteFooter
        onNavigate={navigate}
        onOpenCalculator={() => openDashboardTab('calculator')}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CircularIQApp />
    </ErrorBoundary>
  );
}
