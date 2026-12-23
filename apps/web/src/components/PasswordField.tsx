import { useState } from 'react';

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
}

export function PasswordField({ id, label, value, onChange, placeholder = 'Enter your password', autoComplete = 'current-password', required = true }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-xs font-semibold text-[#355666]">{label}</label>
      <div className="flex items-center rounded-xl border border-[#dce5df] bg-[#fbfcfa] transition focus-within:border-[#9bb3ad] focus-within:ring-4 focus-within:ring-[#e5eeea]">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          className="min-w-0 flex-1 rounded-xl bg-transparent px-4 py-3.5 text-sm text-[#254f62] outline-none placeholder:text-[#a4b0b0]"
        />
        <button type="button" onClick={() => setVisible((shown) => !shown)} className="mr-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#6b8389] transition hover:bg-[#eef3ef] hover:text-[#244e60]" aria-label={visible ? 'Hide password' : 'Show password'}>
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  );
}
