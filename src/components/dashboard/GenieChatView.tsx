import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Loader2,
  Send,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  ALL_LANGUAGES,
  GenieMessage,
  LANGUAGE_LABELS,
  Order,
  OrderPreview,
  PaymentSelectionInput,
  PreferredLanguage,
  ReviewAlternative,
  SavedPaymentMethod,
  UserProfile,
} from '../../types';
import { LiveOrderTrackerCard } from './LiveOrderTrackerCard';
import { PaymentMethodSelector } from './PaymentMethodSelector';
import { ReviewWarningCard } from './ReviewWarningCard';

const GENIE_AVATAR = '/src/assets/images/genie_mascot_login_1798258120965.jpg';

interface GenieChatViewProps {
  user: UserProfile;
  language: PreferredLanguage;
  onLanguageChange: (lang: PreferredLanguage) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  messages: GenieMessage[];
  liveOrders: Order[];
  savedPaymentMethods: SavedPaymentMethod[];
  sseConnected: boolean;
  sending: boolean;
  onSendMessage: (text: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onConfirmPreviewYes: (
    preview: OrderPreview,
    confirmHighValue?: boolean,
    payment?: PaymentSelectionInput
  ) => Promise<void>;
  onAdvanceOrder: (orderId: string) => Promise<void>;
  onConfirmDelivery: (orderId: string) => Promise<void>;
  onCancelOrder: (orderId: string) => Promise<void>;
}

export function GenieChatView({
  user,
  language,
  onLanguageChange,
  soundEnabled,
  onToggleSound,
  messages,
  liveOrders,
  savedPaymentMethods,
  sseConnected,
  sending,
  onSendMessage,
  onClearHistory,
  onConfirmPreviewYes,
  onAdvanceOrder,
  onConfirmDelivery,
  onCancelOrder,
}: GenieChatViewProps) {
  const [input, setInput] = useState('');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [highValueAcks, setHighValueAcks] = useState<Record<string, boolean>>({});
  const [riskAcks, setRiskAcks] = useState<Record<string, boolean>>({});
  const [paymentByPreview, setPaymentByPreview] = useState<Record<string, PaymentSelectionInput>>({});
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setInput('');
    await onSendMessage(trimmed);
  };

  const handleSwitchAlternative = async (alt: ReviewAlternative) => {
    if (sending) return;
    await onSendMessage(
      `Switch to the better-rated alternative ${alt.name} (${alt.restaurantId}) in ${alt.city} and show me safe options from its menu.`
    );
  };

  const resolveLiveOrder = (snapshot: Order): Order =>
    liveOrders.find((o) => o.orderId === snapshot.orderId) ?? snapshot;

