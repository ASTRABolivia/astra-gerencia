import { NextResponse, type NextRequest } from "next/server";
import { enviarRecordatoriosDelDia } from "@/lib/recordatorios";

/**
 * Vercel la llama cada mañana (vercel.json → crons, 12:00 UTC = 8:00 en Bolivia).
 * Escribe a quien tiene una tarea que vence hoy. Si se llama de nuevo el mismo día no repite correos.
 * Si existe la variable CRON_SECRET, solo responde a Vercel (que la manda en el encabezado Authorization).
 */
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (secreto && request.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    const r = await enviarRecordatoriosDelDia();
    console.log(`[recordatorios] ${r.dia}: ${r.tareas} tarea(s) vencen hoy, ${r.correos} correo(s) enviados.`);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    console.error("[recordatorios]", e);
    return NextResponse.json({ ok: false, mensaje: e instanceof Error ? e.message : "Error" }, { status: 500 });
  }
}
