import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bike,
  Check,
  ChefHat,
  Clock,
  CreditCard,
  FastForward,
  Home,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  PhoneCall,
  Plus,
  Receipt,
  RotateCcw,
  Send,
  ShoppingBag,
  Star,
  Wallet,
  Banknote,
  Building2,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import { Order, OrderStatus } from '../../types';

const STAGES: Array<{
  key: Exclude<OrderStatus, 'cancelled'>;
  label: string;
  desc: string;
  icon: typeof Check;
}> = [
  { key: 'placed', label: 'Order received', desc: 'Waiting for restaurant acceptance', icon: Check },
  { key: 'accepted', label: 'Accepted', desc: 'Kitchen confirmed your order', icon: Check },
  { key: 'preparing', label: 'Preparing', desc: 'Chef is freshly preparing your meal', icon: ChefHat },
  { key: 'out_for_delivery', label: 'On the way', desc: 'Courier heading to your pin', icon: Bike },
  { key: 'delivered', label: 'Delivered', desc: 'Order handed over safely', icon: Home },
];

interface LiveOrderTrackerCardProps {
  order: Order;
  compact?: boolean;
  sseConnected?: boolean;
  onAdvanceOrder?: (orderId: string) => Promise<void>;
  onConfirmDelivery?: (orderId: string) => Promise<void>;
  onCancelOrder?: (orderId: string) => Promise<void>;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function formatClock(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDateShort(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function PaymentIcon({ type }: { type?: string }) {
  if (type === 'upi') return <Smartphone className="w-3.5 h-3.5 text-emerald-400" />;
  if (type === 'card') return <CreditCard className="w-3.5 h-3.5 text-sky-400" />;
  if (type === 'netbanking') return <Building2 className="w-3.5 h-3.5 text-indigo-400" />;
  if (type === 'wallet') return <Wallet className="w-3.5 h-3.5 text-amber-400" />;
  return <Banknote className="w-3.5 h-3.5 text-emerald-300" />;
}

export function LiveOrderTrackerCard({
  order,
  compact = false,
  sseConnected = false,
  onAdvanceOrder,
  onConfirmDelivery,
  onCancelOrder,
}: LiveOrderTrackerCardProps) {
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [selectedPin, setSelectedPin] = useState<'kitchen' | 'courier' | 'home' | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showCall, setShowCall] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [chatInput, setChatInput] = useState('');
  const [courierMessages, setCourierMessages] = useState<Array<{ id: string; from: 'user' | 'courier'; text: string; time: string }>>([
    {
      id: 'init-1',
      from: 'courier',
      text: `Hi! I'm ${order.courier.name}, handling your Twiggy Genie order ${order.orderId}. (Simulated courier chat)`,
      time: formatClock(order.createdAt),
    },
  ]);

  const stageStep = Math.min(4, Math.max(0, order.stageStep));
  const targetRemainingSecs = useMemo(() => {
    if (order.status === 'delivered' || order.status === 'cancelled') return 0;
    const estMins = Math.max(4, Math.round(order.estimatedMins * (1 - stageStep * 0.22)));
    return estMins * 60;
  }, [order.status, order.estimatedMins, stageStep]);

  const [countdownSecs, setCountdownSecs] = useState(targetRemainingSecs);

  useEffect(() => {
    setCountdownSecs(targetRemainingSecs);
  }, [targetRemainingSecs, order.orderId]);

  useEffect(() => {
    if (order.status === 'delivered' || order.status === 'cancelled') return;
    const timer = setInterval(() => {
      setCountdownSecs((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [order.status]);

  useEffect(() => {
    if (!showCall) {
      setCallSeconds(0);
      return;
    }
    const timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [showCall]);

  const mm = String(Math.floor(countdownSecs / 60)).padStart(2, '0');
  const ss = String(countdownSecs % 60).padStart(2, '0');

  const canCancel =
    order.status === 'placed' || order.status === 'accepted' || order.status === 'preparing';
  const canAdvance = order.status !== 'delivered' && order.status !== 'cancelled';

  const restLat = order.restaurantLat ?? 12.961;
  const restLng = order.restaurantLng ?? 77.575;
  const destLat = order.deliveryLat ?? 12.9716;
  const destLng = order.deliveryLng ?? 77.5946;

  const distanceKm = useMemo(
    () => haversineKm(restLat, restLng, destLat, destLng),
    [restLat, restLng, destLat, destLng]
  );

  // Project real dataset coordinates smoothly onto interactive SVG route map
  const mapCoords = useMemo(() => {
    const start = { x: 96, y: 112 };
    const mid1 = { x: 186, y: 128 };
    const mid2 = { x: 256, y: 170 };
    const mid3 = { x: 342, y: 188 };
    const end = { x: 422, y: 204 };
    const courierPts = [start, start, mid1, mid2, end];
    const ratio = [0, 0.08, 0.36, 0.7, 1][stageStep] ?? 0;
    const courierLat = Math.round((restLat + (destLat - restLat) * ratio) * 10000) / 10000;
    const courierLng = Math.round((restLng + (destLng - restLng) * ratio) * 10000) / 10000;
    const remKm = Math.max(0, Math.round(distanceKm * (1 - ratio) * 10) / 10);
    return { start, mid1, mid2, mid3, end, courier: courierPts[stageStep], courierLat, courierLng, remKm };
  }, [stageStep, restLat, restLng, destLat, destLng, distanceKm]);

  const completedPathD = useMemo(() => {
    if (stageStep <= 1) return `M${mapCoords.start.x} ${mapCoords.start.y}`;
    if (stageStep === 2) return `M${mapCoords.start.x} ${mapCoords.start.y} L${mapCoords.mid1.x} ${mapCoords.mid1.y}`;
    if (stageStep === 3) return `M${mapCoords.start.x} ${mapCoords.start.y} L${mapCoords.mid1.x} ${mapCoords.mid1.y} L${mapCoords.mid2.x} ${mapCoords.mid2.y}`;
    return `M${mapCoords.start.x} ${mapCoords.start.y} L${mapCoords.mid1.x} ${mapCoords.mid1.y} L${mapCoords.mid2.x} ${mapCoords.mid2.y} L${mapCoords.mid3.x} ${mapCoords.mid3.y} L${mapCoords.end.x} ${mapCoords.end.y}`;
  }, [stageStep, mapCoords]);

  const fullPathD = `M${mapCoords.start.x} ${mapCoords.start.y} L${mapCoords.mid1.x} ${mapCoords.mid1.y} L${mapCoords.mid2.x} ${mapCoords.mid2.y} L${mapCoords.mid3.x} ${mapCoords.mid3.y} L${mapCoords.end.x} ${mapCoords.end.y}`;

  const historyMap = useMemo(() => {
    const map: Partial<Record<OrderStatus, string>> = {};
    for (const h of order.statusHistory ?? []) {
      map[h.status] = h.timestamp;
    }
    return map;
  }, [order.statusHistory]);

  const sendCourierChat = (e: FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    setCourierMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, from: 'user', text, time: nowTime },
      {
        id: `c-${Date.now() + 1}`,
        from: 'courier',
        text: `Got it! Thanks for the note — ${order.status === 'delivered' ? 'hope you enjoy your meal!' : "I'll follow that on arrival."}`,
        time: nowTime,
      },
    ]);
    setChatInput('');
  };

  const handleConfirmDeliveryClick = async () => {
    if (!onConfirmDelivery && !onAdvanceOrder) return;
    setBusy(true);
    try {
      if (onConfirmDelivery) {
        await onConfirmDelivery(order.orderId);
      } else if (onAdvanceOrder) {
        await onAdvanceOrder(order.orderId);
      }
    } finally {
      setBusy(false);
    }
  };

  const statusPanel = (
    <div className="rounded-2xl bg-[#161922] border border-white/[0.08] p-5 sm:p-6 flex flex-col justify-between gap-5">
      <div className="space-y-4">
        <div className="text-center space-y-1">
          <h3 className="font-display text-lg font-bold text-white">Order Status</h3>
          <p className="font-mono text-[11px] font-semibold tracking-wider text-[#7c94ff]">
            INVOICE : {order.orderId}
          </p>
        </div>

        {/* Crisp minimal meal illustration matching reference proportions */}
        <div className="flex justify-center py-1" aria-hidden="true">
          <div className="w-20 h-20 rounded-2xl bg-[#5271ff]/10 border border-[#5271ff]/25 flex items-center justify-center relative">
            <ShoppingBag className="w-9 h-9 text-[#ff9b42]" />
            <span className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#5271ff] border-2 border-[#161922] flex items-center justify-center text-white">
              {order.status === 'delivered' ? (
                <Check className="w-3.5 h-3.5" />
              ) : order.status === 'cancelled' ? (
                <X className="w-3.5 h-3.5" />
              ) : (
                <Bike className="w-3.5 h-3.5" />
              )}
            </span>
          </div>
        </div>

        {/* Vertical Dashed Timeline */}
        {order.status === 'cancelled' ? (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 text-xs text-rose-200 text-center">
            Order cancelled: {order.cancelledReason || 'Cancelled by user'}.
          </div>
        ) : (
          <div className="relative pl-8 space-y-5">
            <div
              className="absolute left-[11px] top-3 bottom-3 border-l-2 border-dashed border-[#5271ff]/45"
              aria-hidden="true"
            />
            {STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              const reached = idx <= stageStep;
              const isCurrent = idx === stageStep;
              const ts = historyMap[stage.key];
              return (
                <div key={stage.key} className="relative flex flex-col gap-1">
                  <span
                    className={`absolute -left-8 top-0.5 w-6 h-6 rounded-full flex items-center justify-center border-2 transition-all ${
                      isCurrent
                        ? 'bg-[#5271ff] border-[#5271ff] text-white shadow-[0_0_16px_rgba(82,113,255,0.6)]'
                        : reached
                        ? 'bg-[#1a223d] border-[#5271ff] text-[#9cb0ff]'
                        : 'bg-[#161922] border-white/15 text-white/30'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                  </span>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`text-sm font-semibold ${reached ? 'text-white' : 'text-white/45'}`}>
                      {stage.label}
                    </span>
                    {isCurrent && order.status !== 'delivered' && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5271ff] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white shadow-[0_4px_14px_rgba(82,113,255,0.45)]">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        TRACKING
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-white/50 flex items-center gap-1.5">
                    <Clock className="w-3 h-3 shrink-0" />
                    {ts
                      ? `${formatClock(ts)}, ${formatDateShort(ts)}`
                      : idx === 4 && order.status !== 'delivered'
                      ? `Finish time in ~${Math.max(1, Math.ceil(countdownSecs / 60))} min`
                      : stage.desc}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Action Buttons */}
      <div className="space-y-2 pt-2">
        {canAdvance && (
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirmDeliveryClick}
            className="w-full rounded-full bg-[#5271ff] hover:bg-[#4160eb] py-3 px-5 text-sm font-bold text-white shadow-[0_8px_22px_rgba(82,113,255,0.35)] transition-colors cursor-pointer disabled:opacity-50"
          >
            {order.status === 'out_for_delivery' ? 'Confirm Delivery' : 'Confirm Delivery Now'}
          </button>
        )}
        <div className="flex items-center justify-center gap-2">
          {canAdvance && onAdvanceOrder && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onAdvanceOrder(order.orderId);
                } finally {
                  setBusy(false);
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 py-2 px-3 text-[11px] font-semibold text-white/80 cursor-pointer"
            >
              <FastForward className="w-3 h-3 text-[#7c94ff]" />
              <span>Next Stage</span>
            </button>
          )}
          {canCancel && onCancelOrder && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onCancelOrder(order.orderId);
                } finally {
                  setBusy(false);
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 py-2 px-3 text-[11px] font-semibold text-rose-300 cursor-pointer"
            >
              <XCircle className="w-3 h-3" />
              <span>Cancel Order</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const mapTrackingPanel = (
    <div className="rounded-2xl bg-[#161922] border border-white/[0.08] overflow-hidden flex flex-col">
      {/* Interactive Route Map */}
      <div className={`relative ${compact ? 'h-56' : 'h-72 sm:h-80'} bg-[#0f131f] overflow-hidden select-none`}>
        <svg
          viewBox="0 0 520 260"
          className="w-full h-full transition-transform duration-300"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
          role="img"
          aria-label="Interactive delivery tracking map showing simulated courier movement"
        >
          {/* City street network pattern */}
          <g stroke="rgba(148,163,184,0.12)" strokeWidth="1.5">
            <path d="M0 32 H520 M0 78 H520 M0 124 H520 M0 172 H520 M0 218 H520" />
            <path d="M48 0 V260 M122 0 V260 M204 0 V260 M292 0 V260 M382 0 V260 M468 0 V260" />
            <path d="M0 245 L210 0 M140 260 L355 0 M300 260 L520 12" strokeOpacity="0.65" />
          </g>

          {/* Remaining route (muted gray-blue line) */}
          <path
            d={fullPathD}
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="6 6"
          />

          {/* Traveled route (cobalt blue matching reference) */}
          <path
            d={completedPathD}
            fill="none"
            stroke="#5271ff"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Kitchen pickup pin */}
          <g
            className="cursor-pointer"
            onClick={() => setSelectedPin(selectedPin === 'kitchen' ? null : 'kitchen')}
          >
            <circle cx={mapCoords.start.x} cy={mapCoords.start.y} r="18" fill="rgba(82,113,255,0.22)" />
            <circle cx={mapCoords.start.x} cy={mapCoords.start.y} r="12" fill="#5271ff" stroke="#fff" strokeWidth="2.5" />
            <text x={mapCoords.start.x} y={mapCoords.start.y + 4} textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">
              R
            </text>
          </g>

          {/* Destination pin with concentric rings */}
          <g
            className="cursor-pointer"
            onClick={() => setSelectedPin(selectedPin === 'home' ? null : 'home')}
          >
            <circle cx={mapCoords.end.x} cy={mapCoords.end.y} r="30" fill="rgba(82,113,255,0.12)" />
            <circle cx={mapCoords.end.x} cy={mapCoords.end.y} r="19" fill="rgba(82,113,255,0.22)" />
            <circle cx={mapCoords.end.x} cy={mapCoords.end.y} r="11" fill="#fff" stroke="#5271ff" strokeWidth="3" />
            <circle cx={mapCoords.end.x} cy={mapCoords.end.y} r="4" fill="#5271ff" />
          </g>

          {/* Animated courier pin + distance chip */}
          {order.status !== 'cancelled' && (
            <g
              transform={`translate(${mapCoords.courier.x}, ${mapCoords.courier.y})`}
              className="cursor-pointer transition-transform duration-700"
              onClick={() => setSelectedPin(selectedPin === 'courier' ? null : 'courier')}
            >
              <circle r="22" fill="rgba(82,113,255,0.28)" />
              <circle r="13" fill="#5271ff" stroke="#fff" strokeWidth="2.5" />
              <circle r="3.5" fill="#fff" />
              <g transform="translate(18, -26)">
                <rect x="0" y="0" width="54" height="20" rx="10" fill="#161922" stroke="rgba(82,113,255,0.65)" strokeWidth="1" />
                <text x="27" y="13.5" textAnchor="middle" fill="#b7c6ff" fontSize="9.5" fontWeight="700">
                  {mapCoords.remKm} KM
                </text>
              </g>
            </g>
          )}
        </svg>

        {/* Top badges */}
        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
          <div className="rounded-lg bg-[#0f1117]/90 backdrop-blur border border-white/10 px-2.5 py-1 text-[11px] text-white inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${sseConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`} />
            <span className="font-semibold">{sseConnected ? 'SSE Live' : 'Syncing'}</span>
          </div>
          <div className="rounded-lg bg-[#0f1117]/85 backdrop-blur border border-amber-400/35 px-2.5 py-1 text-[10px] font-medium text-amber-200">
            Simulated delivery movement
          </div>
        </div>

        {/* Zoom controls */}
        <div className="absolute top-3 right-3 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.25) * 100) / 100))}
            aria-label="Zoom in map"
            className="w-7 h-7 rounded-lg bg-[#0f1117]/90 border border-white/15 flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.25) * 100) / 100))}
            aria-label="Zoom out map"
            className="w-7 h-7 rounded-lg bg-[#0f1117]/90 border border-white/15 flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setSelectedPin(null);
            }}
            aria-label="Reset map view"
            className="w-7 h-7 rounded-lg bg-[#0f1117]/90 border border-white/15 flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>

        {selectedPin && (
          <div className="absolute bottom-3 left-3 rounded-xl bg-[#0f1117]/95 backdrop-blur border border-white/15 px-3 py-2 text-[11px] text-white/85 max-w-[75%]">
            {selectedPin === 'kitchen' && (
              <>
                <p className="font-semibold text-[#9cb0ff]">{order.restaurantNames[0]}</p>
                <p className="font-mono text-white/55">Kitchen: {restLat.toFixed(4)}, {restLng.toFixed(4)}</p>
              </>
            )}
            {selectedPin === 'courier' && (
              <>
                <p className="font-semibold text-white">{order.courier.name} (Simulated)</p>
                <p className="font-mono text-white/55">{mapCoords.courierLat.toFixed(4)}, {mapCoords.courierLng.toFixed(4)}</p>
              </>
            )}
            {selectedPin === 'home' && (
              <>
                <p className="font-semibold text-white flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#7c94ff]" />
                  {order.city || 'Bengaluru'} Delivery Pin
                </p>
                <p className="font-mono text-white/55">{destLat.toFixed(4)}, {destLng.toFixed(4)}</p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Elevated Tracking Card matching reference right screen */}
      <div className="p-5 sm:p-6 space-y-5 flex-1 flex flex-col justify-between bg-[#1a1e29]">
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-xl bg-[#5271ff] mx-auto flex items-center justify-center shadow-[0_6px_18px_rgba(82,113,255,0.4)]">
            <ShoppingBag className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-display text-xl font-bold text-white">Tracking Order</h3>
            <p className="font-mono text-[11px] font-semibold tracking-wider text-[#7c94ff]">
              INVOICE : {order.orderId}
            </p>
          </div>
          <p className="text-sm text-white/65 tabular-nums pt-1">
            {order.status === 'delivered' ? (
              <span className="font-semibold text-emerald-400">Delivered safely!</span>
            ) : order.status === 'cancelled' ? (
              <span className="font-semibold text-rose-400">Order cancelled</span>
            ) : (
              <>
                Arrived in{' '}
                <span className="font-display text-2xl font-bold text-white mx-1">
                  {mm} : {ss}
                </span>{' '}
                min
              </>
            )}
          </p>
          <p className="text-[11px] text-white/50 inline-flex items-center gap-1.5">
            <span>{order.courier.name}</span>
            <span>·</span>
            <Star className="w-3 h-3 text-[#ff9b42] fill-[#ff9b42]" />
            <span>{order.courier.rating}</span>
            <span>·</span>
            <span>{distanceKm} km total</span>
          </p>
        </div>

        {/* Circular Message & Call Driver Buttons */}
        <div className="flex items-center justify-center gap-10">
          <button
            type="button"
            onClick={() => {
              setShowChat(true);
              setShowCall(false);
            }}
            className="flex flex-col items-center gap-1.5 group cursor-pointer"
          >
            <span className="w-12 h-12 rounded-full bg-[#5271ff] group-hover:bg-[#4160eb] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(82,113,255,0.35)] transition-colors">
              <MessageCircle className="w-5 h-5" />
            </span>
            <span className="text-xs font-medium text-white/75 group-hover:text-white">Message</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowCall(true);
              setShowChat(false);
            }}
            className="flex flex-col items-center gap-1.5 group cursor-pointer"
          >
            <span className="w-12 h-12 rounded-full bg-[#5271ff] group-hover:bg-[#4160eb] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(82,113,255,0.35)] transition-colors">
              <Phone className="w-5 h-5" />
            </span>
            <span className="text-xs font-medium text-white/75 group-hover:text-white">Call Driver</span>
          </button>
        </div>

        {/* Payment Summary Pill */}
        {order.payment && (
          <div className="rounded-xl bg-[#0f1117] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <PaymentIcon type={order.payment.type} />
              <div className="min-w-0">
                <p className="font-semibold text-white truncate">{order.payment.label}</p>
                <p className="text-[11px] text-white/50 truncate">{order.payment.maskedDetail}</p>
              </div>
            </div>
            <span
              className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${
                order.payment.status === 'paid'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
              }`}
            >
              {order.payment.status === 'paid' ? 'PAID' : 'PAY ON DELIVERY'}
            </span>
          </div>
        )}

        {/* Full-width ORDER DETAILS button */}
        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#5271ff] hover:bg-[#4160eb] py-3 text-xs font-bold tracking-wider text-white transition-colors cursor-pointer"
        >
          <Receipt className="w-4 h-4" />
          <span>{showDetails ? 'HIDE ORDER DETAILS' : 'ORDER DETAILS'}</span>
        </button>

        {/* Expandable Order Details Receipt */}
        {showDetails && (
          <div className="rounded-xl bg-[#0f1117] border border-white/10 p-4 space-y-2 text-xs tabular-nums">
            <p className="font-semibold text-white">{order.restaurantNames.join(', ')}</p>
            {order.items.map((item) => (
              <div key={item.menuItemId} className="flex items-center justify-between text-white/80">
                <span className="truncate pr-2">{item.quantity}x {item.name}</span>
                <span>₹{item.priceInr * item.quantity}</span>
              </div>
            ))}
            <div className="pt-2 border-t border-white/10 space-y-1 text-white/60">
              <div className="flex justify-between"><span>Subtotal</span><span>₹{order.subtotalInr}</span></div>
              <div className="flex justify-between"><span>Delivery</span><span>₹{order.deliveryFeeInr}</span></div>
              <div className="flex justify-between"><span>GST</span><span>₹{order.taxInr}</span></div>
            </div>
            <div className="pt-2 border-t border-white/10 flex justify-between font-bold text-white text-sm">
              <span>Total</span>
              <span className="text-[#ff9b42]">₹{order.totalInr}</span>
            </div>
            <p className="text-[11px] text-white/50 pt-1">
              Delivering to: {order.deliveryAddress}
            </p>
            {order.payment && (
              <p className="font-mono text-[10px] text-white/40">
                Payment Ref: {order.payment.transactionRef} (Simulated checkout)
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="w-full space-y-3">
      {compact ? (
        <div className="space-y-3">
          {mapTrackingPanel}
          {statusPanel}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-5 items-stretch">
          {statusPanel}
          {mapTrackingPanel}
        </div>
      )}

      {/* In-App Simulated Courier Chat Modal */}
      {showChat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#161922] border border-white/15 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 bg-[#1a1e29] border-b border-white/10">
              <div>
                <p className="text-sm font-bold text-white">{order.courier.name}</p>
                <p className="text-[11px] text-white/55">{order.courier.vehicle} · Simulated chat</p>
              </div>
              <button
                type="button"
                onClick={() => setShowChat(false)}
                aria-label="Close driver chat"
                className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-64 overflow-y-auto nocturne-scroll space-y-2.5">
              {courierMessages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${
                    m.from === 'user'
                      ? 'ml-auto bg-[#5271ff] text-white'
                      : 'bg-[#0f1117] border border-white/10 text-white/85'
                  }`}
                >
                  <p>{m.text}</p>
                  <p className="text-[10px] opacity-60 mt-1">{m.time}</p>
                </div>
              ))}
            </div>
            <form onSubmit={sendCourierChat} className="p-3 border-t border-white/10 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Write a message to your courier..."
                className="flex-1 rounded-xl bg-[#0f1117] border border-white/10 px-3 py-2 text-xs text-white outline-none focus-visible:border-[#5271ff]"
              />
              <button
                type="submit"
                aria-label="Send message to driver"
                className="rounded-xl bg-[#5271ff] hover:bg-[#4160eb] px-3.5 py-2 text-white cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* In-App Simulated Call Driver Modal */}
      {showCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-xs rounded-2xl bg-[#161922] border border-white/15 p-6 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-[#5271ff]/20 border-2 border-[#5271ff] mx-auto flex items-center justify-center">
              <PhoneCall className="w-7 h-7 text-[#7c94ff] animate-pulse" />
            </div>
            <div>
              <h4 className="font-display text-lg font-bold text-white">{order.courier.name}</h4>
              <p className="font-mono text-xs text-white/60 mt-0.5">{order.courier.phoneMasked}</p>
              <p className="text-[11px] text-amber-200 mt-2">
                Simulated call connected · {String(Math.floor(callSeconds / 60)).padStart(2, '0')}:{String(callSeconds % 60).padStart(2, '0')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCall(false)}
              className="w-full rounded-full bg-rose-600 hover:bg-rose-500 py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              End Call
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
