import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Link2,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

import {
  COMPANY_ROLES,
  isValidEmailAddress,
  loadCompanyMembers,
  normalizeEmail,
  removeCompanyMember,
  saveCompanyMember,
  type CompanyAccess,
  type CompanyMember,
  type CompanyRole,
} from '@/src/lib/access';
import type { CompanyProfile } from '@/src/lib/company';
import type { Subsidiary } from '@/src/lib/circulariq';

interface TeamAccessModalProps {
  company: CompanyProfile;
  subsidiaries: Subsidiary[];
  access: CompanyAccess;
  isSignedIn: boolean;
  currentUserEmail?: string | null;
  onSignIn: () => void;
  onClose: () => void;
}

export function TeamAccessModal({
  company,
  subsidiaries,
  access,
  isSignedIn,
  currentUserEmail,
  onSignIn,
  onClose,
}: TeamAccessModalProps) {
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);

  // Invite form state
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<CompanyRole>('contributor');
  const [subsidiaryId, setSubsidiaryId] = useState<string>('ALL');

  const canManage = isSignedIn && access.canManageTeam;
  const inviteLink =
    typeof window !== 'undefined' ? `${window.location.origin}/#/dashboard` : '';

  useEffect(() => {
    if (!canManage) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    loadCompanyMembers(company.id)
      .then((list) => {
        if (!cancelled) setMembers(list);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load team members. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canManage, company.id]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setError('Could not copy link automatically. Copy the URL shown below.');
    }
  }

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    if (!currentUserEmail) return;
    const cleanEmail = normalizeEmail(email);
    if (!isValidEmailAddress(cleanEmail)) {
      setError('Please enter a valid Google email address.');
      return;
    }
    if (cleanEmail === normalizeEmail(currentUserEmail) && access.isOwner) {
      setError('You are already the owner of this workspace.');
      return;
    }

    setError(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      const saved = await saveCompanyMember({
        companyId: company.id,
        companyName: company.name,
        email: cleanEmail,
        role,
        subsidiaryId: role === 'admin' || subsidiaryId === 'ALL' ? undefined : subsidiaryId,
        displayName: displayName.trim() || undefined,
        invitedByEmail: currentUserEmail,
      });
      setMembers((prev) => {
        const rest = prev.filter((m) => m.email !== saved.email);
        return [...rest, saved].sort((a, b) => a.email.localeCompare(b.email));
      });
      setEmail('');
      setDisplayName('');
      setRole('contributor');
      setSubsidiaryId('ALL');
      setStatusMessage(
        `Access granted to ${saved.email}. Share the sign-in link so they can open ${company.name}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save team member.');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateMember(
    member: CompanyMember,
    nextRole: CompanyRole,
    nextSubId?: string,
  ) {
    if (!currentUserEmail) return;
    setError(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      const updated = await saveCompanyMember({
        companyId: company.id,
        companyName: company.name,
        email: member.email,
        role: nextRole,
        subsidiaryId: nextRole === 'admin' || !nextSubId || nextSubId === 'ALL' ? undefined : nextSubId,
        displayName: member.displayName,
        invitedByEmail: currentUserEmail,
      });
      setMembers((prev) => prev.map((m) => (m.email === updated.email ? updated : m)));
      setStatusMessage(`Updated access for ${updated.email}.`);
    } catch {
      setError('Could not update member permissions.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(memberEmail: string) {
    setError(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      await removeCompanyMember({ companyId: company.id, email: memberEmail });
      setMembers((prev) => prev.filter((m) => m.email !== memberEmail));
      setConfirmRemoveEmail(null);
      setStatusMessage(`Revoked access for ${memberEmail}.`);
    } catch {
      setError('Could not revoke access for this member.');
    } finally {
      setSaving(false);
    }
  }

  const assignedSubName = access.assignedSubsidiaryId
    ? subsidiaries.find((s) => s.id === access.assignedSubsidiaryId)
    : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Users className="size-5 text-primary" aria-hidden="true" />
            <div>
              <h2 id="team-modal-title" className="font-display text-lg font-bold text-foreground">
                Team &amp; access
              </h2>
              <p className="text-xs text-muted-foreground">
                Manage who can view, enter data, or administer {company.name}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close team and access dialog"
            className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Guest notice */}
          {!isSignedIn ? (
            <div className="rounded-xl border border-border bg-secondary/60 p-5 text-sm">
              <p className="font-semibold text-secondary-foreground">
                Sign in with Google to invite company team members.
              </p>
              <p className="mt-1 text-xs text-secondary-foreground/80">
                Team access, roles (Admin, Contributor, Viewer), and town-level branch restrictions
                are enforced directly in your cloud workspace.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="cursor-pointer mt-4 inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                Sign in with Google
              </button>
            </div>
          ) : !canManage ? (
            /* Non-admin member read-only summary */
            <div className="rounded-xl border border-border bg-background/70 p-5 space-y-2 text-sm">
              <div className="flex items-center gap-2 text-primary">
                <Shield className="size-4" aria-hidden="true" />
                <span className="font-semibold">Your access level</span>
              </div>
              <p className="text-foreground font-medium">
                Role:{' '}
                {COMPANY_ROLES.find((r) => r.id === access.role)?.label ?? access.role}
              </p>
              <p className="text-xs text-muted-foreground">
                Branch scope:{' '}
                {assignedSubName
                  ? `${assignedSubName.name} (${assignedSubName.town}) only`
                  : 'All company branches'}
              </p>
              <p className="pt-1 text-xs text-muted-foreground">
                Contact a Company Admin for {company.name} to change your role or branch scope.
              </p>
            </div>
          ) : (
            <>
              {/* Shareable Sign-In Link */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/70 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Link2 className="size-3.5 text-primary" aria-hidden="true" />
                    Workspace sign-in link
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                    {inviteLink}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="cursor-pointer inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground whitespace-nowrap hover:bg-muted"
                >
                  {copiedLink ? (
                    <>
                      <Check className="size-3.5 text-primary" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" aria-hidden="true" />
                      Copy link
                    </>
                  )}
                </button>
              </div>

              {/* Invite Form */}
              <form onSubmit={handleInvite} className="rounded-xl border border-border bg-background/50 p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <UserPlus className="size-4 text-primary" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-foreground">Grant access by Google email</h3>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-muted-foreground">
                    Google email address
                    <input
                      type="email"
                      required
                      maxLength={128}
                      placeholder="name@company.co.ke"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground"
                    />
                  </label>
                  <label className="block text-xs font-medium text-muted-foreground">
                    Name / title (optional)
                    <input
                      type="text"
                      maxLength={80}
                      placeholder="e.g. Mombasa Plant Lead"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground"
                    />
                  </label>

                  <label className="block text-xs font-medium text-muted-foreground">
                    Role
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as CompanyRole)}
                      className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground"
                    >
                      {COMPANY_ROLES.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs font-medium text-muted-foreground">
                    Branch access scope
                    <select
                      disabled={role === 'admin' || subsidiaries.length === 0}
                      value={role === 'admin' ? 'ALL' : subsidiaryId}
                      onChange={(e) => setSubsidiaryId(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground disabled:opacity-60"
                    >
                      <option value="ALL">All company branches</option>
                      {subsidiaries.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name} — {sub.town} only
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <p className="text-[11px] text-muted-foreground">
                  {COMPANY_ROLES.find((r) => r.id === role)?.summary}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="cursor-pointer inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground whitespace-nowrap hover:bg-primary-hover disabled:opacity-60"
                  >
                    <UserPlus className="size-3.5" aria-hidden="true" />
                    {saving ? 'Saving...' : 'Grant access'}
                  </button>
                  <span className="text-[11px] text-muted-foreground">
                    Automated emails are not sent yet—share the link above after adding them.
                  </span>
                </div>
              </form>

              {error && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {error}
                </p>
              )}

              {statusMessage && (
                <p role="status" className="flex items-start gap-2 rounded-lg bg-secondary px-3.5 py-2.5 text-xs font-medium text-secondary-foreground">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>{statusMessage}</span>
                </p>
              )}

              {/* Current Team Table */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Authorized team ({members.length + 1})
                </h3>

                <ul className="mt-2.5 divide-y divide-border border-t border-border">
                  {/* Workspace owner row */}
                  <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {access.isOwner ? currentUserEmail ?? 'You' : 'Workspace owner'}
                        <span className="ml-2 text-xs font-semibold text-primary">· Owner</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Full control · All branches
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-muted-foreground">Admin</span>
                  </li>

                  {loading ? (
                    <li className="py-4 text-xs text-muted-foreground">Loading team members...</li>
                  ) : members.length === 0 ? (
                    <li className="py-4 text-xs text-muted-foreground">
                      No additional team members invited yet.
                    </li>
                  ) : (
                    members.map((m) => (
                      <li
                        key={m.email}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-foreground">
                            {m.displayName ? `${m.displayName} ` : ''}
                            <span className={m.displayName ? 'font-mono text-xs text-muted-foreground' : 'font-mono text-xs'}>
                              {m.displayName ? `(${m.email})` : m.email}
                            </span>
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Added by {m.invitedBy || 'owner'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label={`Role for ${m.email}`}
                            disabled={saving}
                            value={m.role}
                            onChange={(e) =>
                              void handleUpdateMember(
                                m,
                                e.target.value as CompanyRole,
                                m.subsidiaryId,
                              )
                            }
                            className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground"
                          >
                            <option value="admin">Admin</option>
                            <option value="contributor">Contributor</option>
                            <option value="viewer">Viewer</option>
                          </select>

                          {subsidiaries.length > 0 && m.role !== 'admin' && (
                            <select
                              aria-label={`Branch scope for ${m.email}`}
                              disabled={saving}
                              value={m.subsidiaryId ?? 'ALL'}
                              onChange={(e) =>
                                void handleUpdateMember(m, m.role, e.target.value)
                              }
                              className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                            >
                              <option value="ALL">All branches</option>
                              {subsidiaries.map((sub) => (
                                <option key={sub.id} value={sub.id}>
                                  {sub.town} only
                                </option>
                              ))}
                            </select>
                          )}

                          {confirmRemoveEmail === m.email ? (
                            <div className="inline-flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleRemove(m.email)}
                                className="cursor-pointer font-semibold text-destructive hover:underline"
                              >
                                Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveEmail(null)}
                                className="cursor-pointer text-muted-foreground hover:text-foreground"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveEmail(m.email)}
                              aria-label={`Revoke access for ${m.email}`}
                              className="cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive-surface hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-border bg-background/60 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer inline-flex h-9 items-center rounded-lg border border-border bg-card px-4 text-xs font-semibold text-foreground hover:bg-muted"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
