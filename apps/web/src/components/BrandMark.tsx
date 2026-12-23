interface BrandMarkProps { compact?: boolean; light?: boolean }

export function BrandMark({ compact = false, light = false }: BrandMarkProps) {
  return (
    <a href="/" className="inline-flex min-w-0 items-center gap-3" aria-label="Obest Photo Studio home">
      <img src="/obest-logo.webp" alt="" className={compact ? 'h-10 w-10 object-contain' : 'h-12 w-12 object-contain'} />
      <span className="min-w-0">
        <span className={`block truncate font-serif text-xl font-semibold tracking-tight ${light ? 'text-white' : 'text-[#254f62]'}`}>Obest</span>
        <span className={`block text-[10px] font-semibold uppercase tracking-[0.24em] ${light ? 'text-white/70' : 'text-[#75858b]'}`}>Photo Studio</span>
      </span>
    </a>
  );
}
