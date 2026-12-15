import "server-only";
import nodemailer from "nodemailer";
import { fecha, fechaHora, textoPrioridad } from "./formato";
import type { Prioridad } from "./tipos";

/*
 * Correos del portal, enviados desde una cuenta de Gmail de ASTRA.
 * Variables en Vercel:
 *   GMAIL_USUARIO     correo de Gmail que envía (ej. astrabolivia@gmail.com)
 *   GMAIL_CLAVE_APP   "contraseña de aplicación" de Google (16 letras), tipo Secret
 *   URL_PORTAL        link que va en el correo (por defecto, astrabolivia.org/gerencia)
 * Si faltan GMAIL_USUARIO o GMAIL_CLAVE_APP, no se envía nada y el portal sigue funcionando.
 */

const URL_PORTAL = (process.env.URL_PORTAL || "https://astrabolivia.org/gerencia").replace(/\/$/, "");

const escapar = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const bsTexto = (n: number) =>
  `Bs ${Number(n).toLocaleString("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export type Correo = {
  para: string | string[];
  asunto: string;
  nombre: string;
  /** Frase de introducción; lo que va entre ** se resalta en rojo. */
  intro: string;
  titulo: string;
  descripcion?: string | null;
  filas: [string, string][];
  boton: { texto: string; ruta: string };
  /** Segundo botón, más discreto (ej.: "Ver la tarea"). */
  botonSecundario?: { texto: string; ruta: string };
  /** Si se indica, "Responder" en el correo le escribe a esta dirección (p. ej. quien llenó un formulario de la web). */
  responderA?: string;
};

/** Arma y envía un correo con la identidad del portal. Nunca lanza errores. */
export async function enviar(c: Correo): Promise<void> {
  const usuario = process.env.GMAIL_USUARIO;
  const clave = process.env.GMAIL_CLAVE_APP?.replace(/\s/g, "");
  if (!usuario || !clave) {
    console.warn("[correo] Faltan GMAIL_USUARIO o GMAIL_CLAVE_APP: no se envió el aviso.");
    return;
  }
  const link = `${URL_PORTAL}${c.boton.ruta}`;
  const primerNombre = c.nombre.split(/\s+/)[0] || c.nombre;
  const introHtml = escapar(c.intro).replace(/\*\*(.+?)\*\*/g, '<b style="color:#b5403a">$1</b>');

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
    <p style="margin:0 0 20px;font-size:15px;color:#5d6178">${introHtml}</p>
    <h1 style="margin:0 0 12px;font-size:22px;line-height:1.2;text-transform:uppercase;font-weight:800">${escapar(c.titulo)}</h1>
    ${c.descripcion ? `<p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#5d6178;white-space:pre-line">${escapar(c.descripcion)}</p>` : ""}
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px;margin-bottom:24px">
      ${c.filas
        .map(
          ([k, v]) =>
            `<tr><td style="padding:6px 0;color:#5d6178;width:120px">${escapar(k)}</td><td style="padding:6px 0;font-weight:600">${escapar(v)}</td></tr>`,
        )
        .join("")}
    </table>
    <a href="${link}" style="display:inline-block;background:#000422;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 24px;border-radius:999px">${escapar(c.boton.texto)}</a>
    ${c.botonSecundario ? `<a href="${URL_PORTAL}${c.botonSecundario.ruta}" style="display:inline-block;margin-left:8px;color:#000422;text-decoration:none;font-weight:700;font-size:15px;padding:11px 22px;border-radius:999px;border:1px solid #c9ccd9">${escapar(c.botonSecundario.texto)}</a>` : ""}
  </td></tr>
  <tr><td style="padding:16px 28px;border-top:1px solid #e4e6ee;font-size:12px;color:#5d6178">
    ${c.responderA ? `Si respondes a este correo, le llega a ${escapar(c.responderA)}.` : "Este es un aviso automático del portal interno de ASTRA Bolivia. No respondas a este correo."}
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

  const texto = [
    `Hola, ${primerNombre}:`,
    "",
    c.intro.replace(/\*\*/g, ""),
    "",
    c.titulo,
    ...(c.descripcion ? ["", c.descripcion] : []),
    "",
    ...c.filas.map(([k, v]) => `${k}: ${v}`),
    "",
    `${c.boton.texto}: ${link}`,
    ...(c.botonSecundario ? [`${c.botonSecundario.texto}: ${URL_PORTAL}${c.botonSecundario.ruta}`] : []),
  ].join("\n");

  try {
    const transporte = nodemailer.createTransport({ service: "gmail", auth: { user: usuario, pass: clave } });
    await transporte.sendMail({
      from: { name: "Portal ASTRA Bolivia", address: usuario },
      to: c.para,
      subject: c.asunto,
      ...(c.responderA ? { replyTo: c.responderA } : {}),
      text: texto,
      html,
    });
  } catch (e) {
    // Un correo fallido nunca debe romper lo que la persona estaba guardando.
    console.error("[correo] No se pudo enviar el aviso:", e);
  }
}

