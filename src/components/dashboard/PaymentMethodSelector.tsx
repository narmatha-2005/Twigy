import { useState } from 'react';
import {
  Banknote,
  Building2,
  CreditCard,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import {
  CardBrand,
  PaymentMethodType,
  PaymentSelectionInput,
  SavedPaymentMethod,
} from '../../types';

const BANKS = ['HDFC Bank', 'ICICI Bank', 'SBI', 'Axis Bank', 'Kotak Mahindra', 'Canara Bank'];
const WALLETS = ['Twiggy Wallet', 'Paytm Wallet', 'Amazon Pay', 'PhonePe Wallet'];
const CARD_BRANDS: CardBrand[] = ['Visa', 'Mastercard', 'RuPay', 'Amex'];

interface PaymentMethodSelectorProps {
  savedMethods: SavedPaymentMethod[];
  value: PaymentSelectionInput;
  onChange: (next: PaymentSelectionInput) => void;
  compact?: boolean;
}

export function PaymentMethodSelector({
  savedMethods,
  value,
  onChange,
  compact = false,
}: PaymentMethodSelectorProps) {
  const [quickUpi, setQuickUpi] = useState(value.upiId ?? '');
  const [quickCardBrand, setQuickCardBrand] = useState<CardBrand>(value.cardBrand ?? 'Visa');
  const [quickCardLast4, setQuickCardLast4] = useState(value.cardLast4 ?? '4242');
  const [quickBank, setQuickBank] = useState(value.bankName ?? BANKS[0]);
  const [quickWallet, setQuickWallet] = useState(value.walletProvider ?? WALLETS[0]);

  const activeType: PaymentMethodType | 'saved' = value.methodId ? 'saved' : value.type ?? 'upi';

  const selectQuick = (type: PaymentMethodType) => {
    if (type === 'upi') {
      onChange({ type: 'upi', upiId: quickUpi.trim() || undefined });
    } else if (type === 'card') {
      onChange({
        type: 'card',
        cardBrand: quickCardBrand,
        cardLast4: /^\d{4}$/.test(quickCardLast4) ? quickCardLast4 : '4242',
      });
    } else if (type === 'netbanking') {
      onChange({ type: 'netbanking', bankName: quickBank });
    } else if (type === 'wallet') {
      onChange({ type: 'wallet', walletProvider: quickWallet });
    } else {
      onChange({ type: 'cod' });
    }
  };

  const quickOptions: Array<{ type: PaymentMethodType; label: string; icon: typeof Smartphone }> = [
    { type: 'upi', label: 'UPI', icon: Smartphone },
    { type: 'card', label: 'Card', icon: CreditCard },
    { type: 'netbanking', label: 'NetBank', icon: Building2 },
    { type: 'wallet', label: 'Wallet', icon: Wallet },
    { type: 'cod', label: 'COD', icon: Banknote },
  ];

  return (
    <div className="rounded-xl bg-[#0f1117] border border-white/10 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-white uppercase tracking-wider">
          Payment Method
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
          <ShieldCheck className="w-3 h-3" />
          Simulated checkout
        </span>
      </div>

      {/* Saved Methods */}
      {savedMethods.length > 0 && (
        <div className="space-y-1.5">
          {savedMethods.map((pm) => {
            const selected = value.methodId === pm.id;
            const detail =
              pm.type === 'upi'
                ? pm.upiId
                : pm.type === 'card'
                ? `${pm.cardBrand} •••• ${pm.cardLast4}`
                : pm.type === 'netbanking'
                ? pm.bankName
                : pm.walletProvider;
            return (
              <button
                key={pm.id}
                type="button"
                onClick={() => onChange({ methodId: pm.id, type: pm.type })}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 border text-left text-xs transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#5271ff]/15 border-[#5271ff] text-white'
                    : 'bg-[#161922] border-white/[0.08] text-white/75 hover:border-white/25'
                }`}
              >
                <span className="truncate font-semibold">{pm.label}</span>
                <span className="text-[11px] text-white/55 truncate shrink-0">{detail}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Quick Payment Tabs */}
      <div className={`grid ${compact ? 'grid-cols-5' : 'grid-cols-5'} gap-1.5`}>
        {quickOptions.map((opt) => {
          const Icon = opt.icon;
          const active = activeType === opt.type;
          return (
            <button
              key={opt.type}
              type="button"
              onClick={() => selectQuick(opt.type)}
              className={`flex flex-col items-center justify-center gap-1 rounded-lg py-2 px-1 border text-[10px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#5271ff] border-[#5271ff] text-white'
                  : 'bg-[#161922] border-white/[0.08] text-white/65 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Inline fields for active quick payment method */}
      {activeType === 'upi' && (
        <input
          type="text"
          value={quickUpi}
          onChange={(e) => {
            setQuickUpi(e.target.value);
            onChange({ type: 'upi', upiId: e.target.value.trim() || undefined });
          }}
          placeholder="UPI ID (e.g. name@okaxis)"
          className="w-full rounded-lg bg-[#161922] border border-white/10 px-2.5 py-2 text-xs text-white placeholder:text-white/35 outline-none focus-visible:border-[#5271ff]"
        />
      )}

      {activeType === 'card' && (
        <div className="grid grid-cols-[1fr_100px] gap-2">
          <select
            value={quickCardBrand}
            onChange={(e) => {
              const brand = e.target.value as CardBrand;
              setQuickCardBrand(brand);
              onChange({ type: 'card', cardBrand: brand, cardLast4: /^\d{4}$/.test(quickCardLast4) ? quickCardLast4 : '4242' });
            }}
            aria-label="Card network"
            className="rounded-lg bg-[#161922] border border-white/10 px-2 py-2 text-xs text-white outline-none focus-visible:border-[#5271ff]"
          >
            {CARD_BRANDS.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={quickCardLast4}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
              setQuickCardLast4(digits);
              onChange({ type: 'card', cardBrand: quickCardBrand, cardLast4: digits });
            }}
            placeholder="Last 4"
            aria-label="Card last 4 digits"
            className="rounded-lg bg-[#161922] border border-white/10 px-2.5 py-2 font-mono text-xs text-white outline-none focus-visible:border-[#5271ff]"
          />
          <p className="col-span-2 text-[10px] text-white/45">
            Demo mode: enter only the last 4 digits. Never enter a full card number or CVV.
          </p>
        </div>
      )}

      {activeType === 'netbanking' && (
        <select
          value={quickBank}
          onChange={(e) => {
            setQuickBank(e.target.value);
            onChange({ type: 'netbanking', bankName: e.target.value });
          }}
          aria-label="Select bank"
          className="w-full rounded-lg bg-[#161922] border border-white/10 px-2.5 py-2 text-xs text-white outline-none focus-visible:border-[#5271ff]"
        >
          {BANKS.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
      )}

      {activeType === 'wallet' && (
        <select
          value={quickWallet}
          onChange={(e) => {
            setQuickWallet(e.target.value);
            onChange({ type: 'wallet', walletProvider: e.target.value });
          }}
          aria-label="Select wallet"
          className="w-full rounded-lg bg-[#161922] border border-white/10 px-2.5 py-2 text-xs text-white outline-none focus-visible:border-[#5271ff]"
        >
          {WALLETS.map((w) => (
            <option key={w} value={w}>{w}</option>
          ))}
        </select>
      )}

      {activeType === 'cod' && (
        <p className="text-[11px] text-white/60">
          Pay cash or UPI directly to the courier on arrival.
        </p>
      )}
    </div>
  );
}
