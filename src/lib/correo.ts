import "server-only";
import nodemailer from "nodemailer";
import { fecha, textoPrioridad } from "./formato";
import type { Prioridad } from "./tipos";

/*
 * Correos del portal, enviados desde una cuenta de Gmail de ASTRA.
 * Variables en Vercel:
 *   GMAIL_USUARIO     correo de Gmail que envía (ej. astrabolivia@gmail.com)
 *   GMAIL_CLAVE_APP   "contraseña de aplicación" de Google (16 letras), tipo Secret
 *   URL_PORTAL        link que va en el correo (por defecto, el de Vercel)
 * Si faltan GMAIL_USUARIO o GMAIL_CLAVE_APP, no se envía nada y el portal sigue funcionando.
 */

const URL_PORTAL = (process.env.URL_PORTAL || "https://astra-gerencia-r193.vercel.app/gerencia").replace(/\/$/, "");

type AvisoTarea = {
  para: string;
  nombre: string;
  asignadoPor: string;
  tarea: {
    id: string;
    titulo: string;
    descripcion: string | null;
    area: string | null;
    fecha_entrega: string | null;
    prioridad: Prioridad;
  };
};

const escapar = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function avisarTareaAsignada(aviso: AvisoTarea): Promise<void> {
  const usuario = process.env.GMAIL_USUARIO;
  const clave = process.env.GMAIL_CLAVE_APP?.replace(/\s/g, "");
  if (!usuario || !clave) {
    console.warn("[correo] Faltan GMAIL_USUARIO o GMAIL_CLAVE_APP: no se envió el aviso.");
    return;
  }

  const { tarea } = aviso;
  const link = `${URL_PORTAL}/tareas/${tarea.id}`;
  const primerNombre = aviso.nombre.split(/\s+/)[0] || aviso.nombre;
  const entrega = tarea.fecha_entrega ? fecha(tarea.fecha_entrega) : "Sin fecha";
  const prioridad = textoPrioridad(tarea.prioridad).texto;

  const filas: [string, string][] = [
    ["Área", tarea.area ?? "—"],
    ["Entrega", entrega],
    ["Prioridad", prioridad],
    ["Asignada por", aviso.asignadoPor],
  ];

  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f6f7fb;font-family:Helvetica,Arial,sans-serif;color:#000422">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f7fb;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
  <tr><td style="background:#000422;padding:24px 28px">
    <img src="${URL_PORTAL}/logo-astra.png" alt="ASTRA Bolivia" width="44" height="44" style="vertical-align:middle;border:0">
    <span style="color:#ffffff;font-size:18px;font-weight:800;letter-spacing:.5px;vertical-align:middle;margin-left:10px">ASTRA BOLIVIA</span>
    <div style="color:#f6d18b;font-size:13px;margin-top:8px">Portal de Gerencia</div>
  </td></tr>
  <tr><td style="padding:28px">
    <p style="margin:0 0 6px;font-size:15px">Hola, ${escapar(primerNombre)}:</p>
    <p style="margin:0 0 20px;font-size:15px;color:#5d6178">Tienes una <b style="color:#b5403a">nueva tarea asignada</b> en el portal interno.</p>
    <h1 style="margin:0 0 12px;font-size:22px;line-height:1.2;text-transform:uppercase;font-weight:800">${escapar(tarea.titulo)}</h1>
    ${tarea.descripcion ? `<p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#5d6178;white-space:pre-line">${escapar(tarea.descripcion)}</p>` : ""}
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px;margin-bottom:24px">
      ${filas
        .map(
          ([k, v]) =>
            `<tr><td style="padding:6px 0;color:#5d6178;width:120px">${k}</td><td style="padding:6px 0;font-weight:600">${escapar(v)}</td></tr>`,
        )
        .join("")}
    </table>
    <a href="${link}" style="display:inline-block;background:#000422;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 24px;border-radius:999px">Ver la tarea</a>
  </td></tr>
  <tr><td style="padding:16px 28px;border-top:1px solid #e4e6ee;font-size:12px;color:#5d6178">
    Este es un aviso automático del portal interno de ASTRA Bolivia. No respondas a este correo.
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

  const texto = [
    `Hola, ${primerNombre}:`,
    "",
    "Tienes una nueva tarea asignada en el portal interno de ASTRA Bolivia.",
    "",
    tarea.titulo,
    ...(tarea.descripcion ? ["", tarea.descripcion] : []),
    "",
    ...filas.map(([k, v]) => `${k}: ${v}`),
    "",
    `Ver la tarea: ${link}`,
  ].join("\n");

  try {
    const transporte = nodemailer.createTransport({ service: "gmail", auth: { user: usuario, pass: clave } });
    await transporte.sendMail({
      from: { name: "Portal ASTRA Bolivia", address: usuario },
      to: aviso.para,
      subject: `Nueva tarea asignada: ${tarea.titulo}`,
      text: texto,
      html,
    });
  } catch (e) {
    // Un correo fallido nunca debe romper la creación o edición de la tarea.
    console.error("[correo] No se pudo enviar el aviso:", e);
  }
}
