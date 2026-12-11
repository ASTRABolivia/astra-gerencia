import Link from "next/link";
import { Cifra, Pildora } from "@/components/finanzas/ui";
import { campo } from "@/components/ui";
import { TIPOS_BIEN, cant, estadoStock, num, obtenerListas, obtenerProductos, opcionInv } from "@/lib/inventario";
import { obtenerSesion } from "@/lib/sesion";

type Filtros = { q?: string; cat?: string; area?: string; estado?: string };

/** Catálogo: todo el equipo ve qué hay, cuánto y dónde. */
export default async function CatalogoPage({ searchParams }: { searchParams: Promise<Filtros> }) {
  const sp = await searchParams;
  const { supabase } = await obtenerSesion();
  const [todos, { categorias }, { data: areas }] = await Promise.all([
    obtenerProductos(supabase),
    obtenerListas(supabase),
    supabase.from("areas").select("id, nombre").order("nombre"),
  ]);

  const q = (sp.q ?? "").trim().toLowerCase();
  const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const lista = todos.filter((p) => {
    if (q && !sinTildes(`${p.codigo} ${p.nombre} ${p.especificacion ?? ""}`).includes(sinTildes(q))) return false;
    if (sp.cat && p.categoria !== sp.cat) return false;
    if (sp.area === "general" && p.area_id) return false;
    if (sp.area && sp.area !== "general" && p.area_id !== sp.area) return false;
    const e = estadoStock(p);
    if (sp.estado === "reponer" && e.nivel === 0) return false;
    if (sp.estado === "prestado" && !(num(p.stock?.prestado) > 0)) return false;
    return true;
  });
  const nombreCat = new Map(categorias.map((c) => [c.codigo, c.nombre]));
  const porReponer = todos.filter((p) => estadoStock(p).nivel > 0).length;
  const prestados = todos.filter((p) => num(p.stock?.prestado) > 0).length;
  const sinUbicacion = todos.filter((p) => !p.ubicacion_id).length;

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra valor={todos.length} texto="Productos" detalle={`${categorias.length} categorías`} />
        <Cifra tono={porReponer ? "alerta" : "normal"} valor={porReponer} texto="Agotados o por reponer" />
        <Cifra valor={prestados} texto="Con algo prestado" />
        <Cifra valor={sinUbicacion} texto="Sin ubicación" detalle="Falta decir dónde están" />
      </div>

      <form className="mb-5 grid gap-2 rounded-2xl bg-white p-3 ring-1 ring-linea sm:grid-cols-[minmax(0,1fr)_12rem_10rem_10rem_auto]">
        <input name="q" defaultValue={sp.q} placeholder="Buscar por nombre o código…" className={`${campo} !mt-0`} />
        <select name="cat" defaultValue={sp.cat ?? ""} className={`${campo} !mt-0`}>
          <option value="">Todas las categorías</option>
          {categorias.map((c) => <option key={c.codigo} value={c.codigo}>{c.nombre}</option>)}
        </select>
        <select name="area" defaultValue={sp.area ?? ""} className={`${campo} !mt-0`}>
          <option value="">Todas las áreas</option>
          <option value="general">General</option>
          {(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
        </select>
        <select name="estado" defaultValue={sp.estado ?? ""} className={`${campo} !mt-0`}>
          <option value="">Todo</option>
          <option value="reponer">Agotado o por reponer</option>
          <option value="prestado">Con algo prestado</option>
        </select>
        <button className="rounded-full bg-noche px-5 py-2.5 text-sm font-semibold text-white">Filtrar</button>
      </form>

      <p className="mb-3 text-sm text-gris">
        {lista.length === todos.length ? `${lista.length} productos` : `${lista.length} de ${todos.length} productos`}
        {(sp.q || sp.cat || sp.area || sp.estado) && <> · <Link href="/inventario" className="font-semibold text-rojo hover:underline">Quitar filtros</Link></>}
      </p>

      {lista.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-gris">No hay productos con esos filtros.</p>
      ) : (
        <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
          {lista.map((p) => {
            const e = estadoStock(p);
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                <Link href={`/inventario/producto/${p.id}`} className="min-w-0 flex-1 basis-64 group">
                  <p className="font-mono text-[11px] font-semibold text-gris">{p.codigo}</p>
                  <p className="font-semibold leading-snug text-noche group-hover:underline">{p.nombre}</p>
                  <p className="mt-0.5 text-xs text-gris">
                    {nombreCat.get(p.categoria) ?? p.categoria} · {opcionInv(TIPOS_BIEN, p.tipo_bien).texto} · {p.area?.nombre ?? "General"}
                    {p.ubicacion && <> · 📍 {p.ubicacion.codigo}</>}
                  </p>
                </Link>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-lg font-extrabold tabular-nums text-noche">
                      {cant(p.stock?.stock)} <span className="text-xs font-medium text-gris">{p.unidad}</span>
                    </p>
                    {num(p.stock?.prestado) > 0 && <p className="text-xs text-gris">+{cant(p.stock?.prestado)} prestado</p>}
                  </div>
                  <Pildora clase={e.clase}>{e.texto}</Pildora>
                  <Link href={`/inventario/pedir?producto=${p.id}`} className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-noche ring-1 ring-linea hover:bg-fondo">
                    Pedir
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
