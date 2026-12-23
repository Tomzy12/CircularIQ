import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';

import { OperationType, db, handleFirestoreError } from './firebase';

export type CompanyRole = 'admin' | 'contributor' | 'viewer';

export const COMPANY_ROLES: Array<{
  id: CompanyRole;
  label: string;
  shortLabel: string;
  summary: string;
}> = [
  {
    id: 'admin',
    label: 'Company Admin',
    shortLabel: 'Admin',
    summary: 'Customizes branding & targets, manages branches, invites team members, edits all data.',
  },
  {
    id: 'contributor',
    label: 'Contributor / Compliance Officer',
    shortLabel: 'Contributor',
    summary: 'Logs plastic data, uploads CSV/Excel, updates compliance & ESG, exports reports.',
  },
  {
    id: 'viewer',
    label: 'Viewer / Auditor',
    shortLabel: 'Viewer',
    summary: 'Read-only access to dashboards, compliance, ESG mapper, and downloadable reports.',
  },
];

export interface CompanyMember {
  email: string;
  companyId: string;
  role: CompanyRole;
  subsidiaryId?: string;
  displayName?: string;
  invitedBy: string;
}

export interface UserMembershipPointer {
  companyId: string;
  companyName: string;
  email: string;
  role: CompanyRole;
  subsidiaryId?: string;
}

export interface CompanyAccess {
  isOwner: boolean;
  role: CompanyRole;
  assignedSubsidiaryId?: string;
  canManageCompany: boolean;
  canManageTeam: boolean;
  canManageBranches: boolean;
  canEditData: boolean;
  canEditCompliance: boolean;
  canEditEsg: boolean;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmailAddress(raw: string): boolean {
  const email = normalizeEmail(raw);
  return (
    email.length >= 3 &&
    email.length <= 128 &&
    /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)
  );
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function buildFullOwnerAccess(): CompanyAccess {
  return {
    isOwner: true,
    role: 'admin',
    assignedSubsidiaryId: undefined,
    canManageCompany: true,
    canManageTeam: true,
    canManageBranches: true,
    canEditData: true,
    canEditCompliance: true,
    canEditEsg: true,
  };
}

export function buildMemberAccess(role: CompanyRole, subsidiaryId?: string): CompanyAccess {
  const isAdmin = role === 'admin';
  const isContributor = role === 'contributor';
  return {
    isOwner: false,
    role,
    assignedSubsidiaryId: isAdmin ? undefined : subsidiaryId || undefined,
    canManageCompany: isAdmin,
    canManageTeam: isAdmin,
    canManageBranches: isAdmin,
    canEditData: isAdmin || isContributor,
    canEditCompliance: isAdmin || isContributor,
    canEditEsg: isAdmin || isContributor,
  };
}

export async function loadUserMemberships(emailRaw: string): Promise<UserMembershipPointer[]> {
  const email = normalizeEmail(emailRaw);
  if (!isValidEmailAddress(email)) return [];
  const path = `users/${email}/memberships`;
  try {
    const q = query(collection(db, path), where('email', '==', email), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawRole = String(data.role ?? 'viewer');
      const role: CompanyRole =
        rawRole === 'admin' || rawRole === 'contributor' || rawRole === 'viewer'
          ? rawRole
          : 'viewer';
      return {
        companyId: String(data.companyId ?? d.id),
        companyName: String(data.companyName ?? 'Company'),
        email,
        role,
        subsidiaryId: typeof data.subsidiaryId === 'string' && data.subsidiaryId ? data.subsidiaryId : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadCompanyMembers(companyId: string): Promise<CompanyMember[]> {
  const path = `companies/${companyId}/members`;
  try {
    const q = query(collection(db, path), where('companyId', '==', companyId), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const rawRole = String(data.role ?? 'viewer');
        const role: CompanyRole =
          rawRole === 'admin' || rawRole === 'contributor' || rawRole === 'viewer'
            ? rawRole
            : 'viewer';
        return {
          email: normalizeEmail(String(data.email ?? d.id)),
          companyId: String(data.companyId ?? companyId),
          role,
          subsidiaryId:
            typeof data.subsidiaryId === 'string' && data.subsidiaryId
              ? data.subsidiaryId
              : undefined,
          displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
          invitedBy: String(data.invitedBy ?? ''),
        };
      })
      .sort((a, b) => a.email.localeCompare(b.email));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCompanyMember(params: {
  companyId: string;
  companyName: string;
  email: string;
  role: CompanyRole;
  subsidiaryId?: string;
  displayName?: string;
  invitedByEmail: string;
}): Promise<CompanyMember> {
  const email = normalizeEmail(params.email);
  if (!isValidEmailAddress(email)) {
    throw new Error('Enter a valid Google email address.');
  }
  const invitedBy = normalizeEmail(params.invitedByEmail);
  const companyName = params.companyName.trim().slice(0, 80) || 'Company';
  const displayName = params.displayName?.trim().slice(0, 80) || undefined;
  const subId =
    params.role === 'admin' || !params.subsidiaryId
      ? undefined
      : sanitizeId(params.subsidiaryId) || undefined;

  const memberRef = doc(db, 'companies', params.companyId, 'members', email);
  const pointerRef = doc(db, 'users', email, 'memberships', params.companyId);

  try {
    const existingMember = await getDoc(memberRef);

    if (existingMember.exists()) {
      const existingPointer = await getDoc(pointerRef);
      const batch = writeBatch(db);
      batch.update(memberRef, {
        role: params.role,
        subsidiaryId: subId ? subId : deleteField(),
        displayName: displayName ? displayName : deleteField(),
        updatedAt: serverTimestamp(),
      });
      if (existingPointer.exists()) {
        batch.update(pointerRef, {
          companyName,
          role: params.role,
          subsidiaryId: subId ? subId : deleteField(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const pointerPayload: Record<string, unknown> = {
          companyId: params.companyId,
          companyName,
          email,
          role: params.role,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (subId) pointerPayload.subsidiaryId = subId;
        batch.set(pointerRef, pointerPayload);
      }
      await batch.commit();
    } else {
      const batch = writeBatch(db);
      const memberPayload: Record<string, unknown> = {
        companyId: params.companyId,
        email,
        role: params.role,
        invitedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (subId) memberPayload.subsidiaryId = subId;
      if (displayName) memberPayload.displayName = displayName;

      const pointerPayload: Record<string, unknown> = {
        companyId: params.companyId,
        companyName,
        email,
        role: params.role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (subId) pointerPayload.subsidiaryId = subId;

      batch.set(memberRef, memberPayload);
      batch.set(pointerRef, pointerPayload);
      await batch.commit();
    }

    return {
      email,
      companyId: params.companyId,
      role: params.role,
      subsidiaryId: subId,
      displayName,
      invitedBy,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `companies/${params.companyId}/members/${email}`);
  }
}

export async function removeCompanyMember(params: {
  companyId: string;
  email: string;
}): Promise<void> {
  const email = normalizeEmail(params.email);
  const memberRef = doc(db, 'companies', params.companyId, 'members', email);
  const pointerRef = doc(db, 'users', email, 'memberships', params.companyId);

  try {
    const batch = writeBatch(db);
    batch.delete(memberRef);
    batch.delete(pointerRef);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `companies/${params.companyId}/members/${email}`);
  }
}
