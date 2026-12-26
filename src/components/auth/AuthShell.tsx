import React from 'react';
import { TwiggyLogo } from './TwiggyLogo';

const LOGIN_MASCOT = '/src/assets/images/genie_mascot_login_1798258120965.jpg';
const SIGNUP_MASCOT = '/src/assets/images/genie_mascot_signup_1798258120423.jpg';
const BIRYANI_IMG = '/src/assets/images/dish_biryani_bowl_1798258121626.jpg';
const PIZZA_IMG = '/src/assets/images/dish_artisan_pizza_1798258122949.jpg';

interface AuthShellProps {
  mode: 'login' | 'signup' | 'forgot';
  headingPrimary: string;
  headingAccent: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthShell({
  mode,
  headingPrimary,
  headingAccent,
  subtitle,
  children,
}: AuthShellProps) {
  const isSignup = mode === 'signup';
  const mascotSrc = isSignup ? SIGNUP_MASCOT : LOGIN_MASCOT;
  const cornerDishSrc = isSignup ? PIZZA_IMG : BIRYANI_IMG;

  return (
    <div className="min-h-screen w-full bg-[#fff4e8] flex items-center justify-center p-4 sm:p-6 lg:p-10 relative overflow-x-clip">
      {/* Subtle decorative warm blobs matching the reference background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#ffd8a8]/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-24 w-[420px] h-[420px] rounded-full bg-[#f96c06]/10 blur-3xl"
      />

      <div className="relative w-full max-w-[960px] rounded-[28px] bg-white shadow-[0_24px_70px_-20px_rgba(44,24,16,0.18)] overflow-hidden grid grid-cols-1 lg:grid-cols-[44%_56%]">
        {/* Left Brand & Mascot Column */}
        <section className="relative bg-gradient-to-b from-[#ffebd6] via-[#ffe6cc] to-[#ffdcba] px-7 pt-8 pb-0 sm:px-10 sm:pt-10 flex flex-col justify-between overflow-hidden min-h-[260px] lg:min-h-[600px]">
          {/* Soft warm top wave */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -left-10 w-52 h-28 rounded-full bg-[#f7b863]/45 rotate-[-14deg]"
          />

          <div className="relative z-10 flex flex-col items-center lg:items-start text-center lg:text-left">
            <TwiggyLogo variant="light" />

            <div className="mt-6 lg:mt-8">
              <h1 className="font-display text-[30px] sm:text-[34px] font-extrabold tracking-tight leading-[1.12] text-[#2c1810]">
                {headingPrimary}{' '}
                <span className="text-[#f96c06] block sm:inline">
                  {headingAccent}
                </span>
              </h1>
              <p className="mt-2.5 text-[15px] font-medium text-[#4d3326] max-w-[280px] mx-auto lg:mx-0">
                {subtitle}
              </p>
            </div>
          </div>

          {/* Mascot & Food Illustration Zone */}
          <div className="relative z-10 mt-5 flex items-end justify-center lg:justify-center flex-1">
            <div className="relative w-[220px] sm:w-[260px] lg:w-[300px] aspect-[3/4] -mb-4">
              <img
                src={mascotSrc}
                alt={
                  isSignup
                    ? 'Twiggy Genie robot chef mascot holding a pizza slice'
                    : 'Twiggy Genie robot chef mascot holding a serving cloche'
                }
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain object-bottom drop-shadow-[0_14px_24px_rgba(44,24,16,0.16)] mix-blend-multiply"
              />
            </div>

            {/* Subtle foreground dish vignette */}
            <div className="hidden sm:block absolute -bottom-6 -left-6 w-32 h-32 lg:w-36 lg:h-36 rounded-full overflow-hidden border-[5px] border-[#ffebd6] shadow-[0_12px_28px_rgba(44,24,16,0.22)]">
              <img
                src={cornerDishSrc}
                alt={isSignup ? 'Wood-fired artisan pizza' : 'Hyderabadi vegetable dum biryani'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Warm bottom orange curve accent */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 -right-12 w-56 h-40 rounded-full bg-[#f96c06]/25"
          />
        </section>

        {/* Right Form Column */}
        <section className="relative bg-white px-7 py-8 sm:px-11 sm:py-10 lg:px-12 lg:py-11 flex flex-col justify-center">
          {/* Small top-right dish accent matching reference */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute -top-9 -right-9 w-28 h-28 rounded-full overflow-hidden border-4 border-[#fff4e8] shadow-md opacity-95 pointer-events-none"
          >
            <img
              src={isSignup ? BIRYANI_IMG : PIZZA_IMG}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="relative z-10 w-full max-w-[390px] mx-auto">
            {children}
          </div>
        </section>
      </div>
    </div>
  );
}
