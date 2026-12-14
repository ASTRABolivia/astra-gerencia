import Link from "next/link";
import { Chip, ChipPilar, Meta, SeccionMkt, botonMkt, redesCortas, textoFormato } from "@/components/marketing/ui";
import { Tarjeta } from "@/components/ui";
import { fecha, hoy } from "@/lib/formato";
import { obtenerMarketing } from "@/lib/marketing";
import {
  ESTADOS_PIEZA,
  FORMATOS_GRAFICOS,
  INICIO_METAS,
  META_MES,
  PILARES,
  SELECT_EVENTO,
  SELECT_PIEZA,
  esDe,
  hora5,
  mesInfo,
  op,
  type Evento,
  type Pieza,
} from "@/lib/marketing-opciones";

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** Marketing · Calendario de contenido del mes, con metas, pilares y eventos de todas las áreas. */
export default async function CalendarioPage({ searchParams }: { searchParams: Promise<{ mes?: string; pilar?: string }> }) {
  const { mes: mesParam, pilar } = await searchParams;
  const { supabase, jefe } = await obtenerMarketing();
  const dia = hoy();
  const mes = mesParam && /^\d{4}-\d{2}$/.test(mesParam) ? mesParam : dia.slice(0, 7);
  const m = mesInfo(mes);
  const filtro = pilar && esDe(PILARES, pilar) ? pilar : null;

  const [{ data: pzData }, { data: evData }, { data: sinFechaData }] = await Promise.all([
    supabase.from("mkt_piezas").select(SELECT_PIEZA).gte("fecha", m.inicio).lte("fecha", m.fin).order("hora", { nullsFirst: true }),
    supabase.from("eventos").select(SELECT_EVENTO).lte("fecha", m.fin).or(`fecha.gte.${m.inicio},fecha_fin.gte.${m.inicio}`).order("fecha"),
    supabase.from("mkt_piezas").select(SELECT_PIEZA).is("fecha", null).neq("estado", "publicado").order("creado_en"),
  ]);
  const todas = (pzData ?? []) as unknown as Pieza[];
  const piezas = filtro ? todas.filter((p) => p.pilar === filtro) : todas;
  const eventos = (evData ?? []) as unknown as Evento[];
  const sinFecha = (sinFechaData ?? []) as unknown as Pieza[];

  const delFormato = (f: string) => todas.filter((p) => p.formato === f);
  // Gráfica, carrusel y post cuentan para la meta de gráficas.
  const graficas = todas.filter((p) => FORMATOS_GRAFICOS.includes(p.formato));
  const publicadas = (l: Pieza[]) => l.filter((p) => p.estado === "publicado").length;
  const conMeta = mes >= INICIO_METAS;
  const porPilar = PILARES.map((p) => ({ ...p, n: todas.filter((x) => x.pilar === p.valor).length }));
  const totalPilar = Math.max(1, todas.length);

  const celdas = Array.from({ length: Math.ceil((m.primerDia + m.dias) / 7) * 7 }, (_, i) => i - m.primerDia + 1);
  const fechaDe = (d: number) => `${mes}-${String(d).padStart(2, "0")}`;
  const enDia = (d: number) => piezas.filter((p) => p.fecha === fechaDe(d));
  const eventosEnDia = (d: number) => eventos.filter((e) => e.fecha <= fechaDe(d) && (e.fecha_fin ?? e.fecha) >= fechaDe(d));
  const sinContenido = eventos.filter((e) => e.fecha >= dia && !todas.some((p) => p.evento_id === e.id));
  const enlace = (q: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const mesQ = q.mes ?? mes;
    if (mesQ) u.set("mes", mesQ);
    const pq = "pilar" in q ? q.pilar : filtro;
    if (pq) u.set("pilar", pq);
    return `/marketing?${u}`;
  };

  return (
    <>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Meta titulo="Gráficas, carruseles y posts" planificadas={graficas.length} hechas={publicadas(graficas)} meta={conMeta ? META_MES.grafica : undefined} />
        <Meta titulo="Videos cortos" planificadas={delFormato("video_corto").length} hechas={publicadas(delFormato("video_corto"))} meta={conMeta ? META_MES.video_corto : undefined} />
        <Meta titulo="Videos largos" planificadas={delFormato("video_largo").length} hechas={publicadas(delFormato("video_largo"))} />
        <div className="rounded-2xl bg-white p-4 ring-1 ring-linea">
          <p className="text-xs font-semibold uppercase tracking-wide text-gris">Pilares del mes</p>
          <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-[#eceef4]">
            {porPilar.map((p) => p.n > 0 && <span key={p.valor} className={p.punto} style={{ width: `${(p.n / totalPilar) * 100}%` }} title={`${p.texto}: ${p.n}`} />)}
          </div>
          <ul className="mt-2 grid grid-cols-2 gap-x-2 text-[11px] text-gris">
            {porPilar.map((p) => (
              <li key={p.valor} className="flex items-center gap-1.5">
                <span aria-hidden className={`size-2 rounded-full ${p.punto}`} />
                {p.texto} <strong className="text-noche">{p.n}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {!conMeta && <p className="-mt-3 mb-5 text-xs text-gris">La meta de 12 gráficas y 12 videos cortos por mes empieza en enero de 2027.</p>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={enlace({ mes: m.anterior })} className="rounded-full bg-white px-3 py-1.5 text-sm font-bold text-noche ring-1 ring-linea hover:bg-fondo" aria-label="Mes anterior">‹</Link>
          <h2 className="titulo-astra min-w-44 text-center text-lg">{m.nombre}</h2>
          <Link href={enlace({ mes: m.siguiente })} className="rounded-full bg-white px-3 py-1.5 text-sm font-bold text-noche ring-1 ring-linea hover:bg-fondo" aria-label="Mes siguiente">›</Link>
          {mes !== dia.slice(0, 7) && <Link href={enlace({ mes: dia.slice(0, 7) })} className="text-xs font-semibold text-violet-700 hover:underline">Hoy</Link>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href={enlace({ pilar: null })} className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${!filtro ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}>Todos</Link>
          {PILARES.map((p) => (
            <Link key={p.valor} href={enlace({ pilar: filtro === p.valor ? null : p.valor })} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${filtro === p.valor ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}>
              <span aria-hidden className={`size-2 rounded-full ${p.punto}`} />
              {p.texto}
            </Link>
          ))}
          {jefe && <Link href={`/marketing/piezas/nueva${mes > dia.slice(0, 7) ? `?fecha=${m.inicio}` : ""}`} className={`${botonMkt} ml-1 !px-4 !py-1.5 text-xs`}>+ Publicación</Link>}
        </div>
      </div>

      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="min-w-[760px] overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
          <div className="grid grid-cols-7 bg-noche text-center text-xs font-semibold uppercase tracking-wider text-white">
            {DIAS.map((d) => <span key={d} className="py-2">{d}</span>)}
          </div>
          <div className="grid grid-cols-7">
            {celdas.map((d, i) => {
              const valido = d >= 1 && d <= m.dias;
              const esHoy = valido && fechaDe(d) === dia;
              return (
                <div key={i} className={`min-h-28 border-t border-l border-linea p-1.5 first:border-l-0 [&:nth-child(7n+1)]:border-l-0 ${valido ? "" : "bg-fondo"}`}>
                  {valido && (
                    <>
                      <div className="flex items-center justify-between">
                        <span className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold ${esHoy ? "bg-violet-600 text-white" : "text-gris"}`}>{d}</span>
                        {jefe && <Link href={`/marketing/piezas/nueva?fecha=${fechaDe(d)}`} className="text-xs font-bold text-slate-300 hover:text-violet-600" title="Agregar publicación este día">+</Link>}
                      </div>
                      {eventosEnDia(d).map((e) => (
                        <Link key={e.id} href="/marketing/eventos" className="mt-1 block truncate rounded-md border border-dashed border-violet-400 bg-violet-50 px-1.5 py-0.5 text-[11px] font-semibold text-violet-800" title={`${e.titulo} · ${e.area?.nombre ?? ""}`}>
                          ★ {e.titulo}
                        </Link>
                      ))}
                      {enDia(d).map((p) => {
                        const pil = op(PILARES, p.pilar);
                        return (
                          <Link key={p.id} href={`/marketing/piezas/${p.id}`} className={`mt-1 block rounded-md px-1.5 py-0.5 text-[11px] leading-snug ${pil.chip} ${p.estado === "publicado" ? "opacity-60" : ""}`} title={`${p.titulo} · ${op(ESTADOS_PIEZA, p.estado).texto}`}>
                            <span className="block truncate font-semibold">{p.estado === "publicado" ? "✓ " : ""}{p.titulo}</span>
                            <span className="block truncate opacity-80">{textoFormato(p.formato)}{p.redes.length ? ` · ${redesCortas(p.redes)}` : ""}{p.hora ? ` · ${hora5(p.hora)}` : ""}</span>
                          </Link>
                        );
                      })}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Tarjeta>
          <SeccionMkt>Eventos que aún no tienen contenido</SeccionMkt>
          {sinContenido.length === 0 && <p className="text-sm text-gris">Todos los eventos próximos de este mes tienen al menos una publicación.</p>}
          <ul className="divide-y divide-linea">
            {sinContenido.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-noche">{e.titulo}</p>
                  <p className="text-xs text-gris">{fecha(e.fecha)} · {e.area?.nombre}</p>
                </div>
                {jefe && <Link href={`/marketing/piezas/nueva?evento=${e.id}&fecha=${e.fecha}`} className="shrink-0 text-xs font-semibold text-violet-700 hover:underline">+ Publicación</Link>}
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Tarjeta>
          <SeccionMkt>Ideas y publicaciones sin fecha</SeccionMkt>
          {sinFecha.length === 0 && <p className="text-sm text-gris">Todo tiene fecha en el calendario.</p>}
          <ul className="divide-y divide-linea">
            {sinFecha.map((p) => (
              <li key={p.id}>
                <Link href={`/marketing/piezas/${p.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-fondo">
                  <span className="min-w-0 truncate text-sm font-semibold text-noche">{p.titulo}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <ChipPilar pilar={p.pilar} />
                    <Chip clase={op(ESTADOS_PIEZA, p.estado).clase}>{op(ESTADOS_PIEZA, p.estado).texto}</Chip>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </div>
    </>
  );
}