  return (
    <div className="flex flex-col h-[calc(100vh-128px)] min-h-[560px] max-w-4xl mx-auto rounded-2xl bg-[#161922] border border-white/[0.08] overflow-hidden">
      {/* Header: Genie branding, dynamic language selector, sound alert toggle, clear chat */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-white/[0.08] bg-[#1a1e29]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full overflow-hidden bg-[#ffebd6] border border-[#f96c06]/40 shrink-0">
            <img
              src={GENIE_AVATAR}
              alt="Twiggy Genie"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-white truncate">
              Twiggy Genie
            </h2>
            <p className="text-xs text-white/55 truncate">
              {user.city} · {user.dietaryPreference}
              {user.allergens.length > 0 ? ` · Avoiding ${user.allergens.join(', ')}` : ''}
              {` · Budget ₹${user.defaultBudget}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f1117] border border-white/15 px-2.5 py-1.5">
            <Globe className="w-3.5 h-3.5 text-[#f96c06] shrink-0" />
            <select
              aria-label="Select chat language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as PreferredLanguage)}
              className="bg-transparent text-xs font-semibold text-white outline-none cursor-pointer"
            >
              {ALL_LANGUAGES.map((lang) => (
                <option key={lang} value={lang} className="bg-[#161922] text-white">
                  {LANGUAGE_LABELS[lang]}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute alert sounds' : 'Enable alert sounds'}
            title={soundEnabled ? 'Alert sounds on' : 'Alert sounds muted'}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              soundEnabled
                ? 'bg-[#0f1117] border-white/15 text-[#ff9b42] hover:bg-white/10'
                : 'bg-[#0f1117] border-white/10 text-white/40 hover:text-white'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              aria-label="Clear conversation"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Dynamic Message Stream — zero predefined questions or suggestion buttons */}
      <div className="flex-1 overflow-y-auto nocturne-scroll px-5 py-6 space-y-5">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-12 space-y-4">
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[#ffebd6] shadow-lg">
              <img
                src={GENIE_AVATAR}
                alt="Twiggy Genie"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-2xl font-bold text-white">
                How can I help, {user.fullName.split(' ')[0]}?
              </h3>
              <p className="text-sm text-white/60 leading-relaxed">
                Describe anything you want to eat in your own words — English, Tamil, Tanglish, Hindi, or any Indian language. I check dietary safety, allergens, budget, restaurant ratings, and track your order live.
              </p>
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const preview = msg.preview ?? null;
          const previewWarning = preview?.reviewWarning ?? null;
          const standaloneWarning =
            msg.reviewWarning && msg.reviewWarning.severity !== 'none' && !previewWarning
              ? msg.reviewWarning
              : null;
          const requiresHighRiskAck = previewWarning?.severity === 'high';
          const highValueBlocked = Boolean(
            preview?.requiresHighValueConfirm && !highValueAcks[preview.previewId]
          );
          const riskBlocked = Boolean(
            requiresHighRiskAck && preview && !riskAcks[preview.previewId]
          );
          const liveOrder = msg.order ? resolveLiveOrder(msg.order) : null;

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#f96c06] text-white font-medium rounded-br-sm'
                    : 'bg-[#1e222f] text-white/90 border border-white/[0.06] rounded-bl-sm'
                }`}
              >
                {msg.text}
              </div>

              {/* Subtle MCP tool trace */}
              {msg.toolEvents && msg.toolEvents.length > 0 && (
                <div className="mt-2 max-w-[90%] flex flex-wrap gap-1.5">
                  {msg.toolEvents.map((ev, idx) => (
                    <div
                      key={`${msg.id}-ev-${idx}`}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-mono ${
                        ev.ok
                          ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                      }`}
                    >
                      <Wrench className="w-3 h-3 shrink-0" />
                      <span>{ev.name}</span>
                      <span className="text-white/35">·</span>
                      <span className="font-sans truncate max-w-[210px]">{ev.summary}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Standalone Review Intelligence Warning */}
              {standaloneWarning && (
                <div className="mt-3 w-full max-w-xl">
                  <ReviewWarningCard
                    warning={standaloneWarning}
                    onSelectAlternative={handleSwitchAlternative}
                  />
                </div>
              )}

              {/* Inline Order Preview Card with Review Warning + Explicit YES */}
              {preview && (
                <div className="mt-3 w-full max-w-xl space-y-3">
                  {previewWarning && previewWarning.severity !== 'none' && (
                    <ReviewWarningCard
                      warning={previewWarning}
                      onSelectAlternative={handleSwitchAlternative}
                    />
                  )}

                  <div className="rounded-2xl bg-[#0f1117] border border-[#f96c06]/45 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#ff9b42]">Order Preview Ready</span>
                      <span className="font-mono text-xs text-white/70">{preview.previewId}</span>
                    </div>
                    <div className="space-y-1.5 text-xs text-white/80">
                      {preview.items.map((item) => (
                        <div key={item.menuItemId} className="flex items-center justify-between gap-2 tabular-nums">
                          <span>{item.quantity}x {item.name}</span>
                          <span>₹{item.priceInr * item.quantity}</span>
                        </div>
                      ))}
                      <div className="pt-2 border-t border-white/10 flex items-center justify-between font-bold text-white text-sm tabular-nums">
                        <span>Total (incl. delivery &amp; GST)</span>
                        <span className="text-[#ff9b42]">₹{preview.totalInr}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Verified {preview.dietaryChecked}
                        {preview.allergensChecked.length > 0 ? ` · Free of ${preview.allergensChecked.join(', ')}` : ''}
                        {` · ETA ~${preview.estimatedMins} min`}
                      </span>
                    </div>
                    <p className="text-[11px] text-white/55">
                      Delivering to: {preview.deliveryAddress}
                    </p>

                    <PaymentMethodSelector
                      savedMethods={savedPaymentMethods}
                      value={
                        paymentByPreview[preview.previewId] ??
                        (() => {
                          const def = savedPaymentMethods.find((p) => p.isDefault) ?? savedPaymentMethods[0];
                          return def ? { methodId: def.id, type: def.type } : { type: 'upi' };
                        })()
                      }
                      onChange={(next) =>
                        setPaymentByPreview((prev) => ({
                          ...prev,
                          [preview.previewId]: next,
                        }))
                      }
                      compact
                    />

                    {requiresHighRiskAck && (
                      <label className="flex items-start gap-2 rounded-lg bg-rose-500/10 border border-rose-500/35 p-2.5 text-[11px] text-rose-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(riskAcks[preview.previewId])}
                          onChange={(e) =>
                            setRiskAcks((prev) => ({
                              ...prev,
                              [preview.previewId]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 accent-[#f96c06]"
                        />
                        <span>
                          I reviewed the quality/trust warning for {previewWarning?.restaurantName} and still want to proceed.
                        </span>
                      </label>
                    )}

                    {preview.requiresHighValueConfirm && (
                      <label className="flex items-start gap-2 rounded-lg bg-amber-500/10 border border-amber-400/35 p-2.5 text-[11px] text-amber-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(highValueAcks[preview.previewId])}
                          onChange={(e) =>
                            setHighValueAcks((prev) => ({
                              ...prev,
                              [preview.previewId]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 accent-[#f96c06]"
                        />
                        <span>
                          High-value order above ₹2,000. Check to confirm ₹{preview.totalInr} a second time.
                        </span>
                      </label>
                    )}

                    <button
                      type="button"
                      disabled={
                        confirmingId === preview.previewId ||
                        highValueBlocked ||
                        riskBlocked
                      }
                      onClick={async () => {
                        setConfirmingId(preview.previewId);
                        try {
                          const def = savedPaymentMethods.find((p) => p.isDefault) ?? savedPaymentMethods[0];
                          const chosenPayment =
                            paymentByPreview[preview.previewId] ??
                            (def ? { methodId: def.id, type: def.type } : { type: 'upi' });
                          await onConfirmPreviewYes(
                            preview,
                            Boolean(highValueAcks[preview.previewId]),
                            chosenPayment
                          );
                        } finally {
                          setConfirmingId(null);
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] py-2.5 px-4 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-45"
                    >
                      {confirmingId === preview.previewId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {preview.requiresHighValueConfirm
                          ? `Confirm YES (2nd) & Place ₹${preview.totalInr}`
                          : 'Confirm YES & Place Order'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Live Real-Time Order Tracker embedded DIRECTLY inside chat */}
              {liveOrder && (
                <div className="mt-3 w-full max-w-xl">
                  <LiveOrderTrackerCard
                    order={liveOrder}
                    compact
                    sseConnected={sseConnected}
                    onAdvanceOrder={onAdvanceOrder}
                    onConfirmDelivery={onConfirmDelivery}
                    onCancelOrder={onCancelOrder}
                  />
                </div>
              )}
            </div>
          );
        })}

        {sending && (
          <div className="flex items-center gap-2.5 text-sm text-white/60">
            <Loader2 className="w-4 h-4 animate-spin text-[#f96c06]" />
            <span>Searching kitchens, checking safety guardrails and ratings...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Single Common Dynamic Input Box */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-white/[0.08] bg-[#1a1e29] flex items-center gap-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending}
          placeholder="Type what you want to eat in any language..."
          className="flex-1 rounded-xl bg-[#0f1117] border border-white/10 py-3 px-4 text-sm text-white placeholder:text-white/40 outline-none focus-visible:border-[#f96c06] focus-visible:ring-2 focus-visible:ring-[#f96c06]/30"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message to Genie"
          className="inline-flex items-center justify-center rounded-xl bg-[#f96c06] hover:bg-[#e25d00] px-4 py-3 text-white font-bold transition-colors disabled:opacity-45 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Safety reminder */}
      <div className="px-5 py-2 bg-[#0f1117] border-t border-white/[0.05] flex items-center gap-1.5 text-[11px] text-white/45">
        <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#f96c06]" />
        <span>All orders require a verified preview ID, review warning check, and explicit YES before placement.</span>
      </div>
    </div>
  );
}
