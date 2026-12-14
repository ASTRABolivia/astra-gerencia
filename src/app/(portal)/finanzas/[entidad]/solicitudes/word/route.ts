import { NextResponse, type NextRequest } from "next/server";
import { ESTADOS_SOLICITUD, SELECT_SOLICITUD, TIPOS_SOLICITUD, bs, entidad, esCaja, finDeMes, opcion, suma, type Solicitud } from "@/lib/finanzas";
import { estaEnArea, fecha, nombreDe } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { ANCHO_UTIL, descargaWord, documentoWord, firmas, montoEnLetras, parrafo, subtitulo, tabla, texto, titulo } from "@/lib/word";

const NOMBRE_MES = (mes: string) =>
  new Intl.DateTimeFormat("es-BO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-01T00:00:00Z`));

/** Reporte de solicitudes de una entidad en Word, con el membrete de ASTRA (solo Finanzas y admin). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ entidad: string }> }) {
  const caja = (await params).entidad;
  if (!esCaja(caja)) return new NextResponse("Entidad no encontrada", { status: 404 });
  const { supabase, perfil } = await obtenerSesion();
  const { data: area } = await supabase.from("areas").select("id").eq("clave", "finanzas").maybeSingle();
  if (!area || !estaEnArea(perfil, area.id)) return new NextResponse("Sin permiso", { status: 403 });

  const sp = request.nextUrl.searchParams;
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.get("mes") ?? "") ? sp.get("mes")! : null;
  const estadoParam = sp.get("estado") ?? "";
  const estado = ESTADOS_SOLICITUD.some((e) => e.valor === estadoParam) ? estadoParam : null;

  let consulta = supabase.from("fin_solicitudes").select(SELECT_SOLICITUD).eq("caja", caja).order("creado_en");
  if (mes) consulta = consulta.gte("creado_en", `${mes}-01`).lt("creado_en", finDeMes(mes));
  if (estado) consulta = consulta.eq("estado", estado);
  const { data } = await consulta;
  const lista = (data ?? []) as unknown as Solicitud[];
  const e = entidad(caja);

  const periodo = mes ? NOMBRE_MES(mes) : "todas las fechas";
  const filtro = estado ? opcion(ESTADOS_SOLICITUD, estado).texto.toLowerCase() : "todos los estados";

  const resumen = ESTADOS_SOLICITUD.map((x) => {
    const de = lista.filter((s) => s.estado === x.valor);
    return [{ t: x.texto }, { t: String(de.length), alinear: "center" as const }, { t: bs(suma(de)), alinear: "right" as const }];
  }).filter((_, i) => !estado || ESTADOS_SOLICITUD[i].valor === estado);

  const anchos = [1150, 1700, 2550, 1300, 1150, 1490];
  const detalle = [
    [{ t: "Fecha" }, { t: "Solicitante" }, { t: "Concepto" }, { t: "Área" }, { t: "Estado" }, { t: "Monto (Bs)", alinear: "right" as const }],
    ...lista.map((s) => [
      { t: fecha(s.creado_en) },
      { t: nombreDe(s.solicitante) },
      { t: `${s.concepto}\n${opcion(TIPOS_SOLICITUD, s.tipo).texto}` },
      { t: s.area?.nombre ?? "General" },
      { t: opcion(ESTADOS_SOLICITUD, s.estado).texto },
      { t: bs(s.monto).replace("Bs ", ""), alinear: "right" as const },
    ]),
    [{ t: "" }, { t: "" }, { t: "TOTAL", negrita: true }, { t: "" }, { t: `${lista.length}`, negrita: true }, { t: bs(suma(lista)).replace("Bs ", ""), negrita: true, alinear: "right" as const }].map((c) => ({ ...c, fondo: "F2F3F7" })),
  ];

  const cuerpo = [
    titulo("Reporte de solicitudes de fondos", `${e.texto} (${e.nombre}) · ${periodo} · ${filtro}`),
    subtitulo("Resumen"),
    tabla([4340, 2000, 3000], [[{ t: "Estado" }, { t: "Cantidad", alinear: "center" }, { t: "Monto", alinear: "right" }], ...resumen]),
    texto(`Total del reporte: ${bs(suma(lista))} (${montoEnLetras(suma(lista))}).`, { negrita: true }),
    subtitulo("Detalle"),
    lista.length ? tabla(anchos, detalle) : texto("No hay solicitudes con estos filtros."),
    firmas([{ nombre: nombreDe(perfil), cargo: "Finanzas · ASTRA Bolivia" }]),
    parrafo({ textos: [{ t: `Documento generado desde el Portal de Gerencia de ASTRA Bolivia el ${fecha(new Date().toISOString())}.`, tam: 8, color: "8A8FA3", cursiva: true }], alinear: "center", antes: 360 }),
  ].join("");

  const doc = await documentoWord(cuerpo, { titulo: `Solicitudes ${e.texto} ${periodo}` });
  return descargaWord(doc, `Solicitudes-${e.texto}-${mes ?? "todas"}${estado ? `-${estado}` : ""}.docx`);
}
