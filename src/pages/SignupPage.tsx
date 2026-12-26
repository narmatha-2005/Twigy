import { useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, Mail, User } from 'lucide-react';
import { AuthShell } from '../components/auth/AuthShell';
import { GoogleAuthButton } from '../components/auth/GoogleAuthButton';
import { PasswordInput } from '../components/auth/PasswordInput';
import { useAuth } from '../context/AuthContext';

interface SignupPageProps {
  onNavigate: (view: 'login' | 'signup' | 'forgot') => void;
  onAuthSuccess: (message: string) => void;
}

function getPasswordStrength(password: string): {
  score: number;
  label: string;
  barColor: string;
  textColor: string;
} {
  if (!password) {
    return { score: 0, label: '', barColor: 'bg-[#e6dcd4]', textColor: 'text-[#8a7568]' };
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', barColor: 'bg-red-500', textColor: 'text-red-600' };
  if (score === 2) return { score: 2, label: 'Fair', barColor: 'bg-amber-500', textColor: 'text-amber-600' };
  if (score === 3) return { score: 3, label: 'Good', barColor: 'bg-lime-600', textColor: 'text-lime-700' };
  return { score: 4, label: 'Strong', barColor: 'bg-emerald-600', textColor: 'text-emerald-700' };
}

export function SignupPage({ onNavigate, onAuthSuccess }: SignupPageProps) {
  const { signup } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!fullName.trim() || fullName.trim().length < 2) {
      errs.fullName = 'Please enter your full name.';
    }
    if (!email.trim()) {
      errs.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    if (password.length < 8) {
      errs.password = 'Use at least 8 characters.';
    } else if (!/[0-9]/.test(password) || !/[A-Za-z]/.test(password)) {
      errs.password = 'Include both letters and numbers.';
    }
    if (confirmPassword !== password) {
      errs.confirmPassword = 'Passwords do not match.';
    }
    if (!acceptedTerms) {
      errs.terms = 'Please accept the Terms and Conditions to continue.';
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
      const msg = await signup({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        acceptedTerms,
      });
      setFeedback({ type: 'success', text: msg });
      onAuthSuccess(msg);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create your account right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      mode="signup"
      headingPrimary="Create Your"
      headingAccent="Account"
      subtitle="Join Twiggy Genie and start your food journey!"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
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

        {/* Full Name */}
        <div className="space-y-1.5">
          <label htmlFor="signup-name" className="block text-sm font-semibold text-[#2c1810]">
            Full Name
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#5c4338]">
              <User className="w-[17px] h-[17px]" strokeWidth={1.9} />
            </span>
            <input
              id="signup-name"
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: '' }));
              }}
              placeholder="Enter your full name"
              autoComplete="name"
              disabled={submitting}
              className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-4 text-[15px] text-[#2c1810] placeholder:text-[#9c867a] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#f96c06]/35 ${
                fieldErrors.fullName
                  ? 'border-red-500 focus-visible:border-red-500'
                  : 'border-[#e6dcd4] focus-visible:border-[#f96c06]'
              }`}
            />
          </div>
          {fieldErrors.fullName && (
            <p className="text-xs font-medium text-red-600">{fieldErrors.fullName}</p>
          )}
        </div>

        {/* Email Address */}
        <div className="space-y-1.5">
          <label htmlFor="signup-email" className="block text-sm font-semibold text-[#2c1810]">
            Email Address
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#5c4338]">
              <Mail className="w-[17px] h-[17px]" strokeWidth={1.9} />
            </span>
            <input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
              }}
              placeholder="you@example.com"
              autoComplete="email"
              disabled={submitting}
              className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-4 text-[15px] text-[#2c1810] placeholder:text-[#9c867a] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#f96c06]/35 ${
                fieldErrors.email
                  ? 'border-red-500 focus-visible:border-red-500'
                  : 'border-[#e6dcd4] focus-visible:border-[#f96c06]'
              }`}
            />
          </div>
          {fieldErrors.email && (
            <p className="text-xs font-medium text-red-600">{fieldErrors.email}</p>
          )}
        </div>

        {/* Password + Strength Meter */}
        <div className="space-y-2">
          <PasswordInput
            id="signup-password"
            label="Password"
            value={password}
            onChange={(val) => {
              setPassword(val);
              if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
            }}
            placeholder="Create a password"
            autoComplete="new-password"
            error={fieldErrors.password}
            disabled={submitting}
          />
          {password.length > 0 && (
            <div className="flex items-center gap-2.5" aria-live="polite">
              <div className="flex-1 grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 rounded-full transition-colors ${
                      idx <= strength.score ? strength.barColor : 'bg-[#ebe2da]'
                    }`}
                  />
                ))}
              </div>
              <span className={`text-xs font-bold whitespace-nowrap ${strength.textColor}`}>
                {strength.label}
              </span>
            </div>
          )}
        </div>

        {/* Confirm Password */}
        <PasswordInput
          id="signup-confirm-password"
          label="Confirm Password"
          value={confirmPassword}
          onChange={(val) => {
            setConfirmPassword(val);
            if (fieldErrors.confirmPassword) setFieldErrors((p) => ({ ...p, confirmPassword: '' }));
          }}
          placeholder="Confirm your password"
          autoComplete="new-password"
          error={fieldErrors.confirmPassword}
          disabled={submitting}
        />

        {/* Terms Checkbox */}
        <div className="space-y-1 pt-0.5">
          <label className="inline-flex items-start gap-2 text-sm text-[#4d3326] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => {
                setAcceptedTerms(e.target.checked);
                if (fieldErrors.terms) setFieldErrors((p) => ({ ...p, terms: '' }));
              }}
              className="mt-0.5 h-4 w-4 rounded border-[#d3c2b6] accent-[#f96c06] cursor-pointer shrink-0"
            />
            <span>
              I agree to the{' '}
              <span className="font-semibold text-[#f96c06]">Terms and Conditions</span>
            </span>
          </label>
          {fieldErrors.terms && (
            <p className="text-xs font-medium text-red-600">{fieldErrors.terms}</p>
          )}
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] py-3 px-5 text-[15px] font-bold text-white shadow-[0_10px_22px_-6px_rgba(249,108,6,0.55)] transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f96c06]/45 disabled:opacity-65 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Creating account...</span>
            </>
          ) : (
            <>
              <span>Create Account</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2.4} />
            </>
          )}
        </button>

        {/* Divider */}
        <div className="flex items-center gap-3 py-0.5">
          <span className="h-px flex-1 bg-[#ebe2da]" />
          <span className="text-xs font-medium text-[#8a7568]">or</span>
          <span className="h-px flex-1 bg-[#ebe2da]" />
        </div>

        <GoogleAuthButton
          disabled={submitting}
          onSuccess={(msg) => {
            setFeedback({ type: 'success', text: msg });
            onAuthSuccess(msg);
          }}
          onError={(msg) => setFeedback({ type: 'error', text: msg })}
        />

        <p className="pt-1 text-center text-sm text-[#4d3326]">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="font-bold text-[#f96c06] hover:text-[#d95700] hover:underline transition-colors cursor-pointer"
          >
            Login
          </button>
        </p>
      </form>
    </AuthShell>
  );
}
