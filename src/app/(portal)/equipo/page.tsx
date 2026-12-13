import { Boton, BotonAccion, BotonConfirmar, Formulario } from "@/components/formulario";
import { Avatar, Tarjeta, Titulo, campo, etiqueta } from "@/components/ui";
import { desconectarGoogle, respaldarAhora } from "@/lib/acciones/google";
import { agregarPersona, cambiarAcceso, cambiarAjustes, editarPersona, restablecerClave } from "@/lib/acciones/equipo";
import { ROLES_AREA, fechaHora, nombreDe } from "@/lib/formato";
import { DOMINIO_GOOGLE, estadoGoogle, googleConfigurado } from "@/lib/google";
import { exigirAdmin } from "@/lib/sesion";
import { MAX_AREAS, SELECT_MIEMBROS, type Area, type Perfil } from "@/lib/tipos";

/** Tipo de cuenta y hasta 2 áreas, cada una con su rol (jefe o miembro). */
function CamposRol({ persona, areas }: { persona?: Perfil; areas: Pick<Area, "id" | "nombre">[] }) {
  return (
    <div className="space-y-3 sm:col-span-2">
      <label className={etiqueta}>
        Tipo de cuenta
        <select name="rol" defaultValue={persona?.rol === "admin" ? "admin" : "miembro"} className={campo}>
          <option value="miembro">Integrante (ve las áreas que se le asignen)</option>
          <option value="admin">Administrador (ve y gestiona todo)</option>
        </select>
      </label>
      {Array.from({ length: MAX_AREAS }, (_, i) => {
        const actual = persona?.areas[i];
        return (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_120px] gap-2">
            <label className={etiqueta}>
              Área {i + 1}
              {i > 0 && <span className="font-normal text-gris"> (opcional)</span>}
              <select name={`area${i + 1}`} defaultValue={actual?.area_id ?? ""} className={campo}>
                <option value="">{i === 0 ? "Sin área" : "Ninguna"}</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>{a.nombre}</option>
                ))}
              </select>
            </label>
            <label className={etiqueta}>
              Rol
              <select name={`rol${i + 1}`} defaultValue={actual?.rol_area ?? "miembro"} className={campo}>
                {ROLES_AREA.map((r) => (
                  <option key={r.valor} value={r.valor}>{r.texto}</option>
                ))}
              </select>
            </label>
          </div>
        );
      })}
    </div>
  );
}

