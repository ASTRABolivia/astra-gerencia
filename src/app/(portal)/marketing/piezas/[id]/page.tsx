import Link from "next/link";
import { notFound } from "next/navigation";
import { Boton, BotonAccion, BotonConfirmar, Formulario } from "@/components/formulario";
import { CamposPieza } from "@/components/marketing/campos-pieza";
import { SubirReferencias } from "@/components/marketing/subir-referencias";
import { Chip, ChipPilar, SeccionMkt, textoFormato } from "@/components/marketing/ui";
import { Avatar, Tarjeta, campo, etiqueta } from "@/components/ui";
import { borrarPieza, editarPieza, marcarPiezaRecibida, moverPieza, publicarPieza, quitarReferencia, revisarPieza } from "@/lib/acciones/marketing";
import { carpetaPieza } from "@/lib/drive-marketing";
import { googleConfigurado, leerConexion } from "@/lib/google";
import { diaBolivia, fecha, fechaHora, hoy, nombreDe } from "@/lib/formato";
import { cuentasColaborativas, equipoMarketing, obtenerMarketing } from "@/lib/marketing";
import {
  ESTADOS_PIEZA,
  MOMENTOS,
  PROMOCIONA,
  REDES,
  SELECT_EVENTO,
  SELECT_PIEZA,
  hora5,
  listaCuentas,
  op,
  type ArchivoPieza,
  type Evento,
  type Pieza,
} from "@/lib/marketing-opciones";

const pesoArchivo = (b: number | null) =>
  b == null ? "" : b < 1024 ** 2 ? `${Math.max(1, Math.round(b / 1024))} KB` : b < 1024 ** 3 ? `${(b / 1024 ** 2).toFixed(1)} MB` : `${(b / 1024 ** 3).toFixed(2)} GB`;
const iconoArchivo = (tipo: string | null) =>
  tipo?.startsWith("image/") ? "🖼" : tipo?.startsWith("video/") ? "🎬" : tipo?.startsWith("audio/") ? "🎵" : tipo?.includes("pdf") ? "📕" : "📄";

const PASOS = ["idea", "produccion", "revision", "aprobado", "programado", "publicado"] as const;

