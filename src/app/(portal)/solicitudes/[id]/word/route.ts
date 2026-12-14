import { NextResponse } from "next/server";
import { ESTADOS_SOLICITUD, FACTURAS, SELECT_SOLICITUD, TIPOS_SOLICITUD, bs, entidad, opcion, textoEvento, type Solicitud } from "@/lib/finanzas";
import { fecha, nombreDe } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { ANCHO_UTIL, descargaWord, documentoWord, firmas, montoEnLetras, parrafo, subtitulo, tabla, texto, titulo } from "@/lib/word";

/** Descarga una solicitud de fondos en Word, con el membrete de ASTRA. La ve quien puede verla en el portal (RLS). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("No encontrada", { status: 404 });
  const { supabase } = await obtenerSesion();
  const { data } = await supabase.from("fin_solicitudes").select(SELECT_SOLICITUD).eq("id", id).maybeSingle();
  if (!data) return new NextResponse("No encontrada o sin permiso", { status: 404 });
  const s = data as unknown as Solicitud;

  const numero = s.id.slice(0, 8).toUpperCase();
  const estado = opcion(ESTADOS_SOLICITUD, s.estado).texto;
  const k = 2900;
  const fila = (a: string, b: string) => [{ t: a, negrita: true, fondo: "F2F3F7" }, { t: b }];

  const cuerpo = [
    titulo("Solicitud de fondos", `N.º ${numero} · ${fecha(s.creado_en)}`),
    subtitulo("Datos de la solicitud"),
    tabla(
      [k, ANCHO_UTIL - k],
      [
        fila("Solicitante", nombreDe(s.solicitante)),
        fila("Área", s.area?.nombre ?? "General"),
        fila("Tipo", opcion(TIPOS_SOLICITUD, s.tipo).texto),
        fila("Fondos de", `${entidad(s.caja).texto} (${entidad(s.caja).nombre})`),
        fila("Concepto", s.concepto),
        fila("Monto", bs(s.monto)),
        fila("Son", montoEnLetras(Number(s.monto))),
        fila("Factura", opcion(FACTURAS, s.factura).texto),
        ...(s.fecha_necesaria ? [fila("Lo necesita para", fecha(s.fecha_necesaria))] : []),
        ...(s.evento ? [fila("Evento", textoEvento(s.evento))] : []),
      ],
      { encabezado: false },
    ),
    ...(s.detalle ? [subtitulo("Detalle"), texto(s.detalle)] : []),
    subtitulo("Revisión de Finanzas"),
    tabla(
      [k, ANCHO_UTIL - k],
      [
        fila("Estado", estado),
        ...(s.revisor ? [fila("Revisó", `${nombreDe(s.revisor)}${s.revisado_en ? ` · ${fecha(s.revisado_en)}` : ""}`)] : []),
        ...(s.comentario ? [fila("Comentario", s.comentario)] : []),
        ...(s.pagado_en ? [fila("Pagada el", fecha(s.pagado_en))] : []),
      ],
      { encabezado: false },
    ),
    firmas([
      { nombre: nombreDe(s.solicitante), cargo: "Solicitante" },
      { nombre: s.revisor ? nombreDe(s.revisor) : "", cargo: "Finanzas · ASTRA Bolivia" },
    ]),
    parrafo({ textos: [{ t: `Documento generado desde el Portal de Gerencia de ASTRA Bolivia el ${fecha(new Date().toISOString())}.`, tam: 8, color: "8A8FA3", cursiva: true }], alinear: "center", antes: 360 }),
  ].join("");

  const doc = await documentoWord(cuerpo, { titulo: `Solicitud de fondos ${numero}` });
  return descargaWord(doc, `Solicitud-${numero}-${s.concepto.slice(0, 40)}.docx`);
}
