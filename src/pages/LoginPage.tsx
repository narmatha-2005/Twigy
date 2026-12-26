import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { AuthShell } from '../components/auth/AuthShell';
import { GoogleAuthButton } from '../components/auth/GoogleAuthButton';
import { PasswordInput } from '../components/auth/PasswordInput';
import { useAuth } from '../context/AuthContext';

interface LoginPageProps {
  onNavigate: (view: 'login' | 'signup' | 'forgot') => void;
  onAuthSuccess: (message: string) => void;
}

export function LoginPage({ onNavigate, onAuthSuccess }: LoginPageProps) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validate = (): boolean => {
    const errs: { email?: string; password?: string } = {};
    const trimmed = email.trim();
    if (!trimmed) {
      errs.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      errs.email = 'Enter a valid email address (e.g., you@example.com).';
    }
    if (!password) {
      errs.password = 'Password is required.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const msg = await login(email.trim(), password, rememberMe);
      setFeedback({ type: 'success', text: msg });
      onAuthSuccess(msg);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to log in right now. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      mode="login"
      headingPrimary="Welcome"
      headingAccent="Back!"
      subtitle="Discover. Decide. Order. Track."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="mb-5">
          <h2 className="font-display text-2xl font-bold text-[#2c1810] tracking-tight">
            Sign in to your account
          </h2>
          <p className="text-sm text-[#6b5346] mt-1">
            Order safely with your saved dietary profile and Genie AI.
          </p>
        </div>

        {feedback && (
          <div
            role="alert"
            className={`flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
              feedback.type === 'error'
                ? 'bg-red-50 text-red-700 border border-red-200'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Email Address */}
        <div className="space-y-1.5">
          <label htmlFor="login-email" className="block text-sm font-semibold text-[#2c1810]">
            Email Address
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#5c4338]">
              <Mail className="w-[17px] h-[17px]" strokeWidth={1.9} />
            </span>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
              }}
              placeholder="you@example.com"
              autoComplete="email"
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.email)}
              className={`w-full rounded-xl border bg-white py-3 pl-10 pr-4 text-[15px] text-[#2c1810] placeholder:text-[#9c867a] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#f96c06]/35 ${
                fieldErrors.email
                  ? 'border-red-500 focus-visible:border-red-500'
                  : 'border-[#e6dcd4] focus-visible:border-[#f96c06]'
              } disabled:opacity-60`}
            />
          </div>
          {fieldErrors.email && (
            <p className="text-xs font-medium text-red-600">{fieldErrors.email}</p>
          )}
        </div>

        {/* Password */}
        <PasswordInput
          id="login-password"
          label="Password"
          value={password}
          onChange={(val) => {
            setPassword(val);
            if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
          }}
          placeholder="Enter your password"
          autoComplete="current-password"
          error={fieldErrors.password}
          disabled={submitting}
        />

        {/* Remember Me + Forgot Password */}
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <label className="inline-flex items-center gap-2 text-sm text-[#4d3326] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-[#d3c2b6] accent-[#f96c06] cursor-pointer"
            />
            <span>Remember Me</span>
          </label>
          <button
            type="button"
            onClick={() => onNavigate('forgot')}
            className="text-sm font-semibold text-[#f96c06] hover:text-[#d95700] hover:underline transition-colors cursor-pointer whitespace-nowrap"
          >
            Forgot Password?
          </button>
        </div>

        {/* Primary Login Button */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] py-3.5 px-5 text-[15px] font-bold text-white shadow-[0_10px_22px_-6px_rgba(249,108,6,0.55)] transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f96c06]/45 disabled:opacity-65 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Signing in...</span>
            </>
          ) : (
            <>
              <span>Login</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2.4} />
            </>
          )}
        </button>

        {/* Divider */}
        <div className="flex items-center gap-3 py-1">
          <span className="h-px flex-1 bg-[#ebe2da]" />
          <span className="text-xs font-medium text-[#8a7568]">or</span>
          <span className="h-px flex-1 bg-[#ebe2da]" />
        </div>

        {/* Google OAuth */}
        <GoogleAuthButton
          disabled={submitting}
          onSuccess={(msg) => {
            setFeedback({ type: 'success', text: msg });
            onAuthSuccess(msg);
          }}
          onError={(msg) => setFeedback({ type: 'error', text: msg })}
        />

        {/* Signup Link */}
        <p className="pt-2 text-center text-sm text-[#4d3326]">
          Don&apos;t have an account?{' '}
          <button
            type="button"
            onClick={() => onNavigate('signup')}
            className="font-bold text-[#f96c06] hover:text-[#d95700] hover:underline transition-colors cursor-pointer"
          >
            Sign Up
          </button>
        </p>
      </form>
    </AuthShell>
  );
}
