import "server-only";
import { enviar } from "./correo";
import { hoy, nombreDe, textoEstado } from "./formato";
import { crearClienteAdmin } from "./supabase/server";
import type { EstadoTarea } from "./tipos";

/*
 * Recordatorio del día de entrega: cada mañana (cron de Vercel, ver vercel.json) se escribe a quien tiene
 * una tarea que vence HOY y que no está completada: el responsable y quienes participan (Responsable 2, Apoyo…).
 * Cada persona recibe un solo correo por tarea y día (tabla recordatorios_enviados), aunque la ruta se llame
 * varias veces.
 */

type Persona = { id: string; nombre: string; email: string; activo: boolean };
type Fila = {
  id: string;
  titulo: string;
  descripcion: string | null;
  estado: EstadoTarea;
  avance: number;
  pieza_id: string | null;
  area: { nombre: string } | null;
  iniciativa: { nombre: string } | null;
  responsable: Persona | null;
  participantes: { persona: Persona | null }[];
};

export async function enviarRecordatoriosDelDia(): Promise<{ dia: string; tareas: number; correos: number }> {
  const admin = crearClienteAdmin();
  const dia = hoy();
  const { data, error } = await admin
    .from("tareas")
    .select(
      "id, titulo, descripcion, estado, avance, pieza_id, area:areas(nombre), iniciativa:iniciativas(nombre), " +
        "responsable:perfiles!tareas_responsable_id_fkey(id, nombre, email, activo), " +
        "participantes:tarea_participantes(persona:perfiles(id, nombre, email, activo))",
    )
    .eq("fecha_entrega", dia)
    .neq("estado", "completada");
  if (error) throw new Error(`No se pudieron leer las tareas: ${error.message}`);
  const tareas = (data ?? []) as unknown as Fila[];

  let correos = 0;
  for (const t of tareas) {
    const personas = new Map<string, Persona>();
    for (const p of [t.responsable, ...t.participantes.map((x) => x.persona)]) {
      if (p?.activo && p.email && !personas.has(p.id)) personas.set(p.id, p);
    }
    for (const p of personas.values()) {
      // Se "reserva" el envío antes de mandarlo: si ya estaba, otra llamada lo envió.
      const { data: nuevo } = await admin
        .from("recordatorios_enviados")
        .upsert({ clave: `tarea:${t.id}:${p.id}:${dia}` }, { onConflict: "clave", ignoreDuplicates: true })
        .select("clave");
      if (!nuevo?.length) continue;
      const publicacion = !!t.pieza_id;
      await enviar({
        para: p.email,
        nombre: nombreDe(p),
        asunto: `Hoy vence: ${t.titulo}`,
        intro: publicacion
          ? "Hoy es el **día de entrega** de esta publicación. Muévela en el portal (producción → para visto bueno) para que el jefe sepa cómo va."
          : "Hoy es el **día de entrega** de esta tarea. Anota tu avance en el portal y márcala como **completada** cuando termines.",
        titulo: t.titulo,
        descripcion: t.descripcion,
        filas: [
          ["Área", t.area?.nombre ?? "—"],
          ...(t.iniciativa ? ([["Campaña", t.iniciativa.nombre]] as [string, string][]) : []),
          ["Entrega", "Hoy"],
          ["Estado", textoEstado(t.estado).texto],
          ["Avance", `${t.avance}%`],
        ],
        boton: publicacion
          ? { texto: "Abrir la publicación", ruta: `/marketing/piezas/${t.pieza_id}` }
          : { texto: "Anotar mi avance", ruta: `/tareas/${t.id}` },
      });
      correos++;
    }
  }
  return { dia, tareas: tareas.length, correos };
}
