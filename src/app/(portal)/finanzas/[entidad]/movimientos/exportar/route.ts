import { NextResponse, type NextRequest } from "next/server";
import { estaEnArea } from "@/lib/formato";
import { FACTURAS, METODOS, SELECT_MOVIMIENTO, categoriaDe, entidad, esCaja, esGiro, finDeMes, opcion, textoEvento, type Movimiento } from "@/lib/finanzas";
import { obtenerSesion } from "@/lib/sesion";

/** Descarga los movimientos de un mes de una entidad en CSV, que se abre con Excel. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ entidad: string }> }) {
  const caja = (await params).entidad;
  if (!esCaja(caja)) return new NextResponse("Entidad no encontrada", { status: 404 });
  const { supabase, perfil } = await obtenerSesion();
  const { data: area } = await supabase.from("areas").select("id").eq("clave", "finanzas").maybeSingle();
  if (!area || !estaEnArea(perfil, area.id)) {
    return new NextResponse("Sin permiso", { status: 403 });
  }
  const mesParam = request.nextUrl.searchParams.get("mes") ?? "";
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(mesParam) ? mesParam : new Date().toISOString().slice(0, 7);

  const { data } = await supabase
    .from("fin_movimientos")
    .select(SELECT_MOVIMIENTO)
    .eq("caja", caja)
    .gte("fecha", `${mes}-01`)
    .lt("fecha", finDeMes(mes))
    .order("fecha");
  const filas = (data ?? []) as unknown as Movimiento[];

  const celda = (v: string | number | null | undefined) => {
    const t = String(v ?? "");
    return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const numero = (n: number) => Number(n).toFixed(2).replace(".", ",");
  const encabezado = ["Fecha", "Entidad", "Tipo", "Concepto", "Categoría", "Área", "Evento", "Ingreso (Bs)", "Gasto (Bs)", "Factura", "N.º factura", "Método", "Notas"];
  const lineas = filas.map((m) =>
    [
      m.fecha,
      entidad(m.caja).texto,
      esGiro(m) ? (m.tipo === "ingreso" ? "Giro recibido" : "Giro enviado") : m.tipo === "ingreso" ? "Ingreso" : "Gasto",
      m.concepto,
      categoriaDe(m.caja, m.tipo, m.categoria),
      m.area?.nombre ?? "General",
      m.evento ? textoEvento(m.evento) : "",
      m.tipo === "ingreso" ? numero(m.monto) : "",
      m.tipo === "gasto" ? numero(m.monto) : "",
      opcion(FACTURAS, m.factura).texto,
      m.nro_factura,
      opcion(METODOS, m.metodo).texto,
      m.notas,
    ]
      .map(celda)
      .join(";"),
  );
  // BOM + punto y coma: Excel en español lo abre con acentos y columnas correctas.
  const csv = "﻿" + [encabezado.join(";"), ...lineas].join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="finanzas-${caja}-${mes}.csv"`,
    },
  });
}
