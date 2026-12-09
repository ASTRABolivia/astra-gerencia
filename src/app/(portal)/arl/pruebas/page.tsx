import Link from "next/link";
import { personasDeArl } from "@/components/arl/campos-proyecto";
import { Cifra, Etiqueta, SeccionArl } from "@/components/arl/ui";
import { Participantes } from "@/components/participantes";
import { ResponsableYParticipantes } from "@/components/responsable-y-participantes";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta, campo, etiqueta } from "@/components/ui";
import { borrarPrueba, editarEquipoPrueba, registrarPrueba } from "@/lib/acciones/arl";
import { RESULTADOS, SELECT_PRUEBA, TIPOS_PRUEBA, obtenerArl, opcion, type Prueba } from "@/lib/arl";
import { fecha, hoy, nombreDe } from "@/lib/formato";

const metros = (m: number | null) => (m == null ? "—" : `${Number(m).toLocaleString("es-BO")} m`);

/** ARL · Bitácora de pruebas de motor y lanzamientos. */
export default async function BitacoraPage({ searchParams }: { searchParams: Promise<{ proyecto?: string; tipo?: string }> }) {
  const { proyecto, tipo } = await searchParams;
  const { supabase, perfil, jefe, arl } = await obtenerArl();

  let consulta = supabase.from("arl_pruebas").select(SELECT_PRUEBA).order("fecha", { ascending: false }).order("creado_en", { ascending: false });
  if (proyecto && /^[0-9a-f-]{36}$/i.test(proyecto)) consulta = consulta.eq("proyecto_id", proyecto);
  if (tipo && TIPOS_PRUEBA.some((t) => t.valor === tipo)) consulta = consulta.eq("tipo", tipo);

  const [{ data }, { data: proyectos }, personas] = await Promise.all([
    consulta,
    supabase.from("arl_proyectos").select("id, nombre").order("nombre"),
    personasDeArl(supabase, arl.id),
  ]);
  const pruebas = (data ?? []) as unknown as Prueba[];
  const exitos = pruebas.filter((p) => p.resultado === "exito").length;
  const conAltura = pruebas.filter((p) => p.altura_m != null);
  const record = conAltura.sort((a, b) => Number(b.altura_m) - Number(a.altura_m))[0];
  const filtroProyecto = (proyectos ?? []).find((p) => p.id === proyecto);
  const enlace = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ proyecto, tipo, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `/arl/pruebas${q.size ? `?${q}` : ""}`;
  };

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra valor={pruebas.length} texto={filtroProyecto ? "Pruebas del proyecto" : "Pruebas registradas"} />
        <Cifra valor={pruebas.length ? `${Math.round((exitos / pruebas.length) * 100)}%` : "—"} texto="Con éxito" />
        <Cifra valor={pruebas.filter((p) => p.tipo === "lanzamiento").length} texto="Lanzamientos" />
        <Cifra valor={record ? metros(record.altura_m) : "—"} texto={record ? `Altura récord · ${record.titulo}` : "Altura récord"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <div className="mb-4 flex flex-wrap gap-2">
            <Link href={enlace({ tipo: undefined })} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ${!tipo ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}>
              Todas
            </Link>
            {TIPOS_PRUEBA.map((t) => (
              <Link key={t.valor} href={enlace({ tipo: t.valor })} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ${tipo === t.valor ? "bg-noche text-white ring-noche" : "bg-white text-noche ring-linea hover:bg-fondo"}`}>
                {t.texto}
              </Link>
            ))}
          </div>
          {filtroProyecto && (
            <p className="mb-4 text-sm text-gris">
              Mostrando pruebas de <strong className="text-noche">{filtroProyecto.nombre}</strong> ·{" "}
              <Link href={enlace({ proyecto: undefined })} className="font-semibold text-arl hover:underline">ver todas</Link>
            </p>
          )}

          {pruebas.length === 0 && (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-gris">
              Aún no hay pruebas registradas. Registra la primera con el formulario.
            </p>
          )}
          <ol className="space-y-3">
            {pruebas.map((b) => {
              const r = opcion(RESULTADOS, b.resultado);
              const puedeBorrar = jefe || b.registrado_por === perfil.id;
              return (
                <li key={b.id} className="relative overflow-hidden rounded-2xl bg-white p-5 ring-1 ring-linea">
                  <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${b.resultado === "exito" ? "bg-emerald-600" : b.resultado === "falla" ? "bg-arl" : "bg-[#d9a441]"}`} />
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-arl">
                        {opcion(TIPOS_PRUEBA, b.tipo).texto} · {fecha(b.fecha)}
                      </p>
                      <p className="mt-1 text-lg font-bold leading-snug text-noche">{b.titulo}</p>
                    </div>
                    <Etiqueta clase={r.clase}>{r.texto}</Etiqueta>
                  </div>
                  <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    {b.proyecto && (
                      <div className="flex gap-1.5">
                        <dt className="text-gris">Proyecto:</dt>
                        <dd><Link href={`/arl/proyectos/${b.proyecto.id}`} className="font-medium text-noche hover:text-arl">{b.proyecto.nombre}</Link></dd>
                      </div>
                    )}
                    {b.lugar && (
                      <div className="flex gap-1.5"><dt className="text-gris">Lugar:</dt><dd className="font-medium text-noche">{b.lugar}</dd></div>
                    )}
                    {b.altura_m != null && (
                      <div className="flex gap-1.5"><dt className="text-gris">Altura máx.:</dt><dd className="font-medium text-noche">{metros(b.altura_m)}</dd></div>
                    )}
                  </dl>
                  {b.observaciones && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-fondo px-3.5 py-2.5 text-sm text-noche">{b.observaciones}</p>}
                  {(b.responsable || !!b.participantes?.length) && (
                    <div className="mt-3 text-sm text-noche">
                      <Participantes responsable={b.responsable} participantes={b.participantes} />
                    </div>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-3 text-xs text-gris">
                    <span>Registró {nombreDe(b.autor)}</span>
                    {puedeBorrar && (
                      <BotonConfirmar accion={borrarPrueba.bind(null, b.id)} pregunta={`¿Borrar "${b.titulo}" de la bitácora?`} variante="secundario">
                        Borrar
                      </BotonConfirmar>
                    )}
                  </div>
                  {puedeBorrar && (
                    <details className="mt-3 border-t border-linea pt-3">
                      <summary className="cursor-pointer text-xs font-semibold text-noche">Cambiar responsable y equipo</summary>
                      <Formulario accion={editarEquipoPrueba.bind(null, b.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                        <ResponsableYParticipantes
                          idCampo={`responsable-${b.id}`}
                          personas={personas}
                          responsableInicial={b.responsable_id ?? ""}
                          participantesIniciales={b.participantes ?? []}
                        />
                        <div className="sm:col-span-2"><Boton variante="secundario" className="text-xs">Guardar equipo</Boton></div>
                      </Formulario>
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div id="registrar" className="scroll-mt-6">
          <Tarjeta className="lg:sticky lg:top-6">
            <SeccionArl>Registrar prueba</SeccionArl>
            <Formulario accion={registrarPrueba} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className={etiqueta}>
                  Tipo
                  <select name="tipo" defaultValue="lanzamiento" className={campo}>
                    {TIPOS_PRUEBA.map((t) => (
                      <option key={t.valor} value={t.valor}>{t.texto}</option>
                    ))}
                  </select>
                </label>
                <label className={etiqueta}>
                  Fecha
                  <input name="fecha" type="date" required defaultValue={hoy()} className={campo} />
                </label>
              </div>
              <label className={etiqueta}>
                Nombre de la prueba
                <input name="titulo" required maxLength={160} className={campo} placeholder="Ej.: Lanzamiento Illari II · vuelo 1" />
              </label>
              <label className={etiqueta}>
                Proyecto
                <select name="proyecto_id" defaultValue={filtroProyecto?.id ?? ""} className={campo}>
                  <option value="">Sin proyecto</option>
                  {(proyectos ?? []).map((p) => (
                    <option key={p.id} value={p.id}>{p.nombre}</option>
                  ))}
                </select>
              </label>
              <div className="space-y-4">
                <ResponsableYParticipantes idCampo="responsable-nueva" personas={personas} responsableInicial={perfil.id} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className={etiqueta}>
                  Lugar
                  <input name="lugar" maxLength={120} className={campo} placeholder="Ej.: Cochabamba" />
                </label>
                <label className={etiqueta}>
                  Altura máx. (m)
                  <input name="altura_m" type="number" min={0} step="0.1" inputMode="decimal" className={campo} placeholder="Opcional" />
                </label>
              </div>
              <fieldset>
                <legend className={etiqueta}>Resultado</legend>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {RESULTADOS.map((r) => (
                    <label key={r.valor} className="cursor-pointer">
                      <input type="radio" name="resultado" value={r.valor} required defaultChecked={r.valor === "exito"} className="peer sr-only" />
                      <span className="block rounded-xl bg-white px-2 py-2 text-center text-sm font-semibold text-gris ring-1 ring-linea transition peer-checked:bg-noche peer-checked:text-white peer-checked:ring-noche peer-focus-visible:ring-2 peer-focus-visible:ring-arl">
                        {r.texto}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className={etiqueta}>
                Observaciones
                <textarea name="observaciones" rows={3} className={campo} placeholder="Qué pasó, qué se aprendió, qué mejorar…" />
              </label>
              <Boton className="w-full !bg-arl hover:!bg-arl-oscuro">Guardar en la bitácora</Boton>
            </Formulario>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
