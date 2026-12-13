import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { googleConfigurado, urlAutorizacion } from "@/lib/google";
import { exigirAdmin } from "@/lib/sesion";

/** "Conectar con Google" (solo el admin): manda a Google para que la cuenta de ASTRA dé permiso. */
export async function GET(request: NextRequest) {
  await exigirAdmin();
  if (!googleConfigurado()) return NextResponse.redirect(new URL("/gerencia/equipo?google=sin-configurar#google", request.url));
  const estado = randomBytes(24).toString("base64url");
  const volver = new URL("/gerencia/google/conectado", request.url).toString();
  const r = NextResponse.redirect(urlAutorizacion(volver, estado));
  r.cookies.set("g_estado", estado, { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/gerencia/google", maxAge: 600 });
  return r;
}