/** Marketing · Detalle de una publicación: flujo, visto bueno y publicación. */
export default async function PiezaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, perfil, jefe, gestor, marketing } = await obtenerMarketing();
  const { data } = await supabase.from("mkt_piezas").select(SELECT_PIEZA).eq("id", id).maybeSingle();
  if (!data) notFound();
  const p = data as unknown as Pieza;
  const [equipo, { data: campanas }, { data: eventos }, { data: aprobador }, { data: archivosData }, { data: tareaData }, carpeta, conexion, cuentas] = await Promise.all([
    jefe ? equipoMarketing(supabase, marketing.id) : Promise.resolve([]),
    jefe ? supabase.from("iniciativas").select("id, nombre").eq("area_id", marketing.id).order("nombre") : Promise.resolve({ data: [] }),
    jefe ? supabase.from("eventos").select(SELECT_EVENTO).gte("fecha", hoy().slice(0, 8) + "01").order("fecha") : Promise.resolve({ data: [] }),
    p.aprobado_en ? supabase.from("mkt_piezas").select("aprobador:perfiles!mkt_piezas_aprobado_por_fkey(id, nombre, email)").eq("id", id).single() : Promise.resolve({ data: null }),
    supabase.from("mkt_pieza_archivos").select("*, persona:perfiles(id, nombre, email)").eq("pieza_id", id).order("subido_en"),
    supabase.from("tareas").select("id, recibidos:tarea_recibidos(perfil_id, recibido_en)").eq("pieza_id", id).maybeSingle(),
    carpetaPieza(id),
    googleConfigurado() ? leerConexion() : Promise.resolve(null),
    jefe ? cuentasColaborativas(supabase) : Promise.resolve([]),
  ]);
  const archivos = (archivosData ?? []) as unknown as (ArchivoPieza & { persona: { id: string; nombre: string; email: string } | null })[];
  const tarea = tareaData as unknown as { id: string; recibidos: { perfil_id: string; recibido_en: string }[] } | null;
  const recibida = tarea?.recibidos.find((r) => r.perfil_id === p.responsable_id);
  const listaEventos = (eventos ?? []) as unknown as Evento[];
  if (p.evento && !listaEventos.some((e) => e.id === p.evento_id)) listaEventos.unshift(p.evento as unknown as Evento);

  const esResp = p.responsable_id === perfil.id;
  const puedeSubir = jefe || esResp;
  const entregaTarde = p.fecha_entrega && p.fecha_entrega < hoy() && ["idea", "produccion", "cambios"].includes(p.estado);
  const estado = op(ESTADOS_PIEZA, p.estado);
  const paso = PASOS.indexOf(p.estado === "cambios" ? "produccion" : p.estado);
  const puedeAvanzar = (jefe || esResp) && ["idea", "produccion", "cambios"].includes(p.estado);
  const puedePublicar = (jefe || esResp || gestor) && ["aprobado", "programado"].includes(p.estado);
  const aprobo = (aprobador as unknown as { aprobador: { nombre: string; email: string } | null } | null)?.aprobador;

  return (
    <>
      <Link href="/marketing/produccion" className="text-sm font-semibold text-violet-700 hover:underline">← Producción</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-violet-700">
            {textoFormato(p.formato)}
            {p.campana && <span className="normal-case text-gris">· Campaña: {p.campana.nombre}</span>}
          </p>
          <h1 className="titulo-astra mt-1 text-2xl sm:text-3xl">{p.titulo}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <Chip clase={estado.clase}>{estado.texto}</Chip>
            <ChipPilar pilar={p.pilar} />
            {p.ratios?.map((r) => <Chip key={r} clase="bg-violet-100 text-violet-800">{r}</Chip>)}
            {p.redes.map((r) => <Chip key={r}>{op(REDES, r).texto}</Chip>)}
          </p>
        </div>
      </div>

      {/* Flujo */}
      <ol className="mb-6 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {PASOS.map((s, i) => (
          <li key={s} className={`rounded-xl px-3 py-2 text-xs font-semibold ring-1 ${i < paso ? "bg-noche text-white ring-noche" : i === paso ? "bg-violet-600 text-white ring-violet-600" : "bg-white text-gris ring-linea"}`}>
            {i < paso ? "✓ " : `${i + 1}. `}
            {s === "revision" ? (jefe ? "Tu visto bueno" : "Visto bueno") : op(ESTADOS_PIEZA, s).texto}
          </li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {p.estado === "cambios" && p.nota_revision && (
            <div className="rounded-2xl bg-amber-50 p-5 ring-1 ring-amber-200">
              <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Cambios pedidos</p>
              <p className="mt-1 whitespace-pre-line text-sm text-amber-900">{p.nota_revision}</p>
            </div>
          )}

          {/* Visto bueno (solo jefe / admin) */}
          {jefe && p.estado === "revision" && (
            <Tarjeta className="!ring-2 !ring-violet-400">
              <SeccionMkt>Tu visto bueno</SeccionMkt>
              <Formulario accion={revisarPieza.bind(null, p.id)} className="space-y-3">
                <label className="block">
                  <span className={etiqueta}>Comentario (obligatorio si pides cambios)</span>
                  <textarea name="nota" rows={3} className={campo} placeholder="Qué ajustar: texto, colores, duración…" />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button name="decision" value="aprobado" className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">✓ Aprobar</button>
                  <button name="decision" value="cambios" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-noche ring-1 ring-linea hover:bg-fondo">Pedir cambios</button>
                </div>
              </Formulario>
            </Tarjeta>
          )}

          {esResp && tarea && !recibida && (
            <Tarjeta className="!ring-2 !ring-amber-300">
              <SeccionMkt>¿La recibiste?</SeccionMkt>
              <p className="mb-3 text-sm text-gris">Confirma que viste esta publicación: se le avisa a quien te la asignó.</p>
              <BotonAccion accion={marcarPiezaRecibida.bind(null, p.id)}>✓ Marcar como recibida</BotonAccion>
            </Tarjeta>
          )}

          {puedeAvanzar && (
            <Tarjeta>
              <SeccionMkt>{p.estado === "cambios" ? "Corrige y vuelve a enviar" : "¿Lista?"}</SeccionMkt>
              <p className="mb-3 text-sm text-gris">Cuando termines, envíala al visto bueno. {jefe ? "" : "Te avisaremos por correo cuando la revisen."}</p>
              <div className="flex flex-wrap gap-2">
                {p.estado === "idea" && <BotonAccion accion={moverPieza.bind(null, p.id, "produccion")} variante="secundario">Empezar producción</BotonAccion>}
                <BotonAccion accion={moverPieza.bind(null, p.id, "revision")}>Enviar a visto bueno</BotonAccion>
              </div>
            </Tarjeta>
          )}
          {!jefe && p.estado === "revision" && (
            <p className="rounded-2xl bg-violet-50 p-5 text-sm text-violet-900 ring-1 ring-violet-200">Enviada para visto bueno. Te avisaremos por correo cuando la revisen.</p>
          )}

          {puedePublicar && (
            <Tarjeta>
              <SeccionMkt>Programar o publicar</SeccionMkt>
              <Formulario accion={publicarPieza.bind(null, p.id)} className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className={etiqueta}>Hora</span>
                  <input type="time" name="hora" defaultValue={hora5(p.hora)} className={campo} />
                </label>
                <label className="block">
                  <span className={etiqueta}>Link (al publicar)</span>
                  <input name="link" type="url" defaultValue={p.link ?? ""} placeholder="https://instagram.com/p/…" className={campo} />
                </label>
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  {p.estado === "aprobado" && <button name="estado" value="programado" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-noche ring-1 ring-linea hover:bg-fondo">Marcar programada</button>}
                  <button name="estado" value="publicado" className="rounded-full bg-noche px-5 py-2.5 text-sm font-semibold text-white hover:bg-noche/90">Marcar publicada</button>
                </div>
              </Formulario>
            </Tarjeta>
          )}

          <Tarjeta>
            <SeccionMkt>Texto / brief</SeccionMkt>
            <p className="whitespace-pre-line text-sm text-noche">{p.copy || <span className="text-gris">Sin texto todavía.</span>}</p>
          </Tarjeta>

          <Tarjeta>
            <SeccionMkt accion={carpeta && <a href={carpeta} target="_blank" rel="noreferrer" className="text-xs font-semibold text-violet-700 hover:underline">Abrir carpeta en Drive ↗</a>}>
              Referencias
            </SeccionMkt>
            {p.referencia_link && (
              <div className="mb-4 rounded-xl bg-fondo p-3 ring-1 ring-linea">
                <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Publicación de referencia</p>
                <a href={p.referencia_link} target="_blank" rel="noreferrer" className="mt-1 block truncate text-sm font-medium text-noche hover:underline">{p.referencia_link} ↗</a>
              </div>
            )}
            {archivos.length > 0 ? (
              <ul className="mb-4 grid gap-2 sm:grid-cols-2">
                {archivos.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl bg-white p-2.5 ring-1 ring-linea">
                    <a href={a.url} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-center gap-3">
                      {a.tipo?.startsWith("image/") ? (
                        // Miniatura de Drive (la carpeta se comparte con el enlace).
                        <img src={`https://drive.google.com/thumbnail?id=${a.drive_id}&sz=w160`} alt="" className="size-12 shrink-0 rounded-lg bg-fondo object-cover" />
                      ) : (
                        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-violet-50 text-xl">{iconoArchivo(a.tipo)}</span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-noche hover:underline">{a.nombre}</span>
                        <span className="block truncate text-[11px] text-gris">{[pesoArchivo(a.tamano), a.persona ? nombreDe(a.persona).split(" ")[0] : null, fecha(diaBolivia(a.subido_en))].filter(Boolean).join(" · ")}</span>
                      </span>
                    </a>
                    {(jefe || a.subido_por === perfil.id) && (
                      <BotonConfirmar accion={quitarReferencia.bind(null, a.id)} pregunta={`¿Quitar “${a.nombre}”? En Drive queda en la papelera.`}>✕</BotonConfirmar>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              !p.referencia_link && <p className="mb-4 text-sm text-gris">Todavía no hay referencias.</p>
            )}
            {puedeSubir &&
              (conexion ? (
                <SubirReferencias piezaId={p.id} />
              ) : (
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
                  Para subir archivos, el admin tiene que conectar Google Drive (Equipo → Google Drive y Sheets).
                </p>
              ))}
            {carpeta && <p className="mt-3 text-xs text-gris">En la carpeta de Drive también está el Word “Detalles” con los datos de la publicación; se actualiza solo.</p>}
          </Tarjeta>

          {jefe && (
            <details className="rounded-2xl bg-white p-5 ring-1 ring-linea">
              <summary className="cursor-pointer text-sm font-semibold text-noche">Editar datos de la publicación</summary>
              <Formulario accion={editarPieza.bind(null, p.id)} className="mt-4 space-y-4">
                <CamposPieza p={p} equipo={equipo} campanas={campanas ?? []} eventos={listaEventos} cuentas={cuentas} />
                <Boton>Guardar cambios</Boton>
              </Formulario>
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-linea pt-4">
                {p.estado !== "idea" && <BotonAccion accion={moverPieza.bind(null, p.id, "idea")} variante="secundario">Volver a idea</BotonAccion>}
                <BotonConfirmar accion={borrarPieza.bind(null, p.id)} pregunta={`¿Borrar “${p.titulo}”?`}>Borrar publicación</BotonConfirmar>
              </div>
            </details>
          )}
        </div>

        <Tarjeta>
          <SeccionMkt>Datos</SeccionMkt>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Responsable</dt>
              <dd className="mt-1 flex items-center gap-2 text-noche"><Avatar persona={p.responsable ?? null} />{p.responsable ? nombreDe(p.responsable) : "Sin asignar"}</dd>
            </div>
            {p.responsable && (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Recibida</dt>
                <dd className="mt-1 text-noche">{recibida ? `✓ ${fechaHora(recibida.recibido_en)}` : <span className="text-amber-700">Sin confirmar todavía</span>}</dd>
              </div>
            )}
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Fecha de entrega</dt>
              <dd className={`mt-1 ${entregaTarde ? "font-semibold text-rojo" : "text-noche"}`}>
                {p.fecha_entrega ? fecha(p.fecha_entrega) : "Sin fecha"}
                {entregaTarde && " · atrasada"}
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Sale el</dt>
                <dd className="mt-1 text-noche">{p.fecha ? fecha(p.fecha) : "Sin fecha"}{p.hora && ` · ${hora5(p.hora)}`}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Promociona</dt>
                <dd className="mt-1 text-noche">{p.promociona ? op(PROMOCIONA, p.promociona).texto : "—"}{p.aliado && ` · ${p.aliado}`}</dd>
              </div>
            </div>
            {p.ratios?.length > 0 && (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Proporción</dt>
                <dd className="mt-1 text-noche">{p.ratios.join(" · ")}</dd>
              </div>
            )}
            {p.colaboracion && (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Cuenta colaborativa</dt>
                <dd className="mt-1 font-medium text-noche">{p.colaboracion}</dd>
              </div>
            )}
            {p.etiquetas && (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Cuentas etiquetadas</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">{listaCuentas(p.etiquetas).map((c) => <Chip key={c}>{c}</Chip>)}</dd>
              </div>
            )}
            {p.evento && (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Evento</dt>
                <dd className="mt-1 text-noche">{p.evento.titulo} · {fecha(p.evento.fecha)}{p.momento && <span className="text-gris"> · {op(MOMENTOS, p.momento).texto}</span>}</dd>
              </div>
            )}
            {p.campana && (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Campaña</dt>
                <dd className="mt-1"><Link href="/marketing/campanas" className="text-noche hover:underline">{p.campana.nombre}</Link></dd>
              </div>
            )}
            {p.video_id && (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Origen</dt>
                <dd className="mt-1 text-noche">Reel de una sesión de grabación</dd>
              </div>
            )}
            {aprobo && p.aprobado_en && (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Visto bueno</dt>
                <dd className="mt-1 text-noche">{nombreDe(aprobo)} · {fechaHora(p.aprobado_en)}</dd>
              </div>
            )}
            {p.link && (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Link</dt>
                <dd className="mt-1 truncate"><a href={p.link} target="_blank" rel="noreferrer" className="text-violet-700 hover:underline">{p.link}</a></dd>
              </div>
            )}
          </dl>
        </Tarjeta>
      </div>
    </>
  );
}
