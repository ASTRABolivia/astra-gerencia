import Link from "next/link";
import { Boton, Formulario } from "@/components/formulario";
import { CamposEvento, FilaEvento } from "@/components/eventos";
import { Chip, SeccionMkt } from "@/components/marketing/ui";
import { Tarjeta } from "@/components/ui";
import { crearEvento } from "@/lib/acciones/eventos";
import { hoy } from "@/lib/formato";
import { obtenerMarketing } from "@/lib/marketing";
import { SELECT_EVENTO, type Evento } from "@/lib/marketing-opciones";
import type { PersonaResumen } from "@/lib/tipos";

/** Marketing · Eventos de todas las áreas, para preparar campañas y cobertura. */
export default async function EventosMarketingPage({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const { area } = await searchParams;
  const { supabase, perfil, jefe, marketing } = await obtenerMarketing();
  const dia = hoy();
  const [{ data: evData }, { data: piezas }, { data: campanas }, { data: areas }] = await Promise.all([
    supabase.from("eventos").select(`${SELECT_EVENTO}, autor:perfiles!eventos_creado_por_fkey(id, nombre, email)`).order("fecha"),
    supabase.from("mkt_piezas").select("evento_id, momento, estado").not("evento_id", "is", null),
    supabase.from("iniciativas").select("id, nombre, evento_id").eq("area_id", marketing.id).not("evento_id", "is", null),
    supabase.from("areas").select("id, nombre").order("nombre"),
  ]);
  let eventos = (evData ?? []) as unknown as (Evento & { autor: PersonaResumen | null })[];
  if (area) eventos = eventos.filter((e) => e.area_id === area);
  const proximos = eventos.filter((e) => (e.fecha_fin ?? e.fecha) >= dia);
  const pasados = eventos.filter((e) => (e.fecha_fin ?? e.fecha) < dia).reverse().slice(0, 20);

  const extra = (e: Evento) => {
    const pz = (piezas ?? []).filter((p) => p.evento_id === e.id);
    const camp = (campanas ?? []).filter((c) => c.evento_id === e.id);
    const momento = (m: string) => pz.filter((p) => p.momento === m).length;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        {pz.length === 0 && camp.length === 0 ? (
          <Chip clase="bg-rojo text-white">Sin contenido aún</Chip>
        ) : (
          <>
            {camp.map((c) => <Chip key={c.id} clase="bg-violet-100 text-violet-800">Campaña: {c.nombre}</Chip>)}
            <Chip>Antes {momento("antes")} · Durante {momento("durante")} · Después {momento("despues")}</Chip>
          </>
        )}
        {jefe && (
          <>
            <Link href={`/marketing/piezas/nueva?evento=${e.id}&fecha=${e.fecha}`} className="ml-1 font-semibold text-violet-700 hover:underline">+ Publicación</Link>
            <Link href={`/marketing/campanas?evento=${e.id}`} className="font-semibold text-violet-700 hover:underline">+ Campaña</Link>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6">
        <div className="flex flex-wrap gap-1.5">
          <Link href="/marketing/eventos" className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${!area ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}>Todas las áreas</Link>
          {(areas ?? []).map((a) => (
            <Link key={a.id} href={`/marketing/eventos?area=${a.id}`} className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${area === a.id ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}>{a.nombre}</Link>
          ))}
        </div>
        <Tarjeta>
          <SeccionMkt>Próximos eventos ({proximos.length})</SeccionMkt>
          <p className="-mt-2 mb-2 text-xs text-gris">Cada área carga sus eventos en su pestaña “Eventos”. Aquí preparas su contenido: antes, durante y después.</p>
          {proximos.length === 0 && <p className="py-4 text-sm text-gris">No hay eventos próximos.</p>}
          <ul className="divide-y divide-linea">
            {proximos.map((e) => <FilaEvento key={e.id} e={e} mostrarArea puedeEditar={e.area_id === marketing.id && (jefe || e.creado_por === perfil.id)} extra={extra(e)} />)}
          </ul>
        </Tarjeta>
        {pasados.length > 0 && (
          <details className="rounded-2xl bg-white p-5 ring-1 ring-linea">
            <summary className="cursor-pointer text-sm font-semibold text-noche">Eventos pasados</summary>
            <ul className="mt-2 divide-y divide-linea">
              {pasados.map((e) => <FilaEvento key={e.id} e={e} mostrarArea puedeEditar={false} extra={extra(e)} />)}
            </ul>
          </details>
        )}
      </div>
      <Tarjeta className="h-fit">
        <SeccionMkt>Evento de Marketing</SeccionMkt>
        <Formulario accion={crearEvento} className="space-y-3">
          <input type="hidden" name="area_id" value={marketing.id} />
          <CamposEvento />
          <Boton>Cargar evento</Boton>
        </Formulario>
      </Tarjeta>
    </div>
  );
}
