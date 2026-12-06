import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  CircleAlert,
  CircleCheck,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { useTheme } from '../context/ThemeContext';
import { errorMsg } from '../services/demoClient';
import { cn } from '../utils/formatters';
import { Brand, Button } from '../components/ui/Primitives';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  const { signIn, signUp, session } = useAppStore();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const loc = useLocation();
  const redirectTo = (loc.state as { from?: string } | null)?.from || '/dashboard';

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (session) return <Navigate to={redirectTo} replace />;

  const switchMode = (m: 'signin' | 'signup') => {
    setMode(m);
    setFieldErrors({});
    setFormError(null);
    setFormSuccess(null);
    setPassword('');
    setConfirmPassword('');
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (mode === 'signup' && !name.trim()) errs.name = 'Full name is required.';
    if (!email.trim()) errs.email = 'Email is required.';
    else if (!EMAIL_RE.test(email.trim())) errs.email = 'Enter a valid email address.';
    if (!password) errs.password = 'Password is required.';
    else if (mode === 'signup' && password.length < 8) errs.password = 'Use at least 8 characters.';
    if (mode === 'signup') {
      if (!confirmPassword) errs.confirmPassword = 'Confirm your password.';
      else if (confirmPassword !== password) errs.confirmPassword = 'Passwords do not match.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signIn(email.trim(), password);
        navigate(redirectTo, { replace: true });
        return;
      }
      const created = await signUp({ name: name.trim(), email: email.trim(), password });
      setMode('signin');
      setName('');
      setPassword('');
      setConfirmPassword('');
      setFieldErrors({});
      setEmail(created.email);
      setFormSuccess(`Account created for ${created.email}. Sign in to continue.`);
    } catch (err) {
      setFormError(errorMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoCredentials = () => {
    setMode('signin');
    setFieldErrors({});
    setFormError(null);
    setEmail('operator@municipality.gov.in');
    setPassword('CleanWatch2026!');
  };

  return (
    <div className="relative flex min-h-full flex-col items-center justify-center cw-canvas-bg px-4 py-10">
      <button
        type="button"
        onClick={toggleTheme}
        className="absolute right-4 top-4 rounded-btn border border-line bg-surface p-2 text-content-secondary shadow-card transition hover:bg-elevated hover:text-content"
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {theme === 'dark' ? (
          <Sun className="h-5 w-5 text-warn" aria-hidden="true" />
        ) : (
          <Moon className="h-5 w-5 text-accent-strong" aria-hidden="true" />
        )}
      </button>

      <div className="w-full max-w-[440px]">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <Brand />
          <h1 className="text-page-title text-content">
            {mode === 'signin' ? 'Administrator sign in' : 'Create administrator account'}
          </h1>
          <p className="text-body text-content-muted">
            Illegal Dumping Detection System · Municipal monitoring console
          </p>
        </div>

        <div className="card p-6 shadow-raised">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-btn border border-line bg-canvas p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => switchMode('signin')}
              className={cn(
                'flex h-9 items-center justify-center gap-2 rounded-[6px] text-meta font-medium transition',
                mode === 'signin' ? 'bg-surface text-content shadow-card' : 'text-content-muted hover:text-content',
              )}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={cn(
                'flex h-9 items-center justify-center gap-2 rounded-[6px] text-meta font-medium transition',
                mode === 'signup' ? 'bg-surface text-content shadow-card' : 'text-content-muted hover:text-content',
              )}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Sign Up
            </button>
          </div>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {formSuccess ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-btn border border-ok/40 bg-ok/10 px-3 py-2.5 text-meta text-content"
              >
                <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
                <span>{formSuccess}</span>
              </div>
            ) : null}

            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-btn border border-alert/40 bg-alert/10 px-3 py-2.5 text-meta text-content"
              >
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-alert" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            {mode === 'signup' ? (
              <div>
                <label htmlFor="name" className="mb-2 block text-meta font-medium text-content-secondary">
                  Full name
                </label>
                <div className="relative">
                  <UserRound
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="input-base pl-9"
                    placeholder="Operator name"
                  />
                </div>
                {fieldErrors.name ? (
                  <p role="alert" className="mt-1.5 text-meta text-alert">
                    {fieldErrors.name}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div>
              <label htmlFor="email" className="mb-2 block text-meta font-medium text-content-secondary">
                Email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
                  aria-hidden="true"
                />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-base pl-9"
                  placeholder="operator@municipality.gov.in"
                />
              </div>
              {fieldErrors.email ? (
                <p role="alert" className="mt-1.5 text-meta text-alert">
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="password" className="mb-2 block text-meta font-medium text-content-secondary">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  name="password"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-base pl-9 pr-11"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((p) => !p)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 rounded-btn p-2 text-content-muted transition hover:bg-elevated hover:text-content"
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                >
                  {showPwd ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {fieldErrors.password ? (
                <p role="alert" className="mt-1.5 text-meta text-alert">
                  {fieldErrors.password}
                </p>
              ) : null}
            </div>

            {mode === 'signup' ? (
              <div>
                <label htmlFor="confirm-password" className="mb-2 block text-meta font-medium text-content-secondary">
                  Confirm password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="confirm-password"
                    name="confirm-password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="input-base pl-9"
                    placeholder="Repeat password"
                  />
                </div>
                {fieldErrors.confirmPassword ? (
                  <p role="alert" className="mt-1.5 text-meta text-alert">
                    {fieldErrors.confirmPassword}
                  </p>
                ) : null}
              </div>
            ) : null}

            <Button
              type="submit"
              block
              loading={submitting}
              icon={
                mode === 'signin' ? (
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                )
              }
            >
              {submitting
                ? mode === 'signin'
                  ? 'Signing in…'
                  : 'Creating account…'
                : mode === 'signin'
                  ? 'Sign In'
                  : 'Create account'}
            </Button>
          </form>

          {mode === 'signin' ? (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-btn border border-line bg-canvas px-3 py-2 text-meta">
              <span className="text-content-muted">Demo operator available</span>
              <button
                type="button"
                onClick={fillDemoCredentials}
                className="font-medium text-accent hover:underline"
              >
                Use demo credentials
              </button>
            </div>
          ) : (
            <p className="mt-4 text-[11px] leading-relaxed text-content-muted">
              Accounts created here are administrator accounts for this console. After registering you will be asked to sign in.
            </p>
          )}

          <p className="mt-4 text-meta text-content-muted">
            Demo Mode: accounts and dataset videos are stored locally in this browser. No external backend or live CCTV camera is connected.
          </p>
        </div>

        <p className="mt-4 flex items-center justify-center gap-2 text-center text-meta text-content-muted">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Authorised municipal operators only. Access is logged.
        </p>
      </div>
    </div>
  );
}
