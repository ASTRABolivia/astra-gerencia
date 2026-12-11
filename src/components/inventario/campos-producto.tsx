import { campo, etiqueta } from "@/components/ui";
import { TIPOS_BIEN, UNIDADES, type Categoria, type Producto, type Subcategoria, type Ubicacion } from "@/lib/inventario-opciones";

/** Campos para crear o editar un producto del catálogo. */
export function CamposProducto({
  categorias,
  subcategorias,
  ubicaciones,
  areas,
  general,
  producto,
  nombreSugerido,
  conArea = true,
  conCantidadInicial = false,
  prefijo = "nuevo",
}: {
  categorias: Categoria[];
  subcategorias: Subcategoria[];
  ubicaciones: Ubicacion[];
  /** Áreas que puede elegir (las que controla). */
  areas: { id: string; nombre: string }[];
  /** ¿Puede dejarlo como General? (solo el admin) */
  general: boolean;
  producto?: Producto;
  nombreSugerido?: string | null;
  conArea?: boolean;
  conCantidadInicial?: boolean;
  prefijo?: string;
}) {
  const id = (k: string) => `${k}-${producto?.id ?? prefijo}`;
  const n = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v).replace(".", ","));
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label htmlFor={id("nombre")} className={`${etiqueta} sm:col-span-2`}>
        Nombre
        <input id={id("nombre")} name="nombre" required maxLength={120} defaultValue={producto?.nombre ?? nombreSugerido ?? ""} className={campo} placeholder="Ej.: Tijera grande" />
      </label>
      <label htmlFor={id("esp")} className={`${etiqueta} sm:col-span-2`}>
        Especificación (marca, modelo, medida)
        <input id={id("esp")} name="especificacion" defaultValue={producto?.especificacion ?? ""} className={campo} />
      </label>
      <label htmlFor={id("sub")} className={etiqueta}>
        Subcategoría
        <select id={id("sub")} name="subcategoria" required defaultValue={producto ? `${producto.categoria}-${producto.subcategoria}` : ""} className={campo}>
          <option value="" disabled>Elige…</option>
          {categorias.map((c) => (
            <optgroup key={c.codigo} label={c.nombre}>
              {subcategorias.filter((s) => s.categoria === c.codigo).map((s) => (
                <option key={`${s.categoria}-${s.codigo}`} value={`${s.categoria}-${s.codigo}`}>{s.nombre} ({s.categoria}-{s.codigo})</option>
              ))}
            </optgroup>
          ))}
        </select>
        {producto && <span className="mt-1 block text-xs font-normal text-gris">El código ({producto.codigo}) no cambia aunque cambies la subcategoría.</span>}
      </label>
      <label htmlFor={id("tipo")} className={etiqueta}>
        Tipo de bien
        <select id={id("tipo")} name="tipo_bien" defaultValue={producto?.tipo_bien ?? "consumible"} className={campo}>
          {TIPOS_BIEN.map((t) => <option key={t.valor} value={t.valor}>{t.texto}: {t.detalle.toLowerCase()}</option>)}
        </select>
      </label>
      <label htmlFor={id("unidad")} className={etiqueta}>
        Unidad de control
        <input id={id("unidad")} name="unidad" list="unidades-inv" required maxLength={20} defaultValue={producto?.unidad ?? "unidad"} className={campo} />
        <datalist id="unidades-inv">{UNIDADES.map((u) => <option key={u} value={u} />)}</datalist>
      </label>
      <label htmlFor={id("min")} className={etiqueta}>
        Stock mínimo (avisa “por reponer”)
        <input id={id("min")} name="stock_minimo" inputMode="decimal" defaultValue={n(producto?.stock_minimo ?? 0)} className={campo} />
      </label>
      <label htmlFor={id("ubic")} className={etiqueta}>
        Ubicación
        <select id={id("ubic")} name="ubicacion_id" defaultValue={producto?.ubicacion_id ?? ""} className={campo}>
          <option value="">Sin ubicación</option>
          {ubicaciones.map((u) => <option key={u.id} value={u.id}>{u.codigo}{u.descripcion ? ` · ${u.descripcion}` : ""}</option>)}
        </select>
      </label>
      {conArea && (
        <label htmlFor={id("area")} className={etiqueta}>
          Área que lo controla
          <select id={id("area")} name="area_id" defaultValue={producto ? producto.area_id ?? "" : areas[0]?.id ?? ""} className={campo}>
            {general && <option value="">General (lo controla el admin)</option>}
            {areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </label>
      )}
      <label htmlFor={id("costo")} className={etiqueta}>
        Costo de referencia por unidad (Bs, opcional)
        <input id={id("costo")} name="costo_ref" inputMode="decimal" defaultValue={n(producto?.costo_ref)} className={campo} />
      </label>
      {conCantidadInicial && (
        <label htmlFor={id("ini")} className={etiqueta}>
          ¿Cuántos hay ahora? (inventario inicial)
          <input id={id("ini")} name="cantidad_inicial" inputMode="decimal" className={campo} placeholder="0" />
        </label>
      )}
      <label htmlFor={id("notas")} className={`${etiqueta} sm:col-span-2`}>
        Notas
        <input id={id("notas")} name="notas" defaultValue={producto?.notas ?? ""} className={campo} />
      </label>
    </div>
  );
}
