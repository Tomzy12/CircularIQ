import { useState } from 'react';
import type { User } from 'firebase/auth';
import { LogIn, LogOut, Menu, X } from 'lucide-react';

export type AppRoute = 'landing' | 'dashboard';

const LOGO_SRC = '/assets/aistudio/CircularIQ_Eco-Tech_Logo_0deae537.png';

interface SiteHeaderProps {
  route: AppRoute;
  isCalculatorActive?: boolean;
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onNavigate: (route: AppRoute, sectionId?: string) => void;
  onOpenCalculator: () => void;
}

export function SiteHeader({
  route,
  isCalculatorActive = false,
  user,
  authReady,
  signingIn,
  onSignIn,
  onSignOut,
  onNavigate,
  onOpenCalculator,
}: SiteHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLink = (targetRoute: AppRoute, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(targetRoute, sectionId);
  };

  const handleCalculator = () => {
    setMobileMenuOpen(false);
    onOpenCalculator();
  };

  const displayName = user?.displayName?.split(' ')[0] ?? user?.email?.split('@')[0] ?? 'Account';

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Uploaded CircularIQ Logo */}
        <button
          type="button"
          onClick={() => handleLink('landing')}
          aria-label="CircularIQ home"
          className="cursor-pointer flex items-center shrink-0 transition-opacity hover:opacity-85"
        >
          <img
            src={LOGO_SRC}
            alt="CircularIQ"
            className="h-10 w-auto max-w-[190px] object-contain"
          />
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-muted-foreground"
        >
          <button
            type="button"
            onClick={() => handleLink('landing', 'capabilities')}
            className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-foreground hover:underline underline-offset-4"
          >
            Capabilities
          </button>
          <button
            type="button"
            onClick={() => handleLink('landing', 'how-it-works')}
            className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-foreground hover:underline underline-offset-4"
          >
            How it works
          </button>
          <button
            type="button"
            onClick={handleCalculator}
            className={`cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-foreground hover:underline underline-offset-4 ${
              route === 'dashboard' && isCalculatorActive
                ? 'text-primary font-semibold underline underline-offset-4'
                : ''
            }`}
          >
            Calculator
          </button>
          <button
            type="button"
            onClick={() => handleLink('dashboard')}
            className={`cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-foreground hover:underline underline-offset-4 ${
              route === 'dashboard' && !isCalculatorActive
                ? 'text-primary font-semibold underline underline-offset-4'
                : ''
            }`}
          >
            Dashboard
          </button>
        </nav>

        {/* Zone 3: Real Sign In / Account action */}
        <div className="flex items-center gap-3 shrink-0">
          {!authReady ? (
            <div className="h-10 w-24 rounded-lg bg-muted" aria-hidden="true" />
          ) : user ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleLink('dashboard')}
                className="cursor-pointer hidden sm:inline-flex items-center gap-2 text-xs font-medium text-foreground whitespace-nowrap shrink-0 hover:text-primary"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="size-7 rounded-full border border-border object-cover"
                  />
                ) : null}
                <span className="max-w-[110px] truncate">{displayName}</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-muted"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={onSignIn}
              className="cursor-pointer inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground whitespace-nowrap shrink-0 transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              <LogIn className="size-4" aria-hidden="true" />
              {signingIn ? 'Signing in...' : 'Sign in'}
            </button>
          )}

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted"
          >
            {mobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-border bg-card px-4 py-3 space-y-1"
        >
          <button
            type="button"
            onClick={() => handleLink('landing', 'capabilities')}
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-foreground hover:bg-muted"
          >
            Capabilities
          </button>
          <button
            type="button"
            onClick={() => handleLink('landing', 'how-it-works')}
            className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-foreground hover:bg-muted"
          >
            How it works
          </button>
          <button
            type="button"
            onClick={handleCalculator}
            className={`block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-muted ${
              route === 'dashboard' && isCalculatorActive
                ? 'text-primary font-semibold'
                : 'text-foreground'
            }`}
          >
            Calculator
          </button>
          <button
            type="button"
            onClick={() => handleLink('dashboard')}
            className={`block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-muted ${
              route === 'dashboard' && !isCalculatorActive
                ? 'text-primary font-semibold'
                : 'text-foreground'
            }`}
          >
            Dashboard
          </button>
        </nav>
      )}
    </header>
  );
}

interface SiteFooterProps {
  onNavigate: (route: AppRoute, sectionId?: string) => void;
  onOpenCalculator: () => void;
}

export function SiteFooter({ onNavigate, onOpenCalculator }: SiteFooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-4 py-10 sm:flex-row sm:items-center sm:px-6">
        <div className="flex flex-col items-start gap-2">
          <img
            src={LOGO_SRC}
            alt="CircularIQ"
            className="h-9 w-auto max-w-[175px] object-contain"
          />
          <p className="text-xs text-muted-foreground">
            Plastic footprint tracking and EPR compliance workspace for African businesses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-muted-foreground">
          <button
            type="button"
            onClick={() => onNavigate('landing', 'capabilities')}
            className="cursor-pointer transition-colors hover:text-foreground"
          >
            Capabilities
          </button>
          <button
            type="button"
            onClick={() => onNavigate('landing', 'how-it-works')}
            className="cursor-pointer transition-colors hover:text-foreground"
          >
            How it works
          </button>
          <button
            type="button"
            onClick={onOpenCalculator}
            className="cursor-pointer transition-colors hover:text-foreground"
          >
            Calculator
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="cursor-pointer transition-colors hover:text-foreground"
          >
            Dashboard
          </button>
          <span className="text-muted-foreground/80">
            &copy; {year} CircularIQ
          </span>
        </div>
      </div>
    </footer>
  );
}
