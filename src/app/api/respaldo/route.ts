import { NextResponse } from "next/server";
import { avisarInscripcionesNuevas } from "@/lib/avisos-academy";
import { respaldarAcademy } from "@/lib/google";

/**
 * La plataforma ASTRA Academy llama aquí después de cada inscripción. Es pública a propósito: no recibe datos,
 * solo avisa por correo las inscripciones que aún no se avisaron y copia a la hoja de Google lo que cambió
 * (si no hay nada nuevo, no hace nada).
 */
export async function POST() {
  // Primero los correos al jefe y al mentor de las inscripciones nuevas; después, la copia a Google.
  await avisarInscripcionesNuevas();
  const r = await respaldarAcademy();
  return NextResponse.json({ ok: r.ok, ...(r.ok ? {} : { mensaje: r.mensaje }) });
}
