import { NextResponse, type NextRequest } from "next/server";
import { enviar } from "@/lib/correo";

/*
 * Formularios de la página ASTRA World de la web (astrabolivia.org/programas/astra-world):
 * postular a una beca, proponer una alianza, pedir un taller o feria, Space Camps y Olimpiadas.
 * No guarda nada: manda un correo al equipo (CORREO_ASTRA_WORLD o la cuenta que envía, GMAIL_USUARIO)
 * con "Responder" dirigido a quien llenó el formulario. Ruta pública (middleware).
 */

const TIPOS = {
  beca: "Postulación a beca",
  alianza: "Propuesta de alianza",
  taller: "Pedido de taller o feria",
  camp: "Space Camps y Olimpiadas",
} as const;
type Tipo = keyof typeof TIPOS;

/** Campos que se aceptan, con su etiqueta en el correo (en este orden). */
const ETIQUETAS: Record<string, string> = {
  nombre: "Nombre",
  correo: "Correo",
  celular: "Celular",
  departamento: "Departamento",
  estudiante: "Estudiante",
  edad: "Edad",
  colegio: "Colegio y curso",
  tipo_beca: "Beca",
  institucion: "Institución",
  tipo_institucion: "Tipo",
  cargo: "Cargo",
  actividad: "Actividad",
  participantes: "Participantes",
  fecha: "Fecha tentativa",
};

/** Webs que pueden mandar el formulario: el dominio oficial, localhost y las vistas previas de astra-web en Vercel. */
function origenPermitido(origen: string | null): string | null {
  if (!origen) return null;
  try {
    const { hostname } = new URL(origen);
    if (
      hostname === "astrabolivia.org" ||
      hostname === "www.astrabolivia.org" ||
      hostname === "localhost" ||
      /^astra-web[a-z0-9-]*\.vercel\.app$/.test(hostname)
    )
      return origen;
  } catch {}
  return null;
}

function cabeceras(request: NextRequest): HeadersInit {
  const origen = origenPermitido(request.headers.get("origin"));
  return origen
    ? { "Access-Control-Allow-Origin": origen, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" }
    : {};
}

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cabeceras(request) });
}

const limpiar = (v: unknown, max = 200) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export async function POST(request: NextRequest) {
  const h = cabeceras(request);
  const responder = (cuerpo: object, status = 200) => NextResponse.json(cuerpo, { status, headers: h });

  let datos: Record<string, unknown>;
  try {
    datos = await request.json();
  } catch {
    return responder({ ok: false, error: "datos inválidos" }, 400);
  }

  // Trampa para robots: si llenaron el campo oculto, se responde "ok" sin enviar nada.
  if (limpiar(datos.sitio_web)) return responder({ ok: true });

  const tipo = datos.tipo as Tipo;
  if (!(tipo in TIPOS)) return responder({ ok: false, error: "tipo de solicitud desconocido" }, 400);

  const nombre = limpiar(datos.nombre, 120);
  const correo = limpiar(datos.correo, 160);
  const celular = limpiar(datos.celular, 30);
  if (!nombre || !celular || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))
    return responder({ ok: false, error: "faltan tu nombre, un correo válido o tu celular" }, 400);

  const filas: [string, string][] = Object.entries(ETIQUETAS)
    .map(([clave, etiqueta]) => [etiqueta, limpiar(datos[clave])] as [string, string])
    .filter(([, v]) => v);
  const mensaje = typeof datos.mensaje === "string" ? datos.mensaje.trim().slice(0, 2000) : "";

  const para = process.env.CORREO_ASTRA_WORLD || process.env.GMAIL_USUARIO;
  if (!para || !process.env.GMAIL_CLAVE_APP) return responder({ ok: false, error: "el envío de correos no está configurado" }, 503);

  const quien = limpiar(datos.estudiante) || limpiar(datos.institucion) || nombre;
  await enviar({
    para,
    asunto: `ASTRA World · ${TIPOS[tipo]}: ${quien}`,
    nombre: "equipo de ASTRA",
    intro: `Llegó una solicitud desde la página **ASTRA World** de la web.`,
    titulo: TIPOS[tipo],
    descripcion: mensaje || null,
    filas,
    boton: { texto: "Abrir el portal", ruta: "" },
    responderA: correo,
  });

  return responder({ ok: true });
}
