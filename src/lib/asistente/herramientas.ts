import "server-only";
import { betaTool } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import { fecha, hoy } from "@/lib/formato";
import { ESTADOS_PEDIDO, SELECT_PEDIDO, TEXTO_ATENDIDO, TIPOS_PEDIDO, cant, obtenerProductos, opcionInv, type Pedido } from "@/lib/inventario";
import type { obtenerSesion } from "@/lib/sesion";

type Sesion = Awaited<ReturnType<typeof obtenerSesion>>;

/** Quita tildes y pasa a minúsculas, para buscar "camara" y encontrar "Cámara". */
const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const json = (x: unknown) => JSON.stringify(x);

/**
 * Herramientas del asistente. TODAS solo leen y usan el cliente de Supabase de la
 * persona que pregunta, así que respetan sus permisos (RLS): el asistente nunca ve
 * más de lo que esa persona ve en el portal.
 */
export function herramientasAsistente({ supabase, perfil }: Sesion) {
  const buscarInventario = betaTool({
    name: "buscar_inventario",
    description:
      "Busca productos en el inventario de ASTRA por nombre, código o descripción y devuelve cuánto hay, cuánto está prestado, dónde está guardado, qué área lo controla y el enlace para pedirlo. Úsala siempre que pregunten si hay algo, cuánto queda o dónde está. Si no hay resultados, prueba con otra palabra (singular, sinónimo o parte del nombre).",
    inputSchema: {
      type: "object",
      properties: {
        texto: { type: "string", description: "Palabras a buscar, por ejemplo 'tijera', 'telescopio' o 'PAP-HOJ'." },
        solo_por_reponer: { type: "boolean", description: "true para listar solo lo que está por debajo de su mínimo o agotado." },
      },
      required: ["texto"],
      additionalProperties: false,
    },
    run: async ({ texto, solo_por_reponer }) => {
      const productos = await obtenerProductos(supabase);
      const palabras = normal(texto).split(/\s+/).filter((p) => p.length > 1);
      const encontrados = productos.filter((p) => {
        const hay = normal(`${p.codigo} ${p.nombre} ${p.especificacion ?? ""}`);
        if (!palabras.every((w) => hay.includes(w))) return false;
        if (solo_por_reponer) return p.stock_minimo > 0 ? Number(p.stock?.stock ?? 0) <= Number(p.stock_minimo) : Number(p.stock?.stock ?? 0) <= 0;
        return true;
      });
      if (!encontrados.length) return json({ resultados: 0, nota: "No se encontró nada con esas palabras." });
      return json({
        resultados: encontrados.length,
        productos: encontrados.slice(0, 15).map((p) => ({
          codigo: p.codigo,
          nombre: p.nombre,
          detalle: p.especificacion,
          hay: `${cant(p.stock?.stock)} ${p.unidad}`,
          prestado: Number(p.stock?.prestado ?? 0) > 0 ? `${cant(p.stock?.prestado)} ${p.unidad}` : null,
          tipo: p.tipo_bien === "consumible" ? "se consume (se retira)" : p.tipo_bien === "activo" ? "equipo o activo (se presta)" : "reutilizable (se presta)",
          ubicacion: p.ubicacion ? `${p.ubicacion.codigo}${p.ubicacion.descripcion ? ` (${p.ubicacion.descripcion})` : ""}` : "sin ubicación registrada",
          lo_controla: p.area?.nombre ?? "General (el administrador)",
          ficha: `/inventario/producto/${p.id}`,
          enlace_pedir: `/inventario/pedir?producto=${p.id}&tipo=${p.tipo_bien === "consumible" ? "retiro" : "prestamo"}`,
        })),
        mas: encontrados.length > 15 ? `Hay ${encontrados.length - 15} resultados más; pide a la persona que precise.` : undefined,
      });
    },
  });

  const misPedidos = betaTool({
    name: "mis_pedidos_inventario",
    description: "Lista los pedidos de inventario de la persona que pregunta (los últimos 15), con su estado y el comentario del jefe si lo hay.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const { data } = await supabase.from("inv_pedidos").select(SELECT_PEDIDO).eq("solicitante_id", perfil.id).order("creado_en", { ascending: false }).limit(15);
      const pedidos = (data ?? []) as unknown as Pedido[];
      if (!pedidos.length) return json({ pedidos: 0, nota: "No tiene pedidos de inventario." });
      return json({
        pedidos: pedidos.map((p) => ({
          numero: p.numero,
          tipo: opcionInv(TIPOS_PEDIDO, p.tipo).texto,
          que: p.producto?.nombre ?? p.nombre_nuevo,
          cantidad: `${cant(p.cantidad)} ${p.unidad ?? ""}`.trim(),
          estado: p.estado === "atendido" ? TEXTO_ATENDIDO[p.tipo] : opcionInv(ESTADOS_PEDIDO, p.estado).texto,
          comentario_del_jefe: p.comentario,
          pedido_el: fecha(p.creado_en.slice(0, 10)),
          devolver_el: p.fecha_devolucion ? fecha(p.fecha_devolucion) : null,
          solicitud_de_fondos: p.solicitud ? p.solicitud.estado : null,
        })),
        ver: "/inventario/pedidos",
      });
    },
  });

  const misTareas = betaTool({
    name: "mis_tareas",
    description: "Lista las tareas abiertas (no completadas) de la persona que pregunta, como responsable o como apoyo, con estado, avance y fecha de entrega.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const { data: apoyo } = await supabase.from("tarea_participantes").select("tarea_id").eq("perfil_id", perfil.id);
      const ids = (apoyo ?? []).map((a) => a.tarea_id as string);
      const filtro = ids.length ? `responsable_id.eq.${perfil.id},id.in.(${ids.join(",")})` : `responsable_id.eq.${perfil.id}`;
      const { data } = await supabase
        .from("tareas")
        .select("id, titulo, estado, avance, prioridad, fecha_entrega, responsable_id, area:areas(nombre)")
        .or(filtro)
        .neq("estado", "completada")
        .order("fecha_entrega", { ascending: true, nullsFirst: false })
        .limit(20);
      const dia = hoy();
      const tareas = (data ?? []) as unknown as { id: string; titulo: string; estado: string; avance: number; prioridad: string; fecha_entrega: string | null; responsable_id: string; area: { nombre: string } | null }[];
      if (!tareas.length) return json({ tareas: 0, nota: "No tiene tareas abiertas." });
      return json({
        hoy: fecha(dia),
        tareas: tareas.map((t) => ({
          titulo: t.titulo,
          area: t.area?.nombre,
          rol: t.responsable_id === perfil.id ? "responsable" : "apoyo",
          estado: t.estado.replace("_", " "),
          avance: `${t.avance}%`,
          prioridad: t.prioridad,
          entrega: t.fecha_entrega ? fecha(t.fecha_entrega) : null,
          vencida: Boolean(t.fecha_entrega && t.fecha_entrega < dia),
          enlace: `/tareas/${t.id}`,
        })),
      });
    },
  });

  const misSolicitudes = betaTool({
    name: "mis_solicitudes_fondos",
    description: "Lista las solicitudes de fondos que hizo la persona que pregunta (las últimas 10), con monto, estado y comentario.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const { data } = await supabase
        .from("fin_solicitudes")
        .select("tipo, concepto, monto, estado, comentario, fecha_necesaria, creado_en")
        .eq("solicitante_id", perfil.id)
        .order("creado_en", { ascending: false })
        .limit(10);
      if (!data?.length) return json({ solicitudes: 0, nota: "No tiene solicitudes de fondos." });
      const ESTADO: Record<string, string> = { pendiente: "Por revisar", aprobada: "Aprobada (falta pagar)", rechazada: "Rechazada", pagada: "Pagada" };
      return json({
        solicitudes: data.map((s) => ({
          concepto: s.concepto,
          tipo: s.tipo,
          monto: `Bs ${Number(s.monto).toLocaleString("es-BO", { minimumFractionDigits: 2 })}`,
          estado: ESTADO[s.estado as string] ?? s.estado,
          comentario: s.comentario,
          pedida_el: fecha((s.creado_en as string).slice(0, 10)),
        })),
        ver: "/solicitudes",
      });
    },
  });

  const proximosEventos = betaTool({
    name: "proximos_eventos",
    description: "Lista los próximos eventos de ASTRA (desde hoy), con fecha, hora, lugar y área.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const { data } = await supabase
        .from("eventos")
        .select("titulo, tipo, fecha, hora, fecha_fin, lugar, area:areas(nombre)")
        .gte("fecha", hoy())
        .order("fecha")
        .limit(10);
      if (!data?.length) return json({ eventos: 0, nota: "No hay eventos próximos cargados." });
      return json({
        eventos: (data as unknown as { titulo: string; tipo: string; fecha: string; hora: string | null; fecha_fin: string | null; lugar: string | null; area: { nombre: string } | null }[]).map((e) => ({
          titulo: e.titulo,
          tipo: e.tipo,
          fecha: fecha(e.fecha) + (e.fecha_fin && e.fecha_fin !== e.fecha ? ` al ${fecha(e.fecha_fin)}` : ""),
          hora: e.hora?.slice(0, 5) ?? null,
          lugar: e.lugar,
          area: e.area?.nombre,
        })),
      });
    },
  });

  return [buscarInventario, misPedidos, misTareas, misSolicitudes, proximosEventos];
}
