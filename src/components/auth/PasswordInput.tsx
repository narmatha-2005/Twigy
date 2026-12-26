import { Eye, EyeOff, Lock } from 'lucide-react';
import { useState } from 'react';

interface PasswordInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  error?: string;
  disabled?: boolean;
}

export function PasswordInput({
  id,
  label,
  value,
  onChange,
  placeholder = 'Enter your password',
  autoComplete = 'current-password',
  error,
  disabled = false,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-[#2c1810]"
      >
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#5c4338]">
          <Lock className="w-[17px] h-[17px]" strokeWidth={1.9} />
        </span>
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full rounded-xl border bg-white py-3 pl-10 pr-11 text-[15px] text-[#2c1810] placeholder:text-[#9c867a] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#f96c06]/35 ${
            error
              ? 'border-red-500 focus-visible:border-red-500'
              : 'border-[#e6dcd4] focus-visible:border-[#f96c06]'
          } disabled:opacity-60 disabled:cursor-not-allowed`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#5c4338] hover:text-[#f96c06] transition-colors focus-visible:outline-none focus-visible:text-[#f96c06] cursor-pointer"
        >
          {visible ? (
            <Eye className="w-[18px] h-[18px]" strokeWidth={1.9} />
          ) : (
            <EyeOff className="w-[18px] h-[18px]" strokeWidth={1.9} />
          )}
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
