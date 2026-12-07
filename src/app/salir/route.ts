import { NextResponse, type NextRequest } from "next/server";
import { crearCliente } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const supabase = await crearCliente();
  await supabase.auth.signOut();
  const motivo = request.nextUrl.searchParams.get("motivo") === "inactivo" ? "?motivo=inactivo" : "";
  return NextResponse.redirect(new URL(`/gerencia/login${motivo}`, request.url));
}
