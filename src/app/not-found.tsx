import Link from "next/link";

export default function NoEncontrado() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="titulo-astra text-6xl !text-rojo">404</p>
      <h1 className="titulo-astra mt-4 text-2xl">No encontramos esta página</h1>
      <p className="mt-3 text-sm text-gris">Puede que no exista o que no tengas acceso a ella.</p>
      <Link href="/" className="mt-8 rounded-full bg-noche px-5 py-2.5 text-sm font-medium text-white hover:bg-noche-suave">Volver al inicio</Link>
    </div>
  );
}
