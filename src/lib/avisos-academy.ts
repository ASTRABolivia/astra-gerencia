import "server-only";
import nodemailer from "nodemailer";
import { SELECT_GRUPO, cursosDe, edad, fechasGrupo, lugarYCursos, mentoresDe, nombreTipo, textoGrupo, textoHorario, tituloGrupo, type Grupo, type Inscripcion } from "./academy-opciones";
import { enviar } from "./correo";
import { fecha, nombreDe } from "./formato";
import { crearClienteAdmin } from "./supabase/server";

/*
 * Correos de Academy:
 *  · Inscripción nueva → al jefe de Academy (o a los admins si no hay) y a los mentores del grupo.
 *  · Estudiante confirmado → a la mamá, papá o tutor, con todos sus datos y los de la clase.
 *  · Mentor asignado a un grupo → al mentor, con el horario, el lugar, los estudiantes y sus cuidados de salud.
 * Nunca lanzan errores: si un correo falla, lo que se estaba guardando sigue igual.
 */

type Persona = { id: string; email: string; nombre: string };
type GrupoConMentor = Grupo & { mentor: Persona | null };
const SELECT_GRUPO_AVISO = SELECT_GRUPO;
const nombresMentores = (g: GrupoConMentor) => mentoresDe(g).map(nombreDe).join(", ");

const sinSalud = (s: string) => !s.trim() || /^(ning[uú]n[oa]?|nada|no|n\/a|-)\.?$/i.test(s.trim());

async function jefesAcademy(): Promise<Persona[]> {
  const admin = crearClienteAdmin();
  const { data } = await admin
    .from("miembros_area")
    .select("perfil:perfiles!inner(id, email, nombre, activo), area:areas!inner(clave)")
    .eq("rol_area", "jefe")
    .eq("area.clave", "academy")
    .eq("perfil.activo", true);
  let para = ((data ?? []) as unknown as { perfil: Persona }[]).map((j) => j.perfil);
  if (!para.length) {
    const { data: admins } = await admin.from("perfiles").select("id, email, nombre").eq("rol", "admin").eq("activo", true);
    para = (admins ?? []) as Persona[];
  }
  return para.filter((p) => p.email);
}

function filasGrupo(g: GrupoConMentor | null): [string, string][] {
  if (!g) return [["Grupo", "Por ubicar (no hay grupo con cupo para su colegio y curso)"]];
  if (g.tipo === "taller") return [["Taller", tituloGrupo(g).replace(/^Taller · /, "")], ["Lugar y cursos", lugarYCursos(g)], ["Horario", textoHorario(g)], ...(fechasGrupo(g) ? ([["Fechas", fechasGrupo(g)]] as [string, string][]) : []), ["Mentores", mentoresDe(g).length ? nombresMentores(g) : "Sin asignar"]];
  return [
    ["Grupo", tituloGrupo(g)],
    ["Horario", textoGrupo(g)],
    ...(fechasGrupo(g) ? ([["Fechas", fechasGrupo(g)]] as [string, string][]) : []),
    ["Mentor", mentoresDe(g).length ? nombresMentores(g) : "Sin asignar"],
  ];
}

// ---------------------------------------------------------------------------
// 1. Inscripciones nuevas (las llama /api/respaldo después de cada inscripción)
// ---------------------------------------------------------------------------

/** Avisa al jefe y al mentor de cada inscripción presencial que todavía no se avisó. */
export async function avisarInscripcionesNuevas(): Promise<number> {
  try {
    const admin = crearClienteAdmin();
    // Se "reclaman" de una vez para no avisar dos veces si llegan dos llamadas juntas.
    const { data } = await admin
      .from("ac_inscripciones")
      .update({ avisado_en: new Date().toISOString() })
      .is("avisado_en", null)
      .eq("modalidad", "presencial")
      .select("*");
    const nuevas = (data ?? []) as Inscripcion[];
    if (!nuevas.length) return 0;
    const jefes = await jefesAcademy();
    for (const i of nuevas) await avisarInscripcion(i, jefes);
    return nuevas.length;
  } catch (e) {
    console.error("[academy] Error avisando inscripciones nuevas:", e);
    return 0;
  }
}

