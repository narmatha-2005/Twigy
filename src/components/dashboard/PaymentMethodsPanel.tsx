import { useState, type FormEvent } from 'react';
import {
  Building2,
  CreditCard,
  Loader2,
  Plus,
  ShieldCheck,
  Smartphone,
  Star,
  Trash2,
  Wallet,
} from 'lucide-react';
import { CardBrand, SavedPaymentMethod } from '../../types';

const BANKS = ['HDFC Bank', 'ICICI Bank', 'SBI', 'Axis Bank', 'Kotak Mahindra', 'Canara Bank'];
const WALLETS = ['Twiggy Wallet', 'Paytm Wallet', 'Amazon Pay', 'PhonePe Wallet'];
const CARD_BRANDS: CardBrand[] = ['Visa', 'Mastercard', 'RuPay', 'Amex'];

interface PaymentMethodsPanelProps {
  methods: SavedPaymentMethod[];
  onAddMethod: (payload: {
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
  onSetDefault: (methodId: string) => Promise<void>;
  onDelete: (methodId: string) => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function PaymentMethodsPanel({
  methods,
  onAddMethod,
  onSetDefault,
  onDelete,
  onToast,
}: PaymentMethodsPanelProps) {
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<'upi' | 'card' | 'netbanking' | 'wallet'>('upi');
  const [label, setLabel] = useState('');
  const [upiId, setUpiId] = useState('');
  const [cardBrand, setCardBrand] = useState<CardBrand>('Visa');
  const [cardLast4, setCardLast4] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [bankName, setBankName] = useState(BANKS[0]);
  const [walletProvider, setWalletProvider] = useState(WALLETS[0]);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onAddMethod({
        type,
        label: label.trim() || undefined,
        upiId: type === 'upi' ? upiId.trim() : undefined,
        cardBrand: type === 'card' ? cardBrand : undefined,
        cardLast4: type === 'card' ? cardLast4.trim() : undefined,
        cardHolder: type === 'card' ? cardHolder.trim() || undefined : undefined,
        cardExpiry: type === 'card' ? cardExpiry.trim() : undefined,
        bankName: type === 'netbanking' ? bankName : undefined,
        walletProvider: type === 'wallet' ? walletProvider : undefined,
        isDefault: methods.length === 0,
      });
      setLabel('');
      setUpiId('');
      setCardLast4('');
      setCardHolder('');
      setCardExpiry('');
      setShowForm(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save payment method.');
    } finally {
      setSaving(false);
    }
  };

  const renderIcon = (t: SavedPaymentMethod['type']) => {
    if (t === 'upi') return <Smartphone className="w-4 h-4 text-emerald-400" />;
    if (t === 'card') return <CreditCard className="w-4 h-4 text-sky-400" />;
    if (t === 'netbanking') return <Building2 className="w-4 h-4 text-indigo-400" />;
    return <Wallet className="w-4 h-4 text-amber-400" />;
  };

  return (
    <section className="rounded-2xl bg-[#161922] border border-white/[0.08] p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#5271ff]" />
            Saved Payment Methods
          </h3>
          <p className="text-xs text-white/55 mt-0.5">
            Simulated checkout only. No real charges, and full card numbers/CVVs are never stored.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#5271ff] hover:bg-[#4160eb] px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showForm ? 'Close' : 'Add Method'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-[#0f1117] border border-white/10 p-4 space-y-3"
        >
          <div className="grid grid-cols-4 gap-1.5">
            {(['upi', 'card', 'netbanking', 'wallet'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer capitalize ${
                  type === t
                    ? 'bg-[#5271ff] border-[#5271ff] text-white'
                    : 'bg-[#161922] border-white/10 text-white/65 hover:text-white'
                }`}
              >
                {t === 'netbanking' ? 'NetBank' : t.toUpperCase()}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Nickname (optional, e.g. Personal UPI)"
            className="w-full rounded-lg bg-[#161922] border border-white/10 px-3 py-2 text-xs text-white outline-none focus-visible:border-[#5271ff]"
          />

          {type === 'upi' && (
            <input
              type="text"
              required
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@okaxis"
              className="w-full rounded-lg bg-[#161922] border border-white/10 px-3 py-2 text-xs text-white outline-none focus-visible:border-[#5271ff]"
            />
          )}

          {type === 'card' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={cardBrand}
                onChange={(e) => setCardBrand(e.target.value as CardBrand)}
                className="rounded-lg bg-[#161922] border border-white/10 px-3 py-2 text-xs text-white outline-none focus-visible:border-[#5271ff]"
              >
                {CARD_BRANDS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
              <input
                type="text"
                required
                inputMode="numeric"
                maxLength={4}
                value={cardLast4}
                onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Last 4 digits"
                className="rounded-lg bg-[#161922] border border-white/10 px-3 py-2 font-mono text-xs text-white outline-none focus-visible:border-[#5271ff]"
              />
              <input
                type="text"
                required
                maxLength={5}
                value={cardExpiry}
                onChange={(e) => setCardExpiry(e.target.value)}
                placeholder="MM/YY"
                className="rounded-lg bg-[#161922] border border-white/10 px-3 py-2 font-mono text-xs text-white outline-none focus-visible:border-[#5271ff]"
              />
              <input
                type="text"
                value={cardHolder}
                onChange={(e) => setCardHolder(e.target.value)}
                placeholder="Cardholder name (optional)"
                className="sm:col-span-3 rounded-lg bg-[#161922] border border-white/10 px-3 py-2 text-xs text-white outline-none focus-visible:border-[#5271ff]"
              />
            </div>
          )}

          {type === 'netbanking' && (
            <select
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="w-full rounded-lg bg-[#161922] border border-white/10 px-3 py-2 text-xs text-white outline-none focus-visible:border-[#5271ff]"
            >
              {BANKS.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          )}

          {type === 'wallet' && (
            <select
              value={walletProvider}
              onChange={(e) => setWalletProvider(e.target.value)}
              className="w-full rounded-lg bg-[#161922] border border-white/10 px-3 py-2 text-xs text-white outline-none focus-visible:border-[#5271ff]"
            >
              {WALLETS.map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            <span>Save Payment Method</span>
          </button>
        </form>
      )}

      {/* List of saved methods */}
      <div className="space-y-2.5">
        {methods.length === 0 ? (
          <div className="rounded-xl bg-[#0f1117] border border-white/[0.06] px-4 py-5 text-center text-xs text-white/50">
            No saved payment methods yet. You can still pay via UPI, Card, Net Banking, Wallet, or Cash on Delivery at checkout.
          </div>
        ) : (
          methods.map((pm) => {
            const detail =
              pm.type === 'upi'
                ? pm.upiId
                : pm.type === 'card'
                ? `${pm.cardBrand} •••• ${pm.cardLast4} · Exp ${pm.cardExpiry}`
                : pm.type === 'netbanking'
                ? pm.bankName
                : pm.walletProvider;
            return (
              <div
                key={pm.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#0f1117] border border-white/[0.08] px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#161922] border border-white/10 flex items-center justify-center shrink-0">
                    {renderIcon(pm.type)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate flex items-center gap-2">
                      <span>{pm.label}</span>
                      {pm.isDefault && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          DEFAULT
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-white/55 truncate">{detail}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!pm.isDefault && (
                    <button
                      type="button"
                      onClick={() => onSetDefault(pm.id)}
                      title="Set as default"
                      className="p-2 rounded-lg text-white/55 hover:text-[#ff9b42] hover:bg-white/10 cursor-pointer"
                    >
                      <Star className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(pm.id)}
                    title="Remove payment method"
                    className="p-2 rounded-lg text-white/55 hover:text-rose-400 hover:bg-white/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