// ---------- Tareas ----------

type AvisoTarea = {
  para: string;
  nombre: string;
  asignadoPor: string;
  /** Si no es el responsable principal: "Responsable 2", "Apoyo 1"… */
  grado?: string;
  tarea: {
    id: string;
    titulo: string;
    descripcion: string | null;
    area: string | null;
    fecha_entrega: string | null;
    prioridad: Prioridad;
  };
  /** Ruta firmada para confirmar que la recibió (avisa a quien la asignó). */
  rutaRecibido?: string;
};

export async function avisarTareaAsignada(aviso: AvisoTarea): Promise<void> {
  const { tarea } = aviso;
  await enviar({
    para: aviso.para,
    asunto: aviso.grado ? `Te sumaron a una tarea (${aviso.grado}): ${tarea.titulo}` : `Nueva tarea asignada: ${tarea.titulo}`,
    nombre: aviso.nombre,
    intro: aviso.grado
      ? `Te sumaron a una tarea del portal interno como **${aviso.grado}**.`
      : "Tienes una **nueva tarea asignada** en el portal interno.",
    titulo: tarea.titulo,
    descripcion: tarea.descripcion,
    filas: [
      ["Área", tarea.area ?? "—"],
      ["Entrega", tarea.fecha_entrega ? fecha(tarea.fecha_entrega) : "Sin fecha"],
      ["Prioridad", textoPrioridad(tarea.prioridad).texto],
      ["Asignada por", aviso.asignadoPor],
    ],
    ...(aviso.rutaRecibido
      ? { boton: { texto: "✓ Marcar como recibida", ruta: aviso.rutaRecibido }, botonSecundario: { texto: "Ver la tarea", ruta: `/tareas/${tarea.id}` } }
      : { boton: { texto: "Ver la tarea", ruta: `/tareas/${tarea.id}` } }),
  });
}

/** A quien asignó la tarea: la persona confirmó que la recibió. */
export async function avisarTareaRecibida(aviso: { para: string; nombre: string; quien: string; tarea: { id: string; titulo: string; area: string | null } }): Promise<void> {
  await enviar({
    para: aviso.para,
    asunto: `✓ ${aviso.quien} recibió la tarea: ${aviso.tarea.titulo}`,
    nombre: aviso.nombre,
    intro: `**${aviso.quien}** confirmó que recibió la tarea y leyó el aviso.`,
    titulo: aviso.tarea.titulo,
    filas: [
      ["Área", aviso.tarea.area ?? "—"],
      ["Recibida", fechaHora(new Date().toISOString())],
    ],
    boton: { texto: "Ver la tarea", ruta: `/tareas/${aviso.tarea.id}` },
  });
}

// ---------- Eventos ----------

/** A todo el equipo: se cargó un evento nuevo en ASTRA. Un correo por persona. */
export async function avisarEventoNuevo(aviso: {
  para: { email: string; nombre: string }[];
  cargadoPor: string;
  evento: { titulo: string; tipo: string; area: string; fecha: string; fecha_fin: string | null; hora: string | null; lugar: string | null; descripcion: string | null };
  ruta: string;
}): Promise<void> {
  const e = aviso.evento;
  const cuando = e.fecha_fin && e.fecha_fin !== e.fecha ? `${fecha(e.fecha)} al ${fecha(e.fecha_fin)}` : fecha(e.fecha);
  for (const p of aviso.para) {
    await enviar({
      para: p.email,
      asunto: `Nuevo evento en ASTRA: ${e.titulo} (${fecha(e.fecha)})`,
      nombre: p.nombre,
      intro: `Hay un **nuevo evento** en ASTRA. Para que todo el equipo esté al tanto.`,
      titulo: e.titulo,
      descripcion: e.descripcion,
      filas: [
        ["Cuándo", e.hora ? `${cuando} · ${e.hora.slice(0, 5)}` : cuando],
        ...(e.lugar ? ([["Dónde", e.lugar]] as [string, string][]) : []),
        ["Tipo", e.tipo],
        ["Área", e.area],
        ["Lo cargó", aviso.cargadoPor],
      ],
      boton: { texto: "Ver en el portal", ruta: aviso.ruta },
    });
  }
}

// ---------- Solicitudes de fondos ----------

type DatosSolicitud = {
  concepto: string;
  detalle: string | null;
  monto: number;
  tipo: string;
  area: string | null;
};

