import Link from "next/link";
import { Marca } from "@/components/marca";
import { Navegacion, type Vista } from "@/components/navegacion";
import { Avatar } from "@/components/ui";
import { cerrarSesion } from "@/lib/acciones/auth";
import { esAdmin, nombreDe, puedeCrearTareas, rutaArea, textoRoles } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import type { AreaResumen } from "@/lib/tipos";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { supabase, perfil } = await obtenerSesion();

  // El admin ve todas las áreas; los demás, solo las suyas (máximo 2).
  let areas: AreaResumen[] = perfil.areas.flatMap((m) => (m.area ? [m.area] : []));
  if (esAdmin(perfil)) {
    const { data } = await supabase.from("areas").select("id, nombre, clave").order("nombre");
    areas = (data ?? []) as AreaResumen[];
  }
  // ARL primero: es la primera área con herramientas propias.
  areas.sort((a, b) => Number(b.clave === "arl") - Number(a.clave === "arl") || a.nombre.localeCompare(b.nombre));
  // Color del punto de cada área en el menú.
  const PUNTOS: Record<string, string> = { arl: "bg-[#c53f2f]", finanzas: "bg-emerald-500", marketing: "bg-violet-500", academy: "bg-[#44ae97]" };
  const vistas: Vista[] = areas.map((a) => ({
    href: rutaArea(a),
    texto: a.clave === "arl" ? "ARL Investigación" : a.clave === "finanzas" ? "Finanzas" : a.nombre,
    punto: PUNTOS[a.clave ?? ""] ?? "bg-dorado/70",
  }));
  // Un mentor de Academy que no es del área ve sus grupos.
  if (!areas.some((a) => a.clave === "academy")) {
    const { data: mentor } = await supabase.rpc("ac_es_mentor");
    if (mentor === true) vistas.push({ href: "/academy/grupos", texto: "Mis grupos de Academy", punto: "bg-[#44ae97]" });
  }
  // Cursos en línea de ASTRA Academy (astrabolivia.org/academy): no es un área; lo gestionan el área Academy y el admin.
  if (esAdmin(perfil) || perfil.areas.some((m) => m.area?.clave === "academy")) {
    vistas.push({ href: "/cursos-en-linea", texto: "Academy · cursos en línea", punto: "bg-[#44ae97]" });
  }

  const enlaces = [
    { href: "/", texto: "Inicio" },
    { href: "/tareas", texto: "Tareas" },
    ...(puedeCrearTareas(perfil) ? [{ href: "/tareas/nueva", texto: "Nueva tarea" }] : []),
    { href: "/areas", texto: "Áreas" },
    { href: "/solicitudes", texto: "Solicitar fondos" },
    { href: "/inventario", texto: "Inventario" },
    ...(esAdmin(perfil) ? [{ href: "/equipo", texto: "Equipo" }] : []),
  ];

  return (
    <div className="lg:flex">
      <aside className="sticky top-0 z-10 bg-noche px-4 py-3 lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col lg:px-5 lg:py-7">
        <div className="mb-3 flex items-center justify-between lg:mb-10">
          <Link href="/">
            <Marca claro />
          </Link>
          <form action={cerrarSesion} className="lg:hidden">
            <button className="rounded-full px-3 py-1 text-xs text-slate-300 ring-1 ring-white/20 hover:text-white">Salir</button>
          </form>
        </div>
        <Navegacion enlaces={enlaces} vistas={vistas} />
        <div className="mt-auto hidden border-t border-white/10 pt-5 lg:block">
          <div className="flex items-center gap-3">
            <Avatar persona={perfil} claro />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">{nombreDe(perfil)}</p>
              <p className="text-xs leading-snug text-dorado">{textoRoles(perfil)}</p>
            </div>
          </div>
          <div className="mt-4 flex gap-4 text-xs">
            <Link href="/cuenta/contrasena" className="text-slate-400 hover:text-white">
              Contraseña
            </Link>
            <form action={cerrarSesion}>
              <button className="text-slate-400 hover:text-white">Cerrar sesión</button>
            </form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-7 sm:px-6 lg:ml-64 lg:px-12 lg:py-12">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
