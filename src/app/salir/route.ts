import { NextResponse, type NextRequest } from "next/server";
import { crearCliente } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const supabase = await crearCliente();
  await supabase.auth.signOut();
  const destino = request.nextUrl.clone();
  destino.pathname = "/login";
  destino.search = request.nextUrl.searchParams.get("motivo") === "inactivo" ? "?motivo=inactivo" : "";
  return NextResponse.redirect(destino);
}
