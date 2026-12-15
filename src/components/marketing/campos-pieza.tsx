import { campo, etiqueta } from "@/components/ui";
import { fecha } from "@/lib/formato";
import type { MiembroMkt } from "@/lib/marketing";
import { FORMATOS, MOMENTOS, PILARES, PROMOCIONA, RATIOS, REDES, ROLES_MKT, hora5, op, type Pieza } from "@/lib/marketing-opciones";

const etiquetaPersona = (m: MiembroMkt) =>
  `${m.nombre || m.email}${m.roles.length ? ` · ${m.roles.map((r) => op(ROLES_MKT, r).texto).join(", ")}` : m.rol_area === "admin" ? " · admin" : ""}`;

/** Campos de una publicación (crear y editar). */
export function CamposPieza({
  p,
  equipo,
  campanas,
  eventos,
  cuentas = [],
  inicial = {},
}: {
  p?: Pieza;
  equipo: MiembroMkt[];
  campanas: { id: string; nombre: string }[];
  eventos: { id: string; titulo: string; fecha: string; area?: { nombre: string } | null }[];
  /** Cuentas colaborativas ya usadas (para elegirlas de la lista). */
  cuentas?: string[];
  inicial?: { fecha?: string; evento?: string; campana?: string; formato?: string; pilar?: string };
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block sm:col-span-2">
        <span className={etiqueta}>Título</span>
        <input name="titulo" required maxLength={160} defaultValue={p?.titulo} placeholder="Reel: así fue el taller de verano" className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Formato</span>
        <select name="formato" required defaultValue={p?.formato ?? inicial.formato ?? "grafica"} className={campo}>
          {FORMATOS.map((f) => <option key={f.valor} value={f.valor}>{f.texto}</option>)}
        </select>
      </label>
      <fieldset className="block">
        <legend className={etiqueta}>Proporción (puedes marcar varias)</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {RATIOS.map((r) => (
            <label key={r.valor} title={r.detalle} className="flex cursor-pointer items-center gap-2 rounded-full bg-fondo px-3 py-1.5 text-sm text-noche ring-1 ring-linea has-checked:bg-violet-50 has-checked:ring-violet-400">
              <input type="checkbox" name="ratios" value={r.valor} defaultChecked={p?.ratios?.includes(r.valor)} className="size-4 accent-violet-600" />
              <span className="font-semibold">{r.texto}</span>
              <span className="hidden text-xs text-gris sm:inline">{r.detalle.split(" · ")[0]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className={etiqueta}>Pilar de contenido</span>
        <select name="pilar" required defaultValue={p?.pilar ?? inicial.pilar ?? "divulgacion"} className={campo}>
          {PILARES.map((x) => <option key={x.valor} value={x.valor}>{x.texto} — {x.detalle}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={etiqueta}>¿Qué promociona?</span>
        <select name="promociona" defaultValue={p?.promociona ?? ""} className={campo}>
          <option value="">—</option>
          {PROMOCIONA.map((x) => <option key={x.valor} value={x.valor}>{x.texto}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={etiqueta}>Aliado (si es institucional)</span>
        <input name="aliado" maxLength={120} defaultValue={p?.aliado ?? ""} placeholder="Fundación Patiño, UMSS…" className={campo} />
      </label>
      <fieldset className="sm:col-span-2">
        <legend className={etiqueta}>Redes</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {REDES.map((r) => (
            <label key={r.valor} className="flex cursor-pointer items-center gap-2 rounded-full bg-fondo px-3 py-1.5 text-sm text-noche ring-1 ring-linea has-checked:bg-violet-50 has-checked:ring-violet-400">
              <input type="checkbox" name="redes" value={r.valor} defaultChecked={p?.redes.includes(r.valor)} className="size-4 accent-violet-600" />
              {r.texto}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
        <label className="block">
          <span className={etiqueta}>Cuenta colaborativa (opcional)</span>
          <input name="colaboracion" list="cuentas-colaborativas" maxLength={80} defaultValue={p?.colaboracion ?? ""} placeholder="@fundacionpatino" className={campo} />
          <datalist id="cuentas-colaborativas">
            {cuentas.map((c) => <option key={c} value={c} />)}
          </datalist>
          <span className="mt-1 block text-xs text-gris">La cuenta con la que sale en colaboración (colab). Elige una ya usada o escribe otra.</span>
        </label>
        <label className="block">
          <span className={etiqueta}>Cuentas etiquetadas (opcional)</span>
          <input name="etiquetas" maxLength={500} defaultValue={p?.etiquetas ?? ""} placeholder="@umss, @nasa, @observatorio" className={campo} />
          <span className="mt-1 block text-xs text-gris">Sepáralas con comas.</span>
        </label>
      </fieldset>
      <label className="block">
        <span className={etiqueta}>Fecha de entrega (te la entregan)</span>
        <input type="date" name="fecha_entrega" defaultValue={p?.fecha_entrega ?? ""} className={campo} />
        <span className="mt-1 block text-xs text-gris">Hasta cuándo el responsable te la entrega para el visto bueno. Le llega un recordatorio ese día.</span>
      </label>
      <label className="block">
        <span className={etiqueta}>Fecha de publicación</span>
        <input type="date" name="fecha" defaultValue={p?.fecha ?? inicial.fecha ?? ""} className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Hora (opcional)</span>
        <input type="time" name="hora" defaultValue={hora5(p?.hora ?? null)} className={campo} />
      </label>
      <label className="block">
        <span className={etiqueta}>Campaña (opcional)</span>
        <select name="iniciativa_id" defaultValue={p?.iniciativa_id ?? inicial.campana ?? ""} className={campo}>
          <option value="">Sin campaña (contenido regular)</option>
          {campanas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={etiqueta}>Responsable</span>
        <select name="responsable_id" defaultValue={p?.responsable_id ?? ""} className={campo}>
          <option value="">Sin asignar (queda como idea)</option>
          {equipo.map((m) => <option key={m.id} value={m.id}>{etiquetaPersona(m)}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={etiqueta}>Evento (opcional)</span>
        <select name="evento_id" defaultValue={p?.evento_id ?? inicial.evento ?? ""} className={campo}>
          <option value="">Sin evento</option>
          {eventos.map((e) => <option key={e.id} value={e.id}>{fecha(e.fecha)} · {e.titulo}{e.area ? ` (${e.area.nombre})` : ""}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={etiqueta}>Momento del evento</span>
        <select name="momento" defaultValue={p?.momento ?? "antes"} className={campo}>
          {MOMENTOS.map((x) => <option key={x.valor} value={x.valor}>{x.texto}</option>)}
        </select>
      </label>
      <label className="block sm:col-span-2">
        <span className={etiqueta}>Link de una publicación de referencia (opcional)</span>
        <input name="referencia_link" type="url" maxLength={500} defaultValue={p?.referencia_link ?? ""} placeholder="https://www.instagram.com/p/…" className={campo} />
        <span className="mt-1 block text-xs text-gris">Pega el link de una publicación que sirva de ejemplo. Los archivos (documentos, imágenes, videos) se adjuntan aparte, más abajo o en la página de la publicación.</span>
      </label>
      <label className="block sm:col-span-2">
        <span className={etiqueta}>Texto / brief (opcional)</span>
        <textarea name="copy" rows={4} defaultValue={p?.copy ?? ""} placeholder="Idea, texto de la publicación, hashtags, referencias…" className={campo} />
      </label>
    </div>
  );
}
