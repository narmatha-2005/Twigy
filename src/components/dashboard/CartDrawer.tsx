import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  CartState,
  OrderPreview,
  PaymentSelectionInput,
  SavedPaymentMethod,
} from '../../types';
import { PaymentMethodSelector } from './PaymentMethodSelector';
import { ReviewWarningCard } from './ReviewWarningCard';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartState;
  preview: OrderPreview | null;
  savedPaymentMethods: SavedPaymentMethod[];
  onUpdateQty: (menuItemId: string, quantity: number) => Promise<void>;
  onGeneratePreview: () => Promise<void>;
  onPlaceOrder: (
    previewId: string,
    confirmation: string,
    confirmHighValue?: boolean,
    payment?: PaymentSelectionInput
  ) => Promise<void>;
}

export function CartDrawer({
  open,
  onClose,
  cart,
  preview,
  savedPaymentMethods,
  onUpdateQty,
  onGeneratePreview,
  onPlaceOrder,
}: CartDrawerProps) {
  const [confirmText, setConfirmText] = useState('');
  const [highValueAck, setHighValueAck] = useState(false);
  const [riskAck, setRiskAck] = useState(false);
  const [paymentSelection, setPaymentSelection] = useState<PaymentSelectionInput>(() => {
    const def = savedPaymentMethods.find((p) => p.isDefault) ?? savedPaymentMethods[0];
    return def ? { methodId: def.id, type: def.type } : { type: 'upi' };
  });
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!open) return null;

  const handlePreview = async () => {
    setLocalError(null);
    setHighValueAck(false);
    setRiskAck(false);
    setBusy(true);
    try {
      await onGeneratePreview();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to generate order preview.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!preview) return;
    setLocalError(null);
    if (confirmText.trim() !== 'YES') {
      setLocalError('Please type YES in capitals to explicitly confirm placing this order.');
      return;
    }
    if (preview.reviewWarning?.severity === 'high' && !riskAck) {
      setLocalError('Please acknowledge the restaurant rating/trust warning before placing this order.');
      return;
    }
    if (preview.requiresHighValueConfirm && !highValueAck) {
      setLocalError('Orders above ₹2,000 require your second explicit confirmation checkbox.');
      return;
    }
    setBusy(true);
    try {
      await onPlaceOrder(preview.previewId, confirmText.trim(), highValueAck, paymentSelection);
      setConfirmText('');
      setHighValueAck(false);
      setRiskAck(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Order placement failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div
        role="dialog"
        aria-label="Your cart and order preview"
        className="w-full max-w-md h-full bg-[#161922] border-l border-white/10 flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#f96c06]" />
            <h2 className="font-display text-lg font-bold text-white">Your Cart</h2>
            <span className="text-xs text-white/50 tabular-nums">({cart.item_count} items)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto nocturne-scroll px-5 py-4 space-y-4">
          {localError && (
            <div className="flex items-start gap-2 rounded-xl bg-red-500/15 border border-red-500/35 px-3.5 py-2.5 text-xs text-red-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{localError}</span>
            </div>
          )}

          {cart.items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <ShoppingBag className="w-10 h-10 text-white/20 mx-auto" />
              <p className="text-sm font-semibold text-white">Your cart is empty</p>
              <p className="text-xs text-white/50">Add dishes from restaurants or ask Genie to pick a safe meal for you.</p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {cart.items.map((item) => (
                  <div
                    key={item.menuItemId}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#0f1117] border border-white/[0.06] p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                      <p className="text-xs text-white/50 mt-0.5">
                        {item.restaurantName} · ₹{item.priceInr} each
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#161922] px-1 py-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.menuItemId, item.quantity - 1)}
                        aria-label={`Remove one ${item.name}`}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
                      >
                        {item.quantity === 1 ? <Trash2 className="w-3 h-3 text-rose-400" /> : <Minus className="w-3 h-3" />}
                      </button>
                      <span className="font-mono text-xs font-semibold text-white w-4 text-center tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.menuItemId, item.quantity + 1)}
                        aria-label={`Add one more ${item.name}`}
                        className="w-6 h-6 rounded-full flex items-center justify-center bg-[#f96c06] text-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Totals */}
              <div className="rounded-xl bg-[#0f1117] border border-white/[0.06] p-4 space-y-2 text-sm tabular-nums">
                <div className="flex justify-between text-white/70">
                  <span>Subtotal</span>
                  <span>₹{cart.subtotalInr}</span>
                </div>
                <div className="flex justify-between text-white/70">
                  <span>Delivery {cart.subtotalInr >= 499 ? '(Free above ₹499)' : ''}</span>
                  <span>₹{cart.deliveryFeeInr}</span>
                </div>
                <div className="flex justify-between text-white/70">
                  <span>GST (5%)</span>
                  <span>₹{cart.taxInr}</span>
                </div>
                <div className="pt-2 border-t border-white/10 flex justify-between font-bold text-white text-base">
                  <span>Total</span>
                  <span className="text-[#ff9b42]">₹{cart.totalInr}</span>
                </div>
                {!cart.within_budget && (
                  <p className="text-xs text-amber-300 pt-1">
                    Exceeds your default food budget of ₹{cart.budget_limit_inr}.
                  </p>
                )}
              </div>

              {/* Preview & Explicit YES Confirmation Box */}
              {preview && (
                <div className="space-y-3">
                  {preview.reviewWarning && preview.reviewWarning.severity !== 'none' && (
                    <ReviewWarningCard warning={preview.reviewWarning} compact />
                  )}

                  <div className="rounded-xl bg-[#1a1e29] border border-[#f96c06]/50 p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#ff9b42]">Verified Preview</span>
                      <span className="font-mono text-white/80">{preview.previewId}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-emerald-300">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>
                        Checked {preview.dietaryChecked}
                        {preview.allergensChecked.length > 0 ? ` · Free of ${preview.allergensChecked.join(', ')}` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-white/60">
                      Delivering to: <span className="text-white/85">{preview.deliveryAddress}</span>
                    </p>
                    <PaymentMethodSelector
                      savedMethods={savedPaymentMethods}
                      value={paymentSelection}
                      onChange={setPaymentSelection}
                      compact
                    />
                    <div className="space-y-2.5 pt-1">
                      <label htmlFor="confirm-yes-input" className="block text-xs font-semibold text-white">
                        Type <span className="font-mono text-[#ff9b42]">YES</span> to place this order
                      </label>
                      <input
                        id="confirm-yes-input"
                        type="text"
                        value={confirmText}
                        onChange={(e) => setConfirmText(e.target.value)}
                        placeholder="Type YES"
                        className="w-full rounded-lg bg-[#0f1117] border border-white/15 py-2 px-3 font-mono text-sm text-white outline-none focus-visible:border-[#f96c06]"
                      />
                      {preview.reviewWarning?.severity === 'high' && (
                        <label className="flex items-start gap-2 rounded-lg bg-rose-500/10 border border-rose-500/35 p-2.5 text-xs text-rose-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={riskAck}
                            onChange={(e) => setRiskAck(e.target.checked)}
                            className="mt-0.5 accent-[#f96c06]"
                          />
                          <span>
                            I reviewed the quality warning and still wish to order from {preview.reviewWarning.restaurantName}.
                          </span>
                        </label>
                      )}
                      {preview.requiresHighValueConfirm && (
                        <label className="flex items-start gap-2 rounded-lg bg-amber-500/10 border border-amber-400/35 p-2.5 text-xs text-amber-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={highValueAck}
                            onChange={(e) => setHighValueAck(e.target.checked)}
                            className="mt-0.5 accent-[#f96c06]"
                          />
                          <span>
                            High-value order above ₹2,000 (₹{preview.totalInr}). Check to give your second explicit confirmation.
                          </span>
                        </label>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConfirm}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      <span>Place Order (₹{preview.totalInr})</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer CTA */}
        {cart.items.length > 0 && !preview && (
          <div className="p-5 border-t border-white/[0.08]">
            <button
              type="button"
              disabled={busy}
              onClick={handlePreview}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] py-3.5 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>Generate Order Preview</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
