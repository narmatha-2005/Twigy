import { AlertTriangle, ArrowRightLeft, ShieldAlert, Star } from 'lucide-react';
import { ReviewAnalysis, ReviewAlternative } from '../../types';

interface ReviewWarningCardProps {
  warning: ReviewAnalysis;
  onSelectAlternative?: (alt: ReviewAlternative) => void;
  compact?: boolean;
}

export function ReviewWarningCard({
  warning,
  onSelectAlternative,
  compact = false,
}: ReviewWarningCardProps) {
  if (warning.severity === 'none') return null;
  const isHigh = warning.severity === 'high';

  return (
    <div
      role="alert"
      className={`rounded-2xl border p-4 space-y-3 ${
        isHigh
          ? 'bg-rose-500/10 border-rose-500/45 text-rose-100'
          : 'bg-amber-500/10 border-amber-400/45 text-amber-100'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isHigh ? (
          <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-snug">{warning.headline}</p>
          <p className="text-xs text-white/70 mt-0.5 tabular-nums">
            Restaurant {warning.rating}/5 · Avg dish {warning.avgDishRating}/5 · Avg prep {warning.avgPrepMinutes} min
          </p>
        </div>
      </div>

      {warning.findings.length > 0 && (
        <ul className="space-y-1 text-xs text-white/85 pl-7 list-disc">
          {warning.findings.map((finding, idx) => (
            <li key={`${warning.restaurantId}-f-${idx}`} className="leading-relaxed">
              {finding}
            </li>
          ))}
        </ul>
      )}

      {!compact && warning.lowestDishes.length > 0 && (
        <div className="pt-1 pl-7 text-[11px] text-white/65">
          Lowest-rated items in catalog:{' '}
          {warning.lowestDishes
            .map((d) => `${d.name} (${d.rating}/5)`)
            .join(' · ')}
        </div>
      )}

      {warning.alternatives.length > 0 && (
        <div className="pt-2 border-t border-white/10 space-y-2">
          <p className="text-xs font-semibold text-white">
            Better-rated open alternatives in {warning.alternatives[0].city}:
          </p>
          <div className="space-y-1.5">
            {warning.alternatives.map((alt) => (
              <div
                key={alt.restaurantId}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#0f1117]/80 border border-white/10 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">
                    {alt.name}{' '}
                    <span className="font-mono text-[11px] text-white/45">({alt.restaurantId})</span>
                  </p>
                  <p className="text-[11px] text-white/60 inline-flex items-center gap-1.5 tabular-nums">
                    <Star className="w-3 h-3 text-[#ff9b42] fill-[#ff9b42]" />
                    <span className="text-[#ff9b42] font-semibold">{alt.rating}</span>
                    <span>· {alt.cuisine}</span>
                    <span>· ~{alt.deliveryMins} min</span>
                    <span>· from ₹{alt.minPriceInr}</span>
                  </p>
                </div>
                {onSelectAlternative && (
                  <button
                    type="button"
                    onClick={() => onSelectAlternative(alt)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#f96c06] hover:bg-[#e25d00] px-2.5 py-1.5 text-[11px] font-bold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <ArrowRightLeft className="w-3 h-3" />
                    <span>Switch</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="text-[11px] text-white/50 leading-relaxed pt-1">
        {warning.transparencyNote}
      </p>
    </div>
  );
}