export default async function EquipoPage({ searchParams }: { searchParams: Promise<{ google?: string; detalle?: string }> }) {
  const aviso = await searchParams;
  const { supabase, perfil: yo } = await exigirAdmin();
  const [{ data: personasData }, { data: areasData }, { data: ajustes }] = await Promise.all([
    supabase.from("perfiles").select(`*, areas:miembros_area(${SELECT_MIEMBROS})`).order("activo", { ascending: false }).order("nombre"),
    supabase.from("areas").select("id, nombre").order("nombre"),
    supabase.from("ajustes").select("miembros_pueden_crear_areas").eq("id", 1).maybeSingle(),
  ]);
  const google = await estadoGoogle();
  const personas = (personasData ?? []) as unknown as Perfil[];
  const areas = (areasData ?? []) as Pick<Area, "id" | "nombre">[];

  return (
    <>
      <Titulo subtitulo="Quién tiene acceso al portal y con qué rol">Equipo</Titulo>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
          <ul className="divide-y divide-linea">
            {personas.map((p) => (
              <li key={p.id} className={`px-5 py-4 ${p.activo ? "" : "bg-fondo opacity-70"}`}>
                <details>
                  <summary className="flex cursor-pointer list-none items-center gap-3">
                    <Avatar persona={p} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-noche">
                        {nombreDe(p)} {p.id === yo.id && <span className="text-xs font-normal text-gris">(tú)</span>}
                      </p>
                      <p className="truncate text-xs text-gris">{p.email}</p>
                    </div>
                    <div className="hidden max-w-[45%] text-right text-xs sm:block">
                      {p.rol === "admin" ? (
                        <p className="font-medium text-noche">Administrador</p>
                      ) : p.areas.length === 0 ? (
                        <p className="text-gris">Sin área</p>
                      ) : (
                        p.areas.map((a) => (
                          <p key={a.area_id} className="truncate">
                            <span className="font-medium text-noche">{a.rol_area === "jefe" ? "Jefe" : "Miembro"}</span>{" "}
                            <span className="text-rojo">· {a.area?.nombre}</span>
                          </p>
                        ))
                      )}
                    </div>
                    {!p.activo && <span className="rounded-full bg-[#eef0f5] px-2.5 py-0.5 text-xs font-medium text-gris">Sin acceso</span>}
                    {p.activo && p.debe_cambiar_clave && (
                      <span className="rounded-full bg-[#fbf0d9] px-2.5 py-0.5 text-xs font-medium text-[#7a5410]">Aún no entra</span>
                    )}
                  </summary>
                  <div className="mt-4 rounded-2xl bg-fondo p-5">
                    <Formulario accion={editarPersona.bind(null, p.id)} className="grid gap-3 sm:grid-cols-3 sm:items-start">
                      <div>
                        <label className={etiqueta}>
                          Nombre
                          <input name="nombre" defaultValue={p.nombre} className={campo} />
                        </label>
                      </div>
                      <CamposRol persona={p} areas={areas} />
                      <div className="sm:col-span-3">
                        <Boton variante="secundario" className="text-xs">Guardar cambios</Boton>
                      </div>
                    </Formulario>
                    {p.id !== yo.id && (
                      <div className="mt-4 flex flex-wrap gap-2 border-t border-linea pt-4">
                        <BotonConfirmar
                          accion={restablecerClave.bind(null, p.id)}
                          pregunta={`¿Generar una contraseña temporal nueva para ${nombreDe(p)}?`}
                          variante="secundario"
                        >
                          Restablecer contraseña
                        </BotonConfirmar>
                        <BotonConfirmar
                          accion={cambiarAcceso.bind(null, p.id, !p.activo)}
                          pregunta={p.activo ? `¿Quitar el acceso a ${nombreDe(p)}?` : `¿Devolver el acceso a ${nombreDe(p)}?`}
                          variante={p.activo ? "peligro" : "secundario"}
                        >
                          {p.activo ? "Quitar acceso" : "Devolver acceso"}
                        </BotonConfirmar>
                      </div>
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-6">
          <Tarjeta>
            <h2 className="titulo-astra mb-2 text-sm tracking-wide">Agregar persona</h2>
            <p className="mb-4 text-xs text-gris">Se crea con una contraseña temporal que le envías tú.</p>
            <ul className="mb-5 space-y-1.5 rounded-xl bg-fondo p-4 text-xs text-gris">
              <li><strong className="text-noche">Administrador:</strong> ve y gestiona todo, agrega personas.</li>
              {ROLES_AREA.map((r) => (
                <li key={r.valor}><strong className="text-noche">{r.texto} de área:</strong> {r.detalle.toLowerCase()}.</li>
              ))}
              <li>Cada persona puede estar en hasta {MAX_AREAS} áreas, con un rol distinto en cada una.</li>
            </ul>
            <Formulario accion={agregarPersona} className="space-y-4">
              <div>
                <label className={etiqueta}>
                  Nombre completo
                  <input name="nombre" required className={campo} />
                </label>
              </div>
              <div>
                <label className={etiqueta}>
                  Correo
                  <input name="email" type="email" required className={campo} />
                </label>
              </div>
              <CamposRol areas={areas} />
              <Boton className="w-full">Agregar al equipo</Boton>
            </Formulario>
          </Tarjeta>

          <Tarjeta>
            <h2 id="google" className="titulo-astra mb-1 scroll-mt-6 text-sm tracking-wide">Google Drive y Sheets</h2>
            <p className="mb-4 text-xs text-gris">Respaldo de las inscripciones de Academy y carpetas del portal en el Drive de ASTRA.</p>
            {aviso.google === "ok" && <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">¡Google quedó conectado! Ya se crearon las carpetas y la hoja de respaldo.</p>}
            {aviso.google === "cancelado" && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Cancelaste el permiso en Google. Puedes intentarlo de nuevo.</p>}
            {aviso.google === "error" && <p className="mb-3 rounded-xl bg-[#f7e3e1] px-3 py-2 text-sm text-[#8a2a24]">No se pudo conectar: {aviso.detalle || "intenta de nuevo."}</p>}
            {!googleConfigurado() ? (
              <p className="text-sm text-gris">
                Falta configurar Google en Vercel (<code className="text-xs">GOOGLE_CLIENT_ID</code> y <code className="text-xs">GOOGLE_CLIENT_SECRET</code>) y volver a desplegar.
              </p>
            ) : google ? (
              <div className="space-y-3 text-sm">
                <p className="text-noche">
                  Conectado con <strong>{google.cuenta}</strong>
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {google.carpeta && <a href={google.carpeta} target="_blank" rel="noreferrer" className="font-semibold text-rojo hover:underline">Carpeta «Portal ASTRA» ↗</a>}
                  {google.hoja && <a href={google.hoja} target="_blank" rel="noreferrer" className="font-semibold text-rojo hover:underline">Hoja de inscripciones ↗</a>}
                </div>
                <p className="text-xs text-gris">
                  {google.ultimoRespaldo ? `Último respaldo: ${fechaHora(google.ultimoRespaldo)}` : "Todavía no hay respaldo."}
                  {google.ultimoError && <span className="mt-1 block text-[#8a2a24]">Último problema: {google.ultimoError}</span>}
                </p>
                <div className="flex flex-wrap gap-2">
                  <BotonAccion accion={respaldarAhora} variante="secundario">Respaldar ahora</BotonAccion>
                  <BotonConfirmar accion={desconectarGoogle} pregunta="¿Desconectar Google? El portal dejará de copiar datos al Drive (lo que ya está allí se queda).">
                    Desconectar
                  </BotonConfirmar>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <p className="text-gris">Entra con la cuenta de ASTRA (@{DOMINIO_GOOGLE}) y acepta los permisos. El portal solo verá las carpetas y hojas que él mismo cree.</p>
                <a href="/gerencia/google/conectar" className="inline-flex min-h-11 items-center rounded-full bg-noche px-5 text-sm font-semibold text-white hover:bg-noche-suave">
                  Conectar con Google
                </a>
              </div>
            )}
          </Tarjeta>

          <Tarjeta>
            <h2 className="titulo-astra mb-4 text-sm tracking-wide">Ajustes</h2>
            <Formulario accion={cambiarAjustes} className="space-y-3">
              <label className="flex items-start gap-3 text-sm text-noche">
                <input
                  type="checkbox"
                  name="miembros_pueden_crear_areas"
                  defaultChecked={!!ajustes?.miembros_pueden_crear_areas}
                  className="mt-0.5 size-4 accent-noche"
                />
                <span>Permitir que cualquier miembro cree áreas nuevas (no solo admin y jefes).</span>
              </label>
              <Boton variante="secundario" className="text-xs">Guardar ajuste</Boton>
            </Formulario>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
