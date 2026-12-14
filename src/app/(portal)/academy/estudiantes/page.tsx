import Link from "next/link";
import { AvatarEstudiante } from "@/components/academy/avatar-estudiante";
import { BotonAccion } from "@/components/formulario";
import { Tarjeta, campo } from "@/components/ui";
import { fotosDe, obtenerAcademy } from "@/lib/academy";
import { cambiarEstadoInscripcion } from "@/lib/acciones/academy";
import { ESTADOS_INSCRIPCION, SELECT_GRUPO, TIPOS_GRUPO, edad, enlaceWhatsapp, estadoInscripcion, tituloGrupo, type Grupo, type Inscripcion } from "@/lib/academy-opciones";

type Busqueda = { estado?: string; grupo?: string; oferta?: string; q?: string };

/**
 * Academy → Estudiantes: todos los inscritos presenciales, con su foto o avatar, para entrar a su perfil
 * y confirmarlos. Por defecto muestra primero a quienes están por confirmar.
 */
export default async function EstudiantesAcademy({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const b = await searchParams;
  const { supabase, jefe } = await obtenerAcademy();
  const q = (b.q ?? "").trim().replace(/[%_,().*]/g, " ").slice(0, 60);

  let consulta = supabase.from("ac_inscripciones").select("*").eq("modalidad", "presencial").order("creado_en", { ascending: false }).limit(500);
  if (b.estado) consulta = consulta.eq("estado", b.estado);
  if (b.grupo) consulta = consulta.eq("grupo_id", b.grupo);
  if (b.oferta === "modular" || b.oferta === "taller") consulta = consulta.eq("oferta", b.oferta);
  if (q) consulta = consulta.or(`est_nombres.ilike.%${q}%,est_apellidos.ilike.%${q}%,tut_nombre.ilike.%${q}%,est_colegio.ilike.%${q}%`);
  const [{ data }, { data: gruposData }, { data: conteoData }] = await Promise.all([
    consulta,
    supabase.from("ac_grupos").select(SELECT_GRUPO).order("colegio").order("nivel"),
    supabase.from("ac_inscripciones").select("estado").eq("modalidad", "presencial"),
  ]);
  const orden: Record<string, number> = { asignada: 0, nueva: 1, espera: 2, confirmada: 3, baja: 4 };
  const estudiantes = ((data ?? []) as Inscripcion[]).sort((x, y) => (orden[x.estado] ?? 9) - (orden[y.estado] ?? 9));
  const grupos = (gruposData ?? []) as unknown as Grupo[];
  const porId = new Map(grupos.map((g) => [g.id, g]));
  const fotos = await fotosDe(supabase, estudiantes);
  const cuantos = (e: string) => ((conteoData ?? []) as { estado: string }[]).filter((x) => x.estado === e).length;

  const filtro = (cambios: Busqueda) => {
    const p = new URLSearchParams(Object.entries({ ...b, ...cambios }).filter(([, v]) => v) as [string, string][]);
    return `/academy/estudiantes${p.size ? `?${p}` : ""}`;
  };
  const tarjetas = [
    ["asignada", "Por confirmar"],
    ["confirmada", "Confirmados"],
    ["espera", "Por ubicar"],
    ["baja", "De baja"],
  ] as const;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tarjetas.map(([e, t]) => (
          <Link
            key={e}
            href={filtro({ estado: b.estado === e ? undefined : e })}
            className={`rounded-2xl bg-white p-4 ring-1 transition hover:ring-[#44ae97] ${b.estado === e ? "ring-2 ring-[#0c1225]" : e === "asignada" && cuantos(e) ? "ring-[#b8141f]" : "ring-linea"}`}
          >
            <p className="text-2xl font-black text-noche">{cuantos(e) + (e === "espera" ? cuantos("nueva") : 0)}</p>
            <p className="text-xs text-gris">{t}</p>
          </Link>
        ))}
      </div>

      <form action="/gerencia/academy/estudiantes" className="flex flex-wrap items-end gap-2">
        <input name="q" defaultValue={b.q ?? ""} placeholder="Buscar por nombre, familia o colegio" className={`${campo} !mt-0 max-w-xs`} />
        <select name="grupo" defaultValue={b.grupo ?? ""} className={`${campo} !mt-0 max-w-[16rem]`}>
          <option value="">Todos los grupos</option>
          {grupos.map((g) => (
            <option key={g.id} value={g.id}>
              {tituloGrupo(g)}
              {g.dias ? ` · ${g.dias}` : ""}
            </option>
          ))}
        </select>
        <select name="oferta" defaultValue={b.oferta ?? ""} className={`${campo} !mt-0 max-w-[13rem]`}>
          <option value="">Modulares y talleres</option>
          {TIPOS_GRUPO.map((t) => (
            <option key={t.clave} value={t.clave}>
              {t.plural}
            </option>
          ))}
        </select>
        <select name="estado" defaultValue={b.estado ?? ""} className={`${campo} !mt-0 max-w-[14rem]`}>
          <option value="">Todos los estados</option>
          {ESTADOS_INSCRIPCION.map((e) => (
            <option key={e.clave} value={e.clave}>
              {e.nombre}
            </option>
          ))}
        </select>
        <button className="min-h-10 rounded-full bg-[#0c1225] px-4 text-sm font-semibold text-white">Filtrar</button>
        <a href="/gerencia/academy/exportar?ver=presencial" className="ml-auto text-sm font-semibold text-rojo hover:underline">
          Descargar para Excel
        </a>
      </form>

      {estudiantes.length === 0 ? (
        <Tarjeta className="text-center text-sm text-gris">{q || b.estado || b.grupo || b.oferta ? "Nadie coincide con ese filtro." : "Todavía no hay estudiantes inscritos."}</Tarjeta>
      ) : (
        <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
          {estudiantes.map((e) => {
            const g = e.grupo_id ? porId.get(e.grupo_id) : undefined;
            const est = estadoInscripcion(e.estado);
            const anios = edad(e.est_fecha_nacimiento);
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-4 p-4">
                <Link href={`/academy/estudiantes/${e.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <AvatarEstudiante id={e.id} nombre={e.est_nombres} foto={fotos[e.id]} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-noche hover:text-[#2f8a76]">
                      {e.est_nombres} {e.est_apellidos}
                      {anios != null && <span className="font-normal text-gris"> · {anios} años</span>}
                    </span>
                    <span className="block truncate text-sm text-gris">
                      {e.oferta === "taller" && <span className="mr-1.5 rounded-full bg-[#fdeedd] px-2 py-0.5 text-[11px] font-semibold text-[#9a5a12]">Taller</span>}
                      {e.est_colegio} · {e.est_curso}
                      {g ? ` → ${tituloGrupo(g)}${g.dias ? ` (${g.dias})` : ""}` : " → sin grupo"}
                    </span>
                  </span>
                </Link>
                <span className="flex flex-wrap items-center gap-2">
                  <a href={enlaceWhatsapp(e.tut_celular)} target="_blank" rel="noreferrer" className="text-sm font-semibold text-emerald-700 hover:underline">
                    WhatsApp
                  </a>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${est.clase}`}>{est.nombre}</span>
                  {jefe && e.estado === "asignada" && (
                    <BotonAccion accion={cambiarEstadoInscripcion.bind(null, e.id, "confirmada")}>Confirmar</BotonAccion>
                  )}
                  <Link
                    href={`/academy/estudiantes/${e.id}`}
                    className="rounded-full px-3.5 py-2 text-sm font-semibold text-noche ring-1 ring-linea hover:ring-[#44ae97]"
                  >
                    Ver perfil
                  </Link>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
