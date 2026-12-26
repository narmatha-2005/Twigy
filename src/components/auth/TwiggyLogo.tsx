interface TwiggyLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export function TwiggyLogo({ variant = 'light', compact = false }: TwiggyLogoProps) {
  const titleColor = variant === 'light' ? 'text-[#2c1810]' : 'text-white';
  const subColor = variant === 'light' ? 'text-[#5b3b2c]' : 'text-white/60';

  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      {/* Custom Chef-Hat Smiling Brand Emblem matching reference */}
      <svg
        width={compact ? 34 : 42}
        height={compact ? 34 : 42}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Chef hat puff */}
        <path
          d="M14 23C10.5 23 8 20.5 8 17C8 13.7 10.6 11 13.9 11C14.8 7.5 18 5 21.8 5C23.5 5 25.1 5.5 26.4 6.4C27.5 5.5 28.9 5 30.4 5C34.2 5 37.3 7.8 37.8 11.4C40.2 12.1 42 14.3 42 17C42 20.3 39.3 23 36 23H14Z"
          fill="#FFFFFF"
          stroke="#F96C06"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Hat band */}
        <rect x="13" y="21.5" width="24" height="5" rx="2.5" fill="#F96C06" />
        {/* Smiling bowl face */}
        <path
          d="M10.5 30C12.8 38.2 18.6 42.5 25 42.5C31.4 42.5 37.2 38.2 39.5 30C35.8 33.4 30.7 35 25 35C19.3 35 14.2 33.4 10.5 30Z"
          fill="#F96C06"
        />
        {/* Happy curved smile eyes */}
        <circle cx="19" cy="30.5" r="2" fill="#2C1810" />
        <circle cx="31" cy="30.5" r="2" fill="#2C1810" />
        <path
          d="M20.5 36.2C22 38.2 28 38.2 29.5 36.2"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>

      {compact ? (
        <span className={`font-display text-lg font-extrabold tracking-tight whitespace-nowrap ${titleColor}`}>
          Twiggy <span className="text-[#f96c06]">Genie</span>
        </span>
      ) : (
        <div className="flex flex-col leading-none">
          <span className={`font-display text-[22px] font-extrabold tracking-tight ${titleColor}`}>
            Twiggy
          </span>
          <span className="font-display text-[22px] font-extrabold tracking-tight text-[#f96c06] -mt-0.5">
            Genie
          </span>
          <span className={`text-[11px] font-medium mt-1 whitespace-nowrap ${subColor}`}>
            Your AI Food Companion
          </span>
        </div>
      )}
    </div>
  );
}