/** Correo al jefe de Academy y al mentor del grupo sobre una inscripción (también al moverla de grupo). */
export async function avisarInscripcion(i: Inscripcion, jefes?: Persona[], soloMentor = false, quienMueve?: string) {
  try {
    const admin = crearClienteAdmin();
    const { data: g } = i.grupo_id ? await admin.from("ac_grupos").select(SELECT_GRUPO_AVISO).eq("id", i.grupo_id).maybeSingle() : { data: null };
    const grupo = g as unknown as GrupoConMentor | null;
    const destinatarios = new Map<string, Persona>();
    if (!soloMentor) for (const j of jefes ?? (await jefesAcademy())) destinatarios.set(j.email, j);
    const mentores = grupo ? mentoresDe(grupo) : [];
    for (const m of mentores) if (m.email && m.id !== quienMueve) destinatarios.set(m.email, m);
    if (!destinatarios.size) return;
    const anios = edad(i.est_fecha_nacimiento);
    const estudiante = `${i.est_nombres} ${i.est_apellidos}`;
    for (const p of destinatarios.values()) {
      const esMentor = mentores.some((m) => m.id === p.id);
      await enviar({
        para: p.email,
        nombre: nombreDe(p),
        asunto: grupo ? `Nuevo estudiante por confirmar: ${estudiante} (${tituloGrupo(grupo)})` : `Nueva inscripción por ubicar: ${estudiante}`,
        intro: esMentor
          ? soloMentor
            ? "Hay **un estudiante nuevo en tu grupo** de ASTRA Academy."
            : "Se inscribió **un estudiante nuevo en tu grupo** de ASTRA Academy. El jefe de Academy lo confirmará."
          : grupo
            ? "Llegó **una inscripción nueva** y quedó en un grupo, **por confirmar**."
            : "Llegó **una inscripción nueva** que todavía **no tiene grupo**.",
        titulo: estudiante,
        filas: [
          ["Quiere", nombreTipo(i.oferta)],
          ["Colegio y curso", `${i.est_colegio} · ${i.est_curso}`],
          ...(anios != null ? ([["Edad", `${anios} años`]] as [string, string][]) : []),
          ...filasGrupo(grupo),
          ["Familia", i.es_adulto ? "Se inscribió solo/a" : `${i.tut_nombre} (${i.tut_parentesco})`],
          ["WhatsApp", i.tut_celular],
          ["Salud", sinSalud(i.salud) ? "Sin alergias ni cuidados" : i.salud],
        ],
        boton: { texto: esMentor ? "Ver su perfil" : "Ver y confirmar", ruta: `/academy/estudiantes/${i.id}` },
      });
    }
  } catch (e) {
    console.error("[academy] Error avisando una inscripción:", e);
  }
}

// ---------------------------------------------------------------------------
// 2. Estudiante confirmado → correo a la familia (con la identidad de ASTRA Academy)
// ---------------------------------------------------------------------------

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function tabla(titulo: string, filas: [string, string][]) {
  return `<h2 style="margin:24px 0 8px;font-size:15px;text-transform:uppercase;letter-spacing:.5px;color:#2f8a76">${escapar(titulo)}</h2>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px">${filas
    .map(([k, v]) => `<tr><td style="padding:5px 0;color:#566074;width:150px;vertical-align:top">${escapar(k)}</td><td style="padding:5px 0;font-weight:600">${escapar(v)}</td></tr>`)
    .join("")}</table>`;
}

