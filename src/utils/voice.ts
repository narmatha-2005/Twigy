import { PreferredLanguage } from '../types';

export function languageToSpeechLocale(lang: PreferredLanguage): string {
  switch (lang) {
    case 'hi':
    case 'hinglish':
      return 'hi-IN';
    case 'ta':
      return 'ta-IN';
    case 'tanglish':
      return 'en-IN';
    case 'te':
      return 'te-IN';
    case 'kn':
      return 'kn-IN';
    case 'ml':
      return 'ml-IN';
    case 'mr':
      return 'mr-IN';
    case 'bn':
      return 'bn-IN';
    case 'en':
    case 'auto':
    default:
      return 'en-IN';
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionResultEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export interface VoiceListenerHandle {
  stop: () => void;
}

export function startVoiceListening(options: {
  language: PreferredLanguage;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): VoiceListenerHandle | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError('Voice input is not supported in this browser. Try Chrome or Edge.');
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = languageToSpeechLocale(options.language);
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const chunk = result[0]?.transcript ?? '';
      if (result.isFinal) {
        finalTranscript += chunk;
      } else {
        interim += chunk;
      }
    }
    const combined = (finalTranscript + interim).trim();
    options.onTranscript(combined, Boolean(finalTranscript && !interim));
  };

  recognition.onerror = (event) => {
    if (event.error === 'no-speech') {
      options.onError('No speech detected. Tap the mic and try again.');
    } else if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      options.onError('Microphone permission denied. Allow mic access in browser settings.');
    } else if (event.error !== 'aborted') {
      options.onError(`Voice input error (${event.error || 'unknown'}).`);
    }
  };

  recognition.onend = () => {
    options.onEnd();
  };

  try {
    recognition.start();
  } catch {
    options.onError('Could not start microphone listener.');
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors if already stopped
      }
    },
  };
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>~]/g, '')
    .replace(/₹\s*(\d+)/g, '$1 rupees')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

export function speakText(
  text: string,
  language: PreferredLanguage,
  onEnd?: () => void
): boolean {
  if (!isSpeechSynthesisSupported()) {
    onEnd?.();
    return false;
  }
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) {
    onEnd?.();
    return false;
  }

  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(cleaned);
  const locale = languageToSpeechLocale(language);
  utterance.lang = locale;
  utterance.rate = 1.02;
  utterance.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const exact = voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase());
  const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(locale.slice(0, 2).toLowerCase()));
  const indianEn = voices.find((v) => v.lang.toLowerCase() === 'en-in');
  utterance.voice = exact ?? prefix ?? indianEn ?? null;

  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  try {
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}
