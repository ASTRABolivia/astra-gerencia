import type { SupabaseClient } from "@supabase/supabase-js";
import { Boton, BotonConfirmar, Formulario } from "./formulario";
import { Seccion, Tarjeta, campo, etiqueta } from "./ui";
import { borrarEvento, crearEvento, editarEvento } from "@/lib/acciones/eventos";
import { fecha, hoy, nombreDe } from "@/lib/formato";
import { SELECT_EVENTO, TIPOS_EVENTO, hora5, op, type Evento } from "@/lib/marketing-opciones";
import type { Perfil, PersonaResumen } from "@/lib/tipos";

const MES = new Intl.DateTimeFormat("es-BO", { month: "short", timeZone: "UTC" });

/** Cuadrito con el día y el mes. */
export function FechaEvento({ valor, alerta = false }: { valor: string; alerta?: boolean }) {
  const d = new Date(`${valor}T00:00:00Z`);
  return (
    <div className={`w-12 shrink-0 rounded-xl py-1.5 text-center ${alerta ? "bg-rojo text-white" : "bg-fondo text-noche ring-1 ring-linea"}`}>
      <p className="text-[11px] font-semibold uppercase leading-none opacity-80">{MES.format(d).replace(".", "")}</p>
      <p className="mt-0.5 text-lg font-extrabold leading-none">{d.getUTCDate()}</p>
    </div>
  );
}

export function CamposEvento({ e }: { e?: Evento }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block sm:col-span-2">
        <span className={etiqueta}>Nombre del evento</span>
        <input name="titulo" required maxLength={140} defaultValue={e?.titulo} placeholder="Entrega de certificados · Taller de verano" className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Tipo</span>
        <select name="tipo" defaultValue={e?.tipo ?? "taller"} className={campo}>
          {TIPOS_EVENTO.map((t) => <option key={t.valor} value={t.valor}>{t.texto}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={etiqueta}>Lugar</span>
        <input name="lugar" maxLength={140} defaultValue={e?.lugar ?? ""} placeholder="Cochabamba · Laboratorio ARL" className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Fecha</span>
        <input type="date" name="fecha" required defaultValue={e?.fecha} className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Hora (opcional)</span>
        <input type="time" name="hora" defaultValue={hora5(e?.hora ?? null)} className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Termina (si dura varios días)</span>
        <input type="date" name="fecha_fin" defaultValue={e?.fecha_fin ?? ""} className={campo} />
      </label>
      <label className="block sm:col-span-2">
        <span className={etiqueta}>Descripción (opcional)</span>
        <textarea name="descripcion" rows={2} defaultValue={e?.descripcion ?? ""} placeholder="Qué se hará, para quién, cuántas personas…" className={campo} />
      </label>
    </div>
  );
}

/** Una fila de evento, con edición para quien lo cargó o el jefe del área. */
export function FilaEvento({
  e,
  puedeEditar,
  mostrarArea = false,
  extra,
}: {
  e: Evento & { autor?: PersonaResumen | null };
  puedeEditar: boolean;
  mostrarArea?: boolean;
  extra?: React.ReactNode;
}) {
  const pasado = (e.fecha_fin ?? e.fecha) < hoy();
  return (
    <li className={`py-4 ${pasado ? "opacity-70" : ""}`}>
      <div className="flex gap-4">
        <FechaEvento valor={e.fecha} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-noche">{e.titulo}</p>
          <p className="mt-0.5 text-xs text-gris">
            {op(TIPOS_EVENTO, e.tipo).texto}
            {mostrarArea && e.area && <> · <strong className="text-noche">{e.area.nombre}</strong></>}
            {e.hora && <> · {hora5(e.hora)}</>}
            {e.fecha_fin && e.fecha_fin !== e.fecha && <> · hasta el {fecha(e.fecha_fin)}</>}
            {e.lugar && <> · {e.lugar}</>}
          </p>
          {e.descripcion && <p className="mt-1.5 whitespace-pre-line text-sm text-noche/80">{e.descripcion}</p>}
          {e.autor && <p className="mt-1 text-[11px] text-gris">Lo cargó {nombreDe(e.autor)}</p>}
          {extra}
          {puedeEditar && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-semibold text-rojo">Editar</summary>
              <Formulario accion={editarEvento.bind(null, e.id)} className="mt-3 space-y-3">
                <CamposEvento e={e} />
                <Boton>Guardar</Boton>
              </Formulario>
              {/* Fuera del formulario de edición: un formulario no puede ir dentro de otro. */}
              <div className="mt-3">
                <BotonConfirmar accion={borrarEvento.bind(null, e.id)} pregunta={`¿Borrar el evento “${e.titulo}”?`}>Borrar</BotonConfirmar>
              </div>
            </details>
          )}
        </div>
      </div>
    </li>
  );
}

/** Pestaña "Eventos" de un área: lista próximos y pasados, y formulario para cargar. */
export async function EventosArea({
  supabase,
  areaId,
  perfil,
  jefe,
  extraDe,
}: {
  supabase: SupabaseClient;
  areaId: string;
  perfil: Perfil;
  jefe: boolean;
  /** Algo más debajo de cada evento (en Academy: el taller y sus grupos). */
  extraDe?: (e: Evento) => React.ReactNode;
}) {
  const { data } = await supabase
    .from("eventos")
    .select(`${SELECT_EVENTO}, autor:perfiles!eventos_creado_por_fkey(id, nombre, email)`)
    .eq("area_id", areaId)
    .order("fecha");
  const eventos = (data ?? []) as unknown as (Evento & { autor: PersonaResumen | null })[];
  const dia = hoy();
  const proximos = eventos.filter((e) => (e.fecha_fin ?? e.fecha) >= dia);
  const pasados = eventos.filter((e) => (e.fecha_fin ?? e.fecha) < dia).reverse();
  const puede = (e: Evento) => jefe || e.creado_por === perfil.id;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6">
        <Tarjeta>
          <Seccion className="mb-1">Próximos eventos ({proximos.length})</Seccion>
          <p className="mb-2 text-xs text-gris">Marketing los ve en su calendario para preparar las campañas y la cobertura.</p>
          {proximos.length === 0 && <p className="py-4 text-sm text-gris">No hay eventos próximos. Carga el primero en el formulario.</p>}
          <ul className="divide-y divide-linea">
            {proximos.map((e) => <FilaEvento key={e.id} e={e} puedeEditar={puede(e)} extra={extraDe?.(e)} />)}
          </ul>
        </Tarjeta>
        {pasados.length > 0 && (
          <details className="rounded-2xl bg-white p-5 ring-1 ring-linea">
            <summary className="cursor-pointer text-sm font-semibold text-noche">Eventos pasados ({pasados.length})</summary>
            <ul className="mt-2 divide-y divide-linea">
              {pasados.map((e) => <FilaEvento key={e.id} e={e} puedeEditar={puede(e)} extra={extraDe?.(e)} />)}
            </ul>
          </details>
        )}
      </div>
      <Tarjeta>
        <Seccion className="mb-4">Cargar un evento</Seccion>
        <Formulario accion={crearEvento} className="space-y-3">
          <input type="hidden" name="area_id" value={areaId} />
          <CamposEvento />
          <Boton>Cargar evento</Boton>
        </Formulario>
      </Tarjeta>
    </div>
  );
}