/** A Finanzas: alguien pidió fondos. */
export async function avisarSolicitudNueva(aviso: {
  para: { email: string; nombre: string }[];
  solicitante: string;
  solicitud: DatosSolicitud;
  /** Entidad que pagaría (ASTRA, OAS, Patiño) y la ruta de sus solicitudes. */
  entidad?: { texto: string; ruta: string };
}): Promise<void> {
  const s = aviso.solicitud;
  for (const p of aviso.para) {
    await enviar({
      para: p.email,
      asunto: `Nueva solicitud de fondos: ${s.concepto} (${bsTexto(s.monto)})`,
      nombre: p.nombre,
      intro: `${aviso.solicitante} hizo una **solicitud de fondos** que espera revisión.`,
      titulo: s.concepto,
      descripcion: s.detalle,
      filas: [
        ["Monto", bsTexto(s.monto)],
        ["Tipo", s.tipo],
        ["Área", s.area ?? "—"],
        ...(aviso.entidad ? [["Fondos de", aviso.entidad.texto] as [string, string]] : []),
        ["Pidió", aviso.solicitante],
      ],
      boton: { texto: "Revisar la solicitud", ruta: aviso.entidad?.ruta ?? "/finanzas/astra/solicitudes" },
    });
  }
}

/** A quien la pidió: su solicitud fue aprobada, rechazada o pagada. */
export async function avisarSolicitudRevisada(aviso: {
  para: string;
  nombre: string;
  estado: "aprobada" | "rechazada" | "pagada";
  revisadoPor: string;
  comentario: string | null;
  solicitud: DatosSolicitud;
}): Promise<void> {
  const s = aviso.solicitud;
  const palabra = { aprobada: "aprobada", rechazada: "rechazada", pagada: "pagada" }[aviso.estado];
  await enviar({
    para: aviso.para,
    asunto: `Tu solicitud fue ${palabra}: ${s.concepto}`,
    nombre: aviso.nombre,
    intro: `Tu solicitud de fondos fue **${palabra}**.`,
    titulo: s.concepto,
    descripcion: aviso.comentario ? `Comentario de Finanzas: ${aviso.comentario}` : null,
    filas: [
      ["Monto", bsTexto(s.monto)],
      ["Estado", palabra[0].toUpperCase() + palabra.slice(1)],
      ["Revisó", aviso.revisadoPor],
    ],
    boton: { texto: "Ver mis solicitudes", ruta: "/solicitudes" },
  });
}

/** Aviso genérico de Marketing (publicaciones, guiones, sesiones de grabación). */
export async function avisarMarketing(aviso: {
  para: { email: string; nombre: string }[];
  asunto: string;
  intro: string;
  titulo: string;
  descripcion?: string | null;
  filas: [string, string][];
  boton: { texto: string; ruta: string };
  botonSecundario?: { texto: string; ruta: string };
}): Promise<void> {
  for (const p of aviso.para) {
    await enviar({ ...aviso, para: p.email, nombre: p.nombre });
  }
}

// ---------- Inventario ----------

type DatosPedidoInv = {
  numero: number;
  tipo: string;
  nombre: string;
  cantidad: string;
  area: string | null;
  motivo: string | null;
  comentario: string | null;
  evento: string | null;
};

/**
 * Avisos de pedidos de inventario.
 * nuevo → a quienes controlan esa área (o a los admins si es General).
 * aprobado / rechazado / atendido → a quien hizo el pedido.
 */
export async function avisarPedidoInventario(aviso: {
  para: { email: string; nombre: string }[];
  aviso: "nuevo" | "aprobado" | "rechazado" | "atendido";
  quien: string;
  atendidoComo?: string;
  pedido: DatosPedidoInv;
}): Promise<void> {
  const p = aviso.pedido;
  const ref = `Pedido N.º ${p.numero}`;
  const textos = {
    nuevo: { asunto: `Pedido de inventario: ${p.tipo.toLowerCase()} ${p.nombre}`, intro: `**${aviso.quien}** hizo un pedido de inventario que te toca revisar.`, boton: "Revisar el pedido", ruta: "/inventario/control" },
    aprobado: { asunto: `Tu pedido de inventario fue aprobado: ${p.nombre}`, intro: `**${aviso.quien}** aprobó tu pedido de inventario.`, boton: "Ver mis pedidos", ruta: "/inventario/pedidos" },
    rechazado: { asunto: `Tu pedido de inventario no fue aprobado: ${p.nombre}`, intro: `**${aviso.quien}** no aprobó tu pedido de inventario.`, boton: "Ver mis pedidos", ruta: "/inventario/pedidos" },
    atendido: { asunto: `Tu pedido de inventario está listo: ${p.nombre}`, intro: `Tu pedido de inventario quedó **${(aviso.atendidoComo ?? "listo").toLowerCase()}** (lo registró ${aviso.quien}).`, boton: "Ver mis pedidos", ruta: "/inventario/pedidos" },
  }[aviso.aviso];
  for (const persona of aviso.para) {
    await enviar({
      para: persona.email,
      asunto: textos.asunto,
      nombre: persona.nombre,
      intro: textos.intro,
      titulo: `${p.tipo}: ${p.nombre}`,
      descripcion: p.motivo,
      filas: [
        ["Pedido", ref],
        ["Cantidad", p.cantidad],
        ["Área", p.area ?? "General"],
        ...(p.evento ? ([["Evento", p.evento]] as [string, string][]) : []),
        ...(p.comentario ? ([["Comentario", p.comentario]] as [string, string][]) : []),
      ],
      boton: { texto: textos.boton, ruta: textos.ruta },
    });
  }
}
