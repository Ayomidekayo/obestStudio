import { useState } from 'react';

interface WhatsAppButtonProps { compact?: boolean; message?: string }

export function WhatsAppButton({ compact = false, message = 'Hello Obest Photo Studio. I would like to make an enquiry.' }: WhatsAppButtonProps) {
  const [showSetupHint, setShowSetupHint] = useState(false);
  const phone = (import.meta.env.VITE_WHATSAPP_NUMBER ?? '').replace(/\D/g, '');
  const validPhone = phone.length >= 10 && phone.length <= 15;
  const href = validPhone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : undefined;
  const classes = compact
    ? 'inline-flex items-center gap-2 rounded-full border border-[#d7e0df] bg-white px-4 py-2.5 text-sm font-semibold text-[#254f62] transition hover:border-[#b8c8c7] hover:bg-[#f5f8f6]'
    : 'inline-flex items-center gap-3 rounded-full bg-[#247a62] px-5 py-3.5 text-sm font-semibold text-white shadow-[0_16px_36px_rgba(37,79,98,0.20)] transition hover:-translate-y-0.5 hover:bg-[#1f6c57]';

  return (
    <div className={compact ? 'relative' : 'fixed bottom-5 right-5 z-40'}>
      {href ? (
        <a className={classes} href={href} target="_blank" rel="noreferrer">
          <span aria-hidden="true" className="text-lg">◉</span>
          <span>{compact ? 'WhatsApp us' : 'Chat with our secretary'}</span>
        </a>
      ) : (
        <button type="button" className={classes} onClick={() => setShowSetupHint((value) => !value)}>
          <span aria-hidden="true" className="text-lg">◉</span>
          <span>{compact ? 'WhatsApp us' : 'Chat with our secretary'}</span>
        </button>
      )}
      {showSetupHint && !validPhone && (
        <div className="absolute bottom-full right-0 mb-3 w-72 rounded-2xl border border-[#dce5e3] bg-white p-4 text-xs leading-5 text-[#526a75] shadow-xl">
          Add the secretary&apos;s number to <code className="rounded bg-[#f1f4f1] px-1">VITE_WHATSAPP_NUMBER</code> in <code className="rounded bg-[#f1f4f1] px-1">apps/web/.env</code> to activate direct WhatsApp chat.
        </div>
      )}
    </div>
  );
}
