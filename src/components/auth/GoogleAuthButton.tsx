import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          prompt: () => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

interface GoogleAuthButtonProps {
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

export function GoogleAuthButton({ onSuccess, onError, disabled }: GoogleAuthButtonProps) {
  const { googleConfig, googleSignIn } = useAuth();
  const [busy, setBusy] = useState(false);
  const [gsiReady, setGsiReady] = useState(false);
  const btnContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!googleConfig.googleEnabled || !googleConfig.googleClientId) return;

    const initGsi = () => {
      if (!window.google?.accounts?.id || !googleConfig.googleClientId) return;
      window.google.accounts.id.initialize({
        client_id: googleConfig.googleClientId,
        callback: async (response) => {
          if (!response.credential) {
            onError('Google sign-in was cancelled before returning credentials.');
            return;
          }
          setBusy(true);
          try {
            const msg = await googleSignIn(response.credential);
            onSuccess(msg);
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Google authentication failed.');
          } finally {
            setBusy(false);
          }
        },
      });
      if (btnContainerRef.current) {
        btnContainerRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(btnContainerRef.current, {
          theme: 'outline',
          size: 'large',
          width: btnContainerRef.current.offsetWidth || 320,
          text: 'continue_with',
          shape: 'rectangular',
        });
      }
      setGsiReady(true);
    };

    if (window.google?.accounts?.id) {
      initGsi();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGsi;
    document.head.appendChild(script);
  }, [googleConfig.googleClientId, googleConfig.googleEnabled, googleSignIn, onError, onSuccess]);

  const handleFallbackClick = () => {
    if (!googleConfig.googleEnabled) {
      onError(
        'Google OAuth is ready to connect once GOOGLE_CLIENT_ID is added to Settings > Secrets. Please use email sign-in or create an account below.'
      );
      return;
    }
    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    } else {
      onError('Google Identity Services could not be loaded right now. Check your network connection.');
    }
  };

  if (googleConfig.googleEnabled && gsiReady) {
    return (
      <div className="relative w-full">
        {busy && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-white/80">
            <Loader2 className="w-5 h-5 animate-spin text-[#f96c06]" />
          </div>
        )}
        <div ref={btnContainerRef} className="w-full flex justify-center min-h-[46px]" />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleFallbackClick}
      disabled={disabled || busy}
      className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-[#e6dcd4] bg-white py-3 px-4 text-[15px] font-semibold text-[#2c1810] transition-all hover:bg-[#fff9f3] hover:border-[#d8c8bc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f96c06]/35 disabled:opacity-60 cursor-pointer whitespace-nowrap"
    >
      {busy ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#f96c06]" />
      ) : (
        <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.8-.07-1.58-.2-2.32H12v4.39h6.45c-.28 1.5-1.12 2.77-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.69z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.11C3.25 21.32 7.31 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.3c-.24-.72-.38-1.49-.38-2.3s.14-1.58.38-2.3V6.59H1.28A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.28 5.41l4-3.11z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.76 0 3.34.61 4.58 1.79l3.44-3.44C17.94 1.19 15.23 0 12 0 7.31 0 3.25 2.68 1.28 6.59l4 3.11C6.23 6.86 8.88 4.75 12 4.75z"
          />
        </svg>
      )}
      <span>Continue with Google</span>
    </button>
  );
}
