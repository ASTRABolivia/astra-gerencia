export function Marca({ claro = false }: { claro?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <circle cx="16" cy="16" r="15" fill="var(--marca)" />
        <path d="M16 6l2.6 7.4L26 16l-7.4 2.6L16 26l-2.6-7.4L6 16l7.4-2.6z" fill="#fff" />
      </svg>
      <div className="leading-tight">
        <p className={`text-sm font-bold tracking-[0.2em] ${claro ? "text-white" : "text-slate-900"}`}>ASTRA</p>
        <p className={`text-[11px] ${claro ? "text-slate-400" : "text-slate-500"}`}>Gerencia</p>
      </div>
    </div>
  );
}
