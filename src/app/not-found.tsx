import Link from "next/link";

export default function NoEncontrado() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="text-sm font-medium text-slate-400">404</p>
      <h1 className="mt-2 text-xl font-semibold">No encontramos esta página</h1>
      <p className="mt-1 text-sm text-slate-500">Puede que no exista o que no tengas acceso a ella.</p>
      <Link href="/" className="mt-6 text-sm text-[var(--marca)] hover:underline">Volver al inicio</Link>
    </div>
  );
}
