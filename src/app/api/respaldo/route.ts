import { NextResponse } from "next/server";
import { respaldarAcademy } from "@/lib/google";

/**
 * La plataforma ASTRA Academy llama aquí después de cada inscripción. Es pública a propósito: no recibe datos,
 * solo copia a la hoja de Google lo que cambió (si no cambió nada, no hace nada).
 */
export async function POST() {
  const r = await respaldarAcademy();
  return NextResponse.json({ ok: r.ok });
}
