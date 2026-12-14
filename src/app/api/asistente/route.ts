import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { GUIA_PORTAL } from "@/lib/asistente/guia";
import { herramientasAsistente } from "@/lib/asistente/herramientas";
import { fecha, hoy, nombreDe, textoRoles } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";

export const maxDuration = 60;

/** Modelo del asistente. Se cambia con la variable ASISTENTE_MODELO en Vercel, sin tocar el código. */
const MODELO = process.env.ASISTENTE_MODELO || "claude-haiku-5-5";
const MAX_MENSAJES = 20;
const MAX_LARGO = 2000;

type MensajeChat = { rol: "usuario" | "asistente"; texto: string };

const responder = (texto: string, status = 200) => NextResponse.json({ texto }, { status });

export async function POST(request: NextRequest) {
  // Solo desde el propio portal (otro sitio no puede usar el asistente a nombre de alguien).
  const origen = request.headers.get("origin");
  const anfitrion = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origen && anfitrion && new URL(origen).host !== anfitrion) return responder("No permitido.", 403);

  if (!process.env.ANTHROPIC_API_KEY) return responder("El asistente todavía no está configurado. Avísale al administrador.", 503);

  const sesion = await obtenerSesion();
  const { perfil } = sesion;

  let cuerpo: { mensajes?: MensajeChat[]; ruta?: string };
  try {
    cuerpo = await request.json();
  } catch {
    return responder("No entendí el mensaje.", 400);
  }
  const lista = Array.isArray(cuerpo.mensajes) ? cuerpo.mensajes.slice(-MAX_MENSAJES) : [];
  const mensajes: Anthropic.Beta.Messages.BetaMessageParam[] = lista
    .filter((m) => (m.rol === "usuario" || m.rol === "asistente") && typeof m.texto === "string" && m.texto.trim())
    .map((m) => ({ role: m.rol === "usuario" ? "user" : "assistant", content: m.texto.slice(0, MAX_LARGO) }));
  // La conversación debe empezar y terminar con la persona.
  while (mensajes.length && mensajes[0].role !== "user") mensajes.shift();
  if (!mensajes.length || mensajes[mensajes.length - 1].role !== "user") return responder("Escribe tu pregunta.", 400);

  const ruta = typeof cuerpo.ruta === "string" ? cuerpo.ruta.slice(0, 200) : "/";
  const contexto = [
    `Hoy es ${fecha(hoy())} (hora de Bolivia).`,
    `Estás hablando con ${nombreDe(perfil)}. Su rol: ${textoRoles(perfil)}.`,
    `Ahora está en la página ${ruta} del portal.`,
  ].join("\n");

  // Corta antes del límite de 60 s de Vercel.
  const client = new Anthropic({ timeout: 45_000, maxRetries: 1 });
  try {
    const final = await client.beta.messages.toolRunner({
      model: MODELO,
      max_tokens: 4000,
      max_iterations: 6,
      output_config: { effort: "low" },
      // La guía va primero y fija (se guarda en caché); el contexto de la persona, después.
      system: [
        { type: "text", text: GUIA_PORTAL, cache_control: { type: "ephemeral" } },
        { type: "text", text: contexto },
      ],
      tools: herramientasAsistente(sesion),
      messages: mensajes,
    });

    if (final.stop_reason === "refusal") {
      return responder("No puedo ayudar con eso. Si es sobre el portal, prueba a preguntarlo de otra forma.");
    }
    const texto = final.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join("\n")
      .trim();
    if (!texto) return responder("No pude armar una respuesta. ¿Puedes preguntarlo de otra forma?");
    return responder(final.stop_reason === "max_tokens" ? `${texto}\n\n(La respuesta quedó cortada; pídeme que continúe.)` : texto);
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return responder("Hay muchas consultas en este momento. Intenta de nuevo en un minuto.", 429);
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      console.error("Asistente: la clave de Anthropic no es válida o no tiene permiso", error.message);
      return responder("El asistente no está disponible por un problema de configuración. Avísale al administrador.", 503);
    }
    if (error instanceof Anthropic.APIError) {
      console.error(`Asistente: error ${error.status} de la API de Anthropic`, error.message);
      return responder("El asistente tuvo un problema. Intenta de nuevo en un momento.", 502);
    }
    console.error("Asistente: error inesperado", error);
    return responder("El asistente tuvo un problema. Intenta de nuevo en un momento.", 500);
  }
}
