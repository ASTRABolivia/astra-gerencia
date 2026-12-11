import "server-only";
import { after } from "next/server";
import { avisarTareaRecibida } from "./correo";
import { nombreDe } from "./formato";
import { crearClienteAdmin } from "./supabase/server";

/**
 * Confirma que una tarea asignada se recibió y avisa por correo a quien la asignó.
 * Lo usan el botón del portal y el enlace del correo (este con el cliente de servicio, ya verificada la firma).
 */
export async function registrarRecibido(tareaId: string, perfilId: string, asignadorId: string | null): Promise<"ok" | "ya" | "error"> {
  const admin = crearClienteAdmin();
  const [{ data: tarea }, { data: persona }] = await Promise.all([
    admin.from("tareas").select("id, titulo, creado_por, responsable_id, area:areas(nombre)").eq("id", tareaId).maybeSingle(),
    admin.from("perfiles").select("id, nombre, email, activo").eq("id", perfilId).maybeSingle(),
  ]);
  if (!tarea || !persona?.activo) return "error";
  // Solo quien está en la tarea (responsable o participante) la puede marcar.
  if (tarea.responsable_id !== perfilId) {
    const { data: part } = await admin.from("tarea_participantes").select("perfil_id").eq("tarea_id", tareaId).eq("perfil_id", perfilId).maybeSingle();
    if (!part) return "error";
  }
  const { data: nuevo, error } = await admin
    .from("tarea_recibidos")
    .upsert({ tarea_id: tareaId, perfil_id: perfilId }, { onConflict: "tarea_id,perfil_id", ignoreDuplicates: true })
    .select("tarea_id");
  if (error) return "error";
  if (!nuevo?.length) return "ya";

  const destino = asignadorId ?? tarea.creado_por;
  if (destino && destino !== perfilId) {
    after(async () => {
      try {
        const { data: jefe } = await admin.from("perfiles").select("email, nombre, activo").eq("id", destino).maybeSingle();
        if (!jefe?.email || !jefe.activo) return;
        const area = tarea.area as unknown as { nombre: string } | null;
        await avisarTareaRecibida({ para: jefe.email, nombre: nombreDe(jefe), quien: nombreDe(persona), tarea: { id: tarea.id, titulo: tarea.titulo, area: area?.nombre ?? null } });
      } catch (e) {
        console.error("[correo] Error avisando que se recibió la tarea:", e);
      }
    });
  }
  return "ok";
}
