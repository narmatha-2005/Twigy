import { useMemo, useState } from 'react';
import {
  Bike,
  Check,
  ChefHat,
  Clock,
  FastForward,
  Home,
  Minus,
  Navigation,
  Phone,
  Plus,
  RotateCcw,
  Star,
  XCircle,
} from 'lucide-react';
import { Order } from '../../types';

const STAGES = [
  { key: 'placed', label: 'PLACED', short: 'Placed', icon: Check },
  { key: 'accepted', label: 'ACCEPTED', short: 'Accepted', icon: Check },
  { key: 'preparing', label: 'PREPARING', short: 'Preparing', icon: ChefHat },
  { key: 'out_for_delivery', label: 'OUT_FOR_DELIVERY', short: 'Out for delivery', icon: Bike },
  { key: 'delivered', label: 'DELIVERED', short: 'Delivered', icon: Home },
] as const;

interface LiveOrderTrackerCardProps {
  order: Order;
  compact?: boolean;
  sseConnected?: boolean;
  onAdvanceOrder?: (orderId: string) => Promise<void>;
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

export function LiveOrderTrackerCard({
  order,
  compact = false,
  sseConnected = false,
  onAdvanceOrder,
  onCancelOrder,
}: LiveOrderTrackerCardProps) {
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [selectedPin, setSelectedPin] = useState<'kitchen' | 'courier' | 'home' | null>(null);

  const stageStep = Math.min(4, Math.max(0, order.stageStep));
  const remainingEta =
    order.status === 'delivered' || order.status === 'cancelled'
      ? 0
      : Math.max(2, Math.round(order.estimatedMins * (1 - stageStep * 0.24)));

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

  // Project real dataset lat/lng coordinates cleanly onto interactive SVG viewport
  const mapCoords = useMemo(() => {
    const start = { x: 86, y: 196 };
    const end = { x: 434, y: 66 };
    const mid1 = { x: 190, y: 170 };
    const mid2 = { x: 318, y: 108 };
    const pts = [start, start, mid1, mid2, end];
    const progressRatio = [0, 0.08, 0.35, 0.72, 1][stageStep] ?? 0;
    const courierLat = Math.round((restLat + (destLat - restLat) * progressRatio) * 10000) / 10000;
    const courierLng = Math.round((restLng + (destLng - restLng) * progressRatio) * 10000) / 10000;
    return {
      start,
      mid1,
      mid2,
      end,
      courier: pts[stageStep],
      courierLat,
      courierLng,
    };
  }, [stageStep, restLat, restLng, destLat, destLng]);

  const pathD = `M${mapCoords.start.x} ${mapCoords.start.y} L${mapCoords.mid1.x} ${mapCoords.mid1.y} L${mapCoords.mid2.x} ${mapCoords.mid2.y} L${mapCoords.end.x} ${mapCoords.end.y}`;

  return (
    <div className="rounded-2xl bg-[#161922] border border-white/[0.08] overflow-hidden w-full">
      {/* Interactive Route Map */}
      <div className={`relative ${compact ? 'h-48' : 'h-64 sm:h-72'} bg-[#10131b] overflow-hidden select-none`}>
        <svg
          viewBox="0 0 520 260"
          className="w-full h-full transition-transform duration-300"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
          role="img"
          aria-label="Interactive delivery tracking map showing simulated courier movement"
        >
          <defs>
            <filter id={`glow-${order.orderId}`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle street grid */}
          <g stroke="rgba(255,255,255,0.06)" strokeWidth="1.5">
            <path d="M0 38 H520 M0 90 H520 M0 144 H520 M0 198 H520 M0 238 H520" />
            <path d="M62 0 V260 M148 0 V260 M242 0 V260 M338 0 V260 M430 0 V260" />
            <path d="M24 260 L195 0 M165 260 L360 0 M330 260 L510 0" strokeOpacity="0.45" />
          </g>

          {/* Glowing delivery route */}
          <path
            d={pathD}
            fill="none"
            stroke="rgba(249,108,6,0.28)"
            strokeWidth="12"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#glow-${order.orderId})`}
          />
          <path
            d={pathD}
            fill="none"
            stroke="#f96c06"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={order.status === 'delivered' ? undefined : '8 6'}
            className={order.status === 'delivered' || order.status === 'cancelled' ? '' : 'animate-route-dash'}
          />

          {/* Kitchen Pin */}
          <g
            className="cursor-pointer"
            onClick={() => setSelectedPin(selectedPin === 'kitchen' ? null : 'kitchen')}
          >
            <circle cx={mapCoords.start.x} cy={mapCoords.start.y} r="14" fill="rgba(255,155,66,0.16)" />
            <circle cx={mapCoords.start.x} cy={mapCoords.start.y} r="8" fill="#161922" stroke="#ff9b42" strokeWidth="3" />
          </g>

          {/* Home Pin */}
          <g
            className="cursor-pointer"
            onClick={() => setSelectedPin(selectedPin === 'home' ? null : 'home')}
          >
            <circle cx={mapCoords.end.x} cy={mapCoords.end.y} r="18" fill="rgba(249,108,6,0.22)" />
            <circle cx={mapCoords.end.x} cy={mapCoords.end.y} r="11" fill="#f96c06" />
            <text x={mapCoords.end.x} y={mapCoords.end.y + 4} textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">
              H
            </text>
          </g>

          {/* Live Simulated Courier Marker */}
          {order.status !== 'cancelled' && (
            <g
              transform={`translate(${mapCoords.courier.x}, ${mapCoords.courier.y})`}
              className="cursor-pointer transition-transform duration-700"
              onClick={() => setSelectedPin(selectedPin === 'courier' ? null : 'courier')}
            >
              <circle r="19" fill="rgba(249,108,6,0.24)" />
              <circle r="12" fill="#f96c06" stroke="#161922" strokeWidth="2.5" />
              <circle r="3.5" fill="#fff" />
            </g>
          )}
        </svg>

        {/* Top-left order & simulation badge */}
        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
          <div className="rounded-lg bg-[#0f1117]/90 backdrop-blur border border-white/10 px-2.5 py-1.5 text-[11px] font-mono text-white">
            {order.orderId}
            <span className="text-white/40 mx-1.5">·</span>
            <span className={sseConnected ? 'text-emerald-400 font-sans font-semibold' : 'text-amber-300 font-sans font-semibold'}>
              {sseConnected ? 'SSE Live' : 'Syncing'}
            </span>
          </div>
          <div className="rounded-lg bg-[#0f1117]/85 backdrop-blur border border-amber-400/30 px-2.5 py-1 text-[10px] font-medium text-amber-200">
            Simulated delivery movement
          </div>
        </div>

        {/* Interactive Zoom Controls */}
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

        {/* Selected Pin Details */}
        {selectedPin && (
          <div className="absolute bottom-3 left-3 rounded-lg bg-[#0f1117]/95 backdrop-blur border border-white/15 px-3 py-2 text-[11px] text-white/85 max-w-[65%]">
            {selectedPin === 'kitchen' && (
              <>
                <p className="font-semibold text-[#ff9b42]">{order.restaurantNames[0]}</p>
                <p className="font-mono text-white/55">Kitchen: {restLat.toFixed(4)}, {restLng.toFixed(4)}</p>
              </>
            )}
            {selectedPin === 'courier' && (
              <>
                <p className="font-semibold text-white">{order.courier.name} (Simulated position)</p>
                <p className="font-mono text-white/55">{mapCoords.courierLat.toFixed(4)}, {mapCoords.courierLng.toFixed(4)}</p>
              </>
            )}
            {selectedPin === 'home' && (
              <>
                <p className="font-semibold text-white">Delivery Pin ({order.city || 'Bengaluru'})</p>
                <p className="font-mono text-white/55">{destLat.toFixed(4)}, {destLng.toFixed(4)}</p>
              </>
            )}
          </div>
        )}

        {/* Bottom-right ETA & distance readout */}
        <div className="absolute bottom-3 right-3 rounded-xl bg-[#0f1117]/92 backdrop-blur border border-white/10 px-3 py-2 text-right tabular-nums">
          <p className="text-[10px] text-white/50 flex items-center justify-end gap-1">
            <Navigation className="w-3 h-3 text-[#f96c06]" />
            {distanceKm} km
          </p>
          <p className="font-display text-lg font-bold text-white leading-tight mt-0.5 flex items-center justify-end gap-1">
            <Clock className="w-3.5 h-3.5 text-[#ff9b42]" />
            {order.status === 'delivered'
              ? 'Delivered'
              : order.status === 'cancelled'
              ? 'Cancelled'
              : `${remainingEta} min`}
          </p>
        </div>
      </div>

      {/* Body: Lifecycle Stepper + Courier + Controls */}
      <div className={`${compact ? 'p-4 space-y-4' : 'p-5 sm:p-6 space-y-5'}`}>
        {/* Exact 5-Stage Lifecycle Stepper */}
        {order.status === 'cancelled' ? (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
            Order cancelled: {order.cancelledReason || 'Cancelled by user'}.
          </div>
        ) : (
          <div className="space-y-2">
            <div className="relative flex items-start justify-between gap-1">
              <div className="absolute left-5 right-5 top-4 h-0.5 bg-white/10" aria-hidden="true" />
              <div
                className="absolute left-5 top-4 h-0.5 bg-[#f96c06] transition-all duration-500"
                style={{ width: `calc(${(stageStep / 4) * 100}% - 20px)` }}
                aria-hidden="true"
              />
              {STAGES.map((stage, idx) => {
                const Icon = stage.icon;
                const reached = idx <= stageStep;
                const current = idx === stageStep;
                return (
                  <div key={stage.key} className="relative z-10 flex flex-col items-center gap-1.5 flex-1">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all ${
                        current
                          ? 'bg-[#f96c06] border-[#f96c06] text-white shadow-[0_0_16px_rgba(249,108,6,0.5)]'
                          : reached
                          ? 'bg-[#1a1e29] border-[#f96c06] text-[#ff9b42]'
                          : 'bg-[#161922] border-white/15 text-white/35'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span
                      className={`text-[10px] font-semibold text-center leading-tight ${
                        reached ? 'text-white' : 'text-white/40'
                      }`}
                    >
                      {compact ? stage.short : stage.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Courier & Simulator Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#f96c06]/20 border border-[#f96c06]/40 flex items-center justify-center font-display text-xs font-bold text-[#ff9b42] shrink-0">
              {order.courier.name.split(' ').map((p) => p[0]).join('')}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{order.courier.name}</p>
              <p className="text-[11px] text-white/55 inline-flex items-center gap-1 tabular-nums">
                <Star className="w-3 h-3 text-[#ff9b42] fill-[#ff9b42]" />
                {order.courier.rating} · {order.courier.vehicle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!compact && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0f1117] border border-white/10 text-[11px] text-white/70 font-mono">
                <Phone className="w-3 h-3 text-[#f96c06]" />
                {order.courier.phoneMasked}
              </span>
            )}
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
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f96c06]/20 hover:bg-[#f96c06]/30 border border-[#f96c06]/40 text-[11px] font-semibold text-[#ff9b42] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FastForward className="w-3 h-3" />
                <span>Simulate Next Stage</span>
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
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] font-semibold text-rose-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <XCircle className="w-3 h-3" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary */}
        <div className="rounded-xl bg-[#0f1117] border border-white/[0.06] p-3.5 space-y-1.5 text-xs tabular-nums">
          {order.items.map((item) => (
            <div key={item.menuItemId} className="flex items-center justify-between text-white/80">
              <span className="truncate pr-2">{item.quantity}x {item.name}</span>
              <span className="shrink-0">₹{item.priceInr * item.quantity}</span>
            </div>
          ))}
          <div className="pt-2 border-t border-white/10 flex items-center justify-between font-bold text-white text-sm">
            <span>Total Paid</span>
            <span className="text-[#ff9b42]">₹{order.totalInr}</span>
          </div>
          <p className="text-[11px] text-white/45 truncate">
            Delivering to: {order.deliveryAddress}
          </p>
        </div>
      </div>
    </div>
  );
}
