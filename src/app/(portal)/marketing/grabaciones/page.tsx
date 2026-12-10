import Link from "next/link";
import { redirect } from "next/navigation";
import { SeccionMkt, botonMkt } from "@/components/marketing/ui";
import { fecha, hoy, nombreDe } from "@/lib/formato";
import { obtenerMarketing } from "@/lib/marketing";
import { REELS_POR_SESION, SELECT_GRABACION, hora5, type Grabacion } from "@/lib/marketing-opciones";

/** Marketing · Sesiones de grabación (jefe, producción audiovisual y gestión de redes). */
export default async function GrabacionesPage() {
  const { supabase, jefe, veGrabaciones } = await obtenerMarketing();
  if (!veGrabaciones) redirect("/marketing");
  const { data } = await supabase.from("mkt_grabaciones").select(SELECT_GRABACION).order("fecha", { ascending: false });
  const sesiones = (data ?? []) as unknown as Grabacion[];
  const dia = hoy();
  const proximas = sesiones.filter((s) => s.fecha >= dia).reverse();
  const pasadas = sesiones.filter((s) => s.fecha < dia);

  const Tarj = ({ s }: { s: Grabacion }) => {
    const v = s.videos ?? [];
    const aprobados = v.filter((x) => x.estado_guion === "aprobado").length;
    const enRevision = v.filter((x) => x.estado_guion === "revision").length;
    const grabados = v.filter((x) => x.grabado).length;
    const editados = v.filter((x) => x.editado).length;
    return (
      <li>
        <Link href={`/marketing/grabaciones/${s.id}`} className="block h-full rounded-2xl bg-white p-5 ring-1 ring-linea transition hover:-translate-y-0.5 hover:ring-violet-400">
          <p className="text-[11px] font-bold uppercase tracking-wide text-violet-700">{fecha(s.fecha)}{s.hora && ` · ${hora5(s.hora)}`}</p>
          <p className="mt-1 text-lg font-bold text-noche">{s.titulo}</p>
          <p className="text-xs text-gris">{s.lugar ?? "Lugar por definir"} · {s.productor ? nombreDe(s.productor) : "Sin productor"}</p>
          <div className="mt-4 grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.max(v.length, 1)}, minmax(0, 1fr))` }}>
            {v.sort((a, b) => a.orden - b.orden).map((x) => (
              <span key={x.id} title={x.titulo} className={`h-2.5 rounded-full ${x.estado_guion === "aprobado" ? "bg-emerald-500" : x.estado_guion === "revision" ? "bg-violet-400" : x.estado_guion === "cambios" ? "bg-amber-400" : "bg-[#e3e6ef]"}`} />
            ))}
          </div>
          <p className="mt-2 text-xs text-gris">
            <strong className="text-noche">{aprobados} de {v.length}</strong> guiones aprobados
            {enRevision > 0 && <span className="font-semibold text-violet-700"> · {enRevision} para visto bueno</span>}
          </p>
          <p className="mt-0.5 text-xs text-gris">{grabados} grabados · {editados} editados</p>
        </Link>
      </li>
    );
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-gris">
          Una sesión cada 2 semanas con {REELS_POR_SESION} reels: 12 videos cortos al mes. El productor escribe los guiones y los manda a visto bueno antes de grabar.
        </p>
        {jefe && <Link href="/marketing/grabaciones/nueva" className={botonMkt}>+ Nueva sesión</Link>}
      </div>
      <SeccionMkt>Próximas sesiones</SeccionMkt>
      {proximas.length === 0 && <p className="mb-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-gris">{jefe ? "No hay sesiones programadas. Crea la próxima con “+ Nueva sesión”." : "No hay sesiones programadas."}</p>}
      <ul className="mb-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{proximas.map((s) => <Tarj key={s.id} s={s} />)}</ul>
      {pasadas.length > 0 && (
        <>
          <SeccionMkt>Sesiones anteriores</SeccionMkt>
          <ul className="grid gap-4 opacity-90 sm:grid-cols-2 xl:grid-cols-3">{pasadas.map((s) => <Tarj key={s.id} s={s} />)}</ul>
        </>
      )}
    </>
  );
}
