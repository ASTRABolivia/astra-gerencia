import Link from "next/link";
import { Marca } from "@/components/marca";
import { Navegacion } from "@/components/navegacion";
import { cerrarSesion } from "@/lib/acciones/auth";
import { nombreDe, puedeCrearTareas, textoRol } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { perfil } = await obtenerSesion();

  const enlaces = [
    { href: "/", texto: "Inicio" },
    { href: "/tareas", texto: "Tareas" },
    ...(puedeCrearTareas(perfil) ? [{ href: "/tareas/nueva", texto: "Nueva tarea" }] : []),
    { href: "/areas", texto: "Áreas" },
    ...(perfil.rol === "admin" ? [{ href: "/equipo", texto: "Equipo" }] : []),
  ];

  return (
    <div className="lg:flex">
      <aside className="sticky top-0 z-10 bg-[var(--noche)] px-4 py-3 lg:fixed lg:inset-y-0 lg:flex lg:w-60 lg:flex-col lg:px-4 lg:py-6">
        <div className="mb-3 flex items-center justify-between lg:mb-8">
          <Link href="/">
            <Marca claro />
          </Link>
          <form action={cerrarSesion} className="lg:hidden">
            <button className="text-xs text-slate-400 hover:text-white">Salir</button>
          </form>
        </div>
        <Navegacion enlaces={enlaces} />
        <div className="mt-auto hidden border-t border-white/10 pt-4 lg:block">
          <p className="truncate text-sm font-medium text-white">{nombreDe(perfil)}</p>
          <p className="text-xs text-slate-400">{textoRol(perfil.rol)}</p>
          <div className="mt-3 flex gap-3 text-xs">
            <Link href="/cuenta/contrasena" className="text-slate-400 hover:text-white">
              Contraseña
            </Link>
            <form action={cerrarSesion}>
              <button className="text-slate-400 hover:text-white">Cerrar sesión</button>
            </form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:ml-60 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
