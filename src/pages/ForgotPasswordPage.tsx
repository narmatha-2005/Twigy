import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Loader2, Mail } from 'lucide-react';
import { AuthShell } from '../components/auth/AuthShell';
import { PasswordInput } from '../components/auth/PasswordInput';
import { apiRequest } from '../services/api';

interface ForgotPasswordPageProps {
  onNavigate: (view: 'login' | 'signup' | 'forgot') => void;
}

export function ForgotPasswordPage({ onNavigate }: ForgotPasswordPageProps) {
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleRequestCode = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setFeedback({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string; demoRecoveryCode?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setFeedback({ type: 'success', text: res.message });
      if (res.demoRecoveryCode) {
        setDemoCode(res.demoRecoveryCode);
        setCode(res.demoRecoveryCode);
      }
      setStep('reset');
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to send code.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!code.trim() || newPassword.length < 8) {
      setFeedback({ type: 'error', text: 'Enter the 6-digit code and a new password (8+ chars with letters & numbers).' });
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), code: code.trim(), newPassword }),
      });
      setFeedback({ type: 'success', text: res.message });
      setTimeout(() => onNavigate('login'), 1200);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to reset password.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      mode="forgot"
      headingPrimary="Reset"
      headingAccent="Password"
      subtitle="We will get you back to ordering in seconds."
    >
      <div className="space-y-5">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6b5346] hover:text-[#f96c06] transition-colors cursor-pointer mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Login</span>
          </button>
          <h2 className="font-display text-2xl font-bold text-[#2c1810]">
            {step === 'request' ? 'Forgot your password?' : 'Enter recovery code'}
          </h2>
          <p className="text-sm text-[#6b5346] mt-1">
            {step === 'request'
              ? 'Enter your account email and we will generate a 6-digit recovery code.'
              : `Enter the 6-digit code issued for ${email} and choose a new password.`}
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

        {demoCode && step === 'reset' && (
          <div className="rounded-xl bg-[#fff4e8] border border-[#f7c894] px-3.5 py-2.5 text-xs text-[#6b3c10]">
            Local preview recovery code: <strong className="font-mono text-sm tracking-widest">{demoCode}</strong>
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestCode} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="forgot-email" className="block text-sm font-semibold text-[#2c1810]">
                Email Address
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#5c4338]">
                  <Mail className="w-[17px] h-[17px]" />
                </span>
                <input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#e6dcd4] bg-white py-3 pl-10 pr-4 text-[15px] text-[#2c1810] placeholder:text-[#9c867a] outline-none focus-visible:border-[#f96c06] focus-visible:ring-2 focus-visible:ring-[#f96c06]/35"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] py-3.5 px-5 text-[15px] font-bold text-white shadow-[0_10px_22px_-6px_rgba(249,108,6,0.55)] transition-all disabled:opacity-65 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Send Recovery Code</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reset-code" className="block text-sm font-semibold text-[#2c1810]">
                6-Digit Recovery Code
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#5c4338]">
                  <KeyRound className="w-[17px] h-[17px]" />
                </span>
                <input
                  id="reset-code"
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                  maxLength={6}
                  className="w-full rounded-xl border border-[#e6dcd4] bg-white py-3 pl-10 pr-4 font-mono text-[16px] tracking-widest text-[#2c1810] outline-none focus-visible:border-[#f96c06] focus-visible:ring-2 focus-visible:ring-[#f96c06]/35"
                />
              </div>
            </div>

            <PasswordInput
              id="reset-new-password"
              label="New Password"
              value={newPassword}
              onChange={setNewPassword}
              placeholder="At least 8 characters with numbers"
              autoComplete="new-password"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] py-3.5 px-5 text-[15px] font-bold text-white shadow-[0_10px_22px_-6px_rgba(249,108,6,0.55)] transition-all disabled:opacity-65 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Update Password</span>
            </button>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