export async function avisarFamiliaConfirmada(inscripcionId: string) {
  try {
    const usuario = process.env.GMAIL_USUARIO;
    const clave = process.env.GMAIL_CLAVE_APP?.replace(/\s/g, "");
    if (!usuario || !clave) return console.warn("[correo] Faltan GMAIL_USUARIO o GMAIL_CLAVE_APP: no se avisó a la familia.");
    const admin = crearClienteAdmin();
    const { data } = await admin.from("ac_inscripciones").select("*").eq("id", inscripcionId).maybeSingle();
    const i = data as Inscripcion | null;
    if (!i?.tut_correo || !i.grupo_id) return;
    const { data: g } = await admin.from("ac_grupos").select(SELECT_GRUPO_AVISO).eq("id", i.grupo_id).maybeSingle();
    const grupo = g as unknown as GrupoConMentor | null;
    if (!grupo) return;

    const saludo = i.es_adulto ? i.est_nombres : i.tut_nombre.split(/\s+/)[0] || i.tut_nombre;
    const estudiante = `${i.est_nombres} ${i.est_apellidos}`;
    const clase: [string, string][] = [
      ["Clase", grupo.tipo === "taller" ? (grupo.nombre.trim() ? `Taller: ${grupo.nombre.trim()}` : "Taller") : "Curso modular"],
      ...(grupo.tipo !== "taller" && grupo.nombre ? ([["Grupo", grupo.nombre]] as [string, string][]) : []),
      ["Lugar", grupo.colegio || grupo.programa],
      ...(cursosDe(grupo) ? ([["Cursos del grupo", cursosDe(grupo)]] as [string, string][]) : []),
      ["Días", grupo.dias || "Por confirmar"],
      ["Horario", grupo.horario || "Por confirmar"],
      ...(grupo.sede ? ([["Sede o aula", grupo.sede]] as [string, string][]) : []),
      ...(grupo.inicio ? ([["Primera clase", fecha(grupo.inicio)]] as [string, string][]) : []),
      ...(grupo.fin ? ([["Última clase", fecha(grupo.fin)]] as [string, string][]) : []),
      [mentoresDe(grupo).length > 1 ? "Mentores" : "Mentor(a)", mentoresDe(grupo).length ? nombresMentores(grupo) : "Te lo confirmaremos pronto"],
    ];
    const datosEstudiante: [string, string][] = [
      ["Nombre", estudiante],
      ["Fecha de nacimiento", i.est_fecha_nacimiento ? fecha(i.est_fecha_nacimiento) : "—"],
      ["Colegio", i.est_colegio],
      ["Curso", i.est_curso],
      ["Ciudad", i.est_ciudad],
      ["Salud", sinSalud(i.salud) ? "Sin alergias ni cuidados" : i.salud],
      ["Fotos y videos", i.autoriza_fotos ? "Autoriza" : "No autoriza"],
    ];
    const datosFamilia: [string, string][] = i.es_adulto
      ? [["Celular (WhatsApp)", i.tut_celular], ["Correo", i.tut_correo]]
      : [["Nombre", i.tut_nombre], ["Parentesco", i.tut_parentesco], ["Celular (WhatsApp)", i.tut_celular], ["Correo", i.tut_correo]];

    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f4f8fb;font-family:Helvetica,Arial,sans-serif;color:#0c1225">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f8fb;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
  <tr><td style="background:#0c1225;padding:22px 28px">
    <span style="color:#ffffff;font-size:20px;font-weight:800">ASTRA <span style="color:#44ae97">ACADEMY</span></span>
    <div style="color:#c5cce0;font-size:12px;margin-top:4px">by ASTRA Bolivia</div>
  </td></tr>
  <tr><td style="padding:28px">
    <p style="margin:0 0 6px;font-size:15px">Hola, ${escapar(saludo)}:</p>
    <h1 style="margin:8px 0 12px;font-size:22px;line-height:1.25">¡${escapar(i.est_nombres)} ya es parte de ASTRA Academy! 🚀</h1>
    <p style="margin:0;font-size:15px;line-height:1.5;color:#566074">Confirmamos su lugar en el grupo. Aquí están los datos de la clase y los que nos diste al inscribirte: <b>revísalos</b> y, si algo está mal, responde a este correo para corregirlo.</p>
    ${tabla("La clase", clase)}
    ${tabla("Datos del estudiante", datosEstudiante)}
    ${tabla(i.es_adulto ? "Contacto" : "Mamá, papá o tutor", datosFamilia)}
    <p style="margin:24px 0 0;font-size:14px;line-height:1.5;color:#566074">Te escribiremos por WhatsApp con cualquier novedad. ¡Nos vemos en clase!</p>
  </td></tr>
  <tr><td style="padding:16px 28px;border-top:1px solid #dfe7ee;font-size:12px;color:#566074">ASTRA Academy · Formación STEM y aeroespacial · astrabolivia.org/academy</td></tr>
</table></td></tr></table></body></html>`;
    const texto = [
      `Hola, ${saludo}:`,
      "",
      `¡${i.est_nombres} ya es parte de ASTRA Academy!`,
      "Revisa los datos y, si algo está mal, responde a este correo.",
      "",
      "LA CLASE",
      ...clase.map(([k, v]) => `${k}: ${v}`),
      "",
      "DATOS DEL ESTUDIANTE",
      ...datosEstudiante.map(([k, v]) => `${k}: ${v}`),
      "",
      i.es_adulto ? "CONTACTO" : "MAMÁ, PAPÁ O TUTOR",
      ...datosFamilia.map(([k, v]) => `${k}: ${v}`),
    ].join("\n");
    const transporte = nodemailer.createTransport({ service: "gmail", auth: { user: usuario, pass: clave } });
    await transporte.sendMail({
      from: { name: "ASTRA Academy", address: usuario },
      replyTo: usuario,
      to: i.tut_correo,
      subject: `${i.est_nombres} está confirmado/a en ASTRA Academy · ${tituloGrupo(grupo)}`,
      text: texto,
      html,
    });
  } catch (e) {
    console.error("[academy] No se pudo avisar a la familia:", e);
  }
}

// ---------------------------------------------------------------------------
// 3. Mentor asignado a un grupo
// ---------------------------------------------------------------------------

/** Correo a los mentores que se acaban de asignar a un grupo (no a quien hizo el cambio). */
export async function avisarMentorAsignado(grupoId: string, para: string[], quienAsigna?: string) {
  try {
    const admin = crearClienteAdmin();
    const [{ data: g }, { data: alumnos }] = await Promise.all([
      admin.from("ac_grupos").select(SELECT_GRUPO_AVISO).eq("id", grupoId).maybeSingle(),
      admin.from("ac_inscripciones").select("est_nombres, est_apellidos, salud, estado").eq("grupo_id", grupoId).in("estado", ["asignada", "confirmada"]).order("est_apellidos"),
    ]);
    const grupo = g as unknown as GrupoConMentor | null;
    if (!grupo) return;
    const destinatarios = mentoresDe(grupo).filter((m) => para.includes(m.id) && m.id !== quienAsigna && m.email);
    if (!destinatarios.length) return;
    const lista = (alumnos ?? []) as { est_nombres: string; est_apellidos: string; salud: string; estado: string }[];
    const cuidados = lista.filter((a) => !sinSalud(a.salud));
    const otros = (yo: Persona) => mentoresDe(grupo).filter((m) => m.id !== yo.id).map(nombreDe);
    for (const mentor of destinatarios) await enviar({
      para: mentor.email,
      nombre: nombreDe(mentor),
      asunto: `Eres mentor(a) de ${tituloGrupo(grupo)} en ASTRA Academy`,
      intro: grupo.tipo === "taller" ? "Te asignaron **un taller de ASTRA Academy**. Aquí están sus detalles." : "Te asignaron **un grupo de ASTRA Academy**. Aquí están sus detalles.",
      titulo: tituloGrupo(grupo),
      descripcion: cuidados.length
        ? `Alergias o cuidados de salud:\n${cuidados.map((a) => `• ${a.est_nombres} ${a.est_apellidos}: ${a.salud}`).join("\n")}`
        : lista.length
          ? "Ningún estudiante del grupo reportó alergias ni cuidados de salud."
          : null,
      filas: [
        ["Lugar", grupo.colegio || grupo.programa],
        ...(cursosDe(grupo) ? ([["Cursos", cursosDe(grupo)]] as [string, string][]) : []),
        ...(grupo.edad_min != null || grupo.edad_max != null ? ([["Edades", `${grupo.edad_min ?? "…"} a ${grupo.edad_max ?? "…"} años`]] as [string, string][]) : []),
        ["Días", grupo.dias || "Por definir"],
        ["Horario", grupo.horario || "Por definir"],
        ...(grupo.sede ? ([["Sede o aula", grupo.sede]] as [string, string][]) : []),
        ...(grupo.inicio ? ([["Empieza", fecha(grupo.inicio)]] as [string, string][]) : []),
        ...(grupo.fin ? ([["Termina", fecha(grupo.fin)]] as [string, string][]) : []),
        ["Estudiantes", `${lista.length}${grupo.cupo != null ? ` de ${grupo.cupo}` : ""} (${lista.filter((a) => a.estado === "confirmada").length} confirmados)`],
        ["Con alergias o cuidados", cuidados.length ? `${cuidados.length}` : "Ninguno"],
        ...(otros(mentor).length ? ([["Otros mentores", otros(mentor).join(", ")]] as [string, string][]) : []),
      ],
      boton: { texto: "Ver mi grupo", ruta: `/academy/grupos/${grupo.id}` },
    });
  } catch (e) {
    console.error("[academy] No se pudo avisar al mentor:", e);
  }
}
