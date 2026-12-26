import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/api';
import {
  ALL_CITIES,
  ALLERGEN_LABELS,
  AllergenKey,
  CardBrand,
  CityName,
  DietaryPreference,
  SavedPaymentMethod,
} from '../../types';
import { PaymentMethodsPanel } from './PaymentMethodsPanel';

const DIET_OPTIONS: DietaryPreference[] = ['Veg', 'Non-Veg', 'Jain'];
const ALLERGEN_KEYS = Object.keys(ALLERGEN_LABELS) as AllergenKey[];

interface ProfileViewProps {
  onToast: (type: 'success' | 'error', text: string) => void;
  isFirstRun?: boolean;
  paymentMethods: SavedPaymentMethod[];
  onAddPaymentMethod: (payload: {
    type: 'upi' | 'card' | 'netbanking' | 'wallet';
    label?: string;
    upiId?: string;
    cardBrand?: CardBrand;
    cardLast4?: string;
    cardHolder?: string;
    cardExpiry?: string;
    bankName?: string;
    walletProvider?: string;
    isDefault?: boolean;
  }) => Promise<void>;
  onSetDefaultPaymentMethod: (methodId: string) => Promise<void>;
  onDeletePaymentMethod: (methodId: string) => Promise<void>;
}

export function ProfileView({
  onToast,
  isFirstRun = false,
  paymentMethods,
  onAddPaymentMethod,
  onSetDefaultPaymentMethod,
  onDeletePaymentMethod,
}: ProfileViewProps) {
  const { user, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [city, setCity] = useState<CityName>(user?.city ?? 'Bengaluru');
  const [deliveryAddress, setDeliveryAddress] = useState(user?.deliveryAddress ?? '');
  const [diet, setDiet] = useState<DietaryPreference>(user?.dietaryPreference ?? 'Veg');
  const [allergens, setAllergens] = useState<AllergenKey[]>(user?.allergens ?? []);
  const [budget, setBudget] = useState(String(user?.defaultBudget ?? 400));
  const [saving, setSaving] = useState(false);

  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [mcpLoading, setMcpLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!user) return null;

  const toggleAllergen = (key: AllergenKey) => {
    setAllergens((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const numericBudget = Number(budget);
    if (!Number.isFinite(numericBudget) || numericBudget < 100) {
      onToast('error', 'Default food budget must be at least ₹100.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim() || user.fullName,
        city,
        deliveryAddress: deliveryAddress.trim() || user.deliveryAddress,
        dietaryPreference: diet,
        allergens,
        defaultBudget: numericBudget,
      });
      onToast('success', 'Profile and safety guardrails saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateMcpToken = async (rotate = false) => {
    setMcpLoading(true);
    try {
      const res = await apiRequest<{ mcpToken: string; tokenVersion: number; expiresInDays: number }>(
        '/api/auth/mcp-token',
        {
          method: 'POST',
          body: JSON.stringify({ rotate }),
        }
      );
      setMcpToken(res.mcpToken);
      setCopied(false);
      onToast('success', rotate ? 'Previous MCP token revoked and new bearer token issued.' : 'Per-user MCP bearer token generated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not issue MCP token.');
    } finally {
      setMcpLoading(false);
    }
  };

  const handleCopyToken = async () => {
    if (!mcpToken) return;
    try {
      await navigator.clipboard.writeText(mcpToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast('error', 'Copy blocked by browser permissions.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
      <div className="space-y-6">
      {/* Main M1 Profile Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-[#161922] border border-white/[0.08] p-6 space-y-6"
      >
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            {isFirstRun ? 'Complete Your Food Profile' : 'Profile & Safety Guardrails'}
          </h2>
          <p className="text-sm text-white/60 mt-1">
            These preferences are enforced strictly on the server for both Genie AI and external MCP clients.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="block text-xs font-semibold text-white/80">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl bg-[#0f1117] border border-white/10 py-2.5 px-3.5 text-sm text-white outline-none focus-visible:border-[#f96c06]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-email" className="block text-xs font-semibold text-white/80">
              Email Address
            </label>
            <input
              id="prof-email"
              type="email"
              value={user.email}
              disabled
              className="w-full rounded-xl bg-[#0f1117]/60 border border-white/[0.06] py-2.5 px-3.5 text-sm text-white/50 cursor-not-allowed"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-4">
          <div className="space-y-1.5">
            <label htmlFor="prof-city" className="block text-xs font-semibold text-white/80">
              City
            </label>
            <select
              id="prof-city"
              value={city}
              onChange={(e) => setCity(e.target.value as CityName)}
              className="w-full rounded-xl bg-[#0f1117] border border-white/10 py-2.5 px-3 text-sm text-white outline-none focus-visible:border-[#f96c06] cursor-pointer"
            >
              {ALL_CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-address" className="block text-xs font-semibold text-white/80">
              Delivery Address
            </label>
            <input
              id="prof-address"
              type="text"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Street, Apartment, City"
              className="w-full rounded-xl bg-[#0f1117] border border-white/10 py-2.5 px-3.5 text-sm text-white outline-none focus-visible:border-[#f96c06]"
            />
          </div>
        </div>

        {/* Dietary Preference */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-white/80">Dietary Preference</span>
          <div className="grid grid-cols-3 gap-2.5">
            {DIET_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setDiet(opt)}
                className={`py-2.5 px-3 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                  diet === opt
                    ? 'bg-[#f96c06] border-[#f96c06] text-white'
                    : 'bg-[#0f1117] border-white/10 text-white/70 hover:text-white'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        {/* Allergens */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-white/80">
            Food Allergens to Block ({allergens.length} selected)
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ALLERGEN_KEYS.map((key) => {
              const selected = allergens.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleAllergen(key)}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer text-center ${
                    selected
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#0f1117] border-white/10 text-white/60 hover:text-white'
                  }`}
                >
                  {ALLERGEN_LABELS[key]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Default Budget */}
        <div className="space-y-1.5 max-w-xs">
          <label htmlFor="prof-budget" className="block text-xs font-semibold text-white/80">
            Default Food Budget (₹)
          </label>
          <input
            id="prof-budget"
            type="number"
            min={100}
            max={20000}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className="w-full rounded-xl bg-[#0f1117] border border-white/10 py-2.5 px-3.5 font-mono text-sm text-white tabular-nums outline-none focus-visible:border-[#f96c06]"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] px-6 py-3 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>Save Profile &amp; Guardrails</span>
        </button>
      </form>

      <PaymentMethodsPanel
        methods={paymentMethods}
        onAddMethod={onAddPaymentMethod}
        onSetDefault={onSetDefaultPaymentMethod}
        onDelete={onDeletePaymentMethod}
        onToast={onToast}
      />
      </div>

      {/* Side Panel: Per-User MCP Bearer Token */}
      <aside className="rounded-2xl bg-[#161922] border border-white/[0.08] p-5 space-y-4 self-start">
        <div className="flex items-center gap-2 text-white">
          <KeyRound className="w-5 h-5 text-[#f96c06]" />
          <h3 className="font-display text-base font-bold">MCP Bearer Token</h3>
        </div>
        <p className="text-xs text-white/60 leading-relaxed">
          Connect ChatGPT, Claude, or Gemini assistants to Twiggy Genie using your personal scoped bearer token at{' '}
          <span className="font-mono text-white/85">/api/mcp/rpc</span>.
        </p>

        {mcpToken ? (
          <div className="space-y-2.5">
            <div className="rounded-xl bg-[#0f1117] border border-white/10 p-3 break-all font-mono text-[11px] text-[#ff9b42] max-h-28 overflow-y-auto nocturne-scroll">
              {mcpToken}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyToken}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Token'}</span>
              </button>
              <button
                type="button"
                disabled={mcpLoading}
                onClick={() => handleGenerateMcpToken(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 px-3 py-2 text-xs font-semibold text-rose-300 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Rotate</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={mcpLoading}
            onClick={() => handleGenerateMcpToken(false)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] py-2.5 px-4 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
          >
            {mcpLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            <span>Generate MCP Token</span>
          </button>
        )}

        <div className="pt-3 border-t border-white/[0.06] flex items-start gap-2 text-[11px] text-white/50">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>Tokens are bound strictly to your user ID. Rotating immediately revokes older tokens.</span>
        </div>
      </aside>
    </div>
  );
}
