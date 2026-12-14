import "server-only";
import { cursosDe, mentoresDe, nombreTipo, tituloGrupo } from "./academy-opciones";
import { crearClienteAdmin } from "./supabase/server";

/**
 * Conexión del portal con Google Drive y Sheets de la cuenta de ASTRA (direccion.general@astrabolivia.org).
 *
 * · El admin pulsa "Conectar con Google" (Equipo) y acepta una sola vez. Google entrega un "refresh token"
 *   que se guarda en la tabla google_conexion, que solo lee el servidor (service role).
 * · Permiso pedido: drive.file = el portal solo ve y cambia las carpetas y archivos que él mismo crea
 *   (no lee el resto del Drive de ASTRA).
 * · Variables en Vercel: GOOGLE_CLIENT_ID (Config) y GOOGLE_CLIENT_SECRET (Secret). Opcional: GOOGLE_DOMINIO.
 */

export const DOMINIO_GOOGLE = (process.env.GOOGLE_DOMINIO ?? "astrabolivia.org").toLowerCase();
const CUENTA_SUGERIDA = `direccion.general@${DOMINIO_GOOGLE}`;
const ALCANCES = ["openid", "email", "https://www.googleapis.com/auth/drive.file"];
const DRIVE = "https://www.googleapis.com/drive/v3";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const CARPETA = "application/vnd.google-apps.folder";
const HOJA = "application/vnd.google-apps.spreadsheet";

export const googleConfigurado = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const urlCarpeta = (id: string) => `https://drive.google.com/drive/folders/${id}`;
export const urlHoja = (id: string) => `https://docs.google.com/spreadsheets/d/${id}`;

export type Conexion = {
  cuenta: string;
  refresh_token: string;
  carpeta_raiz_id: string | null;
  hoja_academy_id: string | null;
  respaldo_pendiente: boolean;
  ultimo_respaldo: string | null;
  ultimo_error: string | null;
  conectado_en: string;
};

export async function leerConexion(): Promise<Conexion | null> {
  const { data } = await crearClienteAdmin().from("google_conexion").select("*").eq("id", 1).maybeSingle();
  return (data as Conexion | null) ?? null;
}

/** Datos de la conexión que se pueden mostrar al admin (sin el token). */
export async function estadoGoogle() {
  const c = await leerConexion();
  if (!c) return null;
  return {
    cuenta: c.cuenta,
    carpeta: c.carpeta_raiz_id ? urlCarpeta(c.carpeta_raiz_id) : null,
    hoja: c.hoja_academy_id ? urlHoja(c.hoja_academy_id) : null,
    ultimoRespaldo: c.ultimo_respaldo,
    ultimoError: c.ultimo_error,
    conectadoEn: c.conectado_en,
  };
}

// ---------------------------------------------------------------------
// OAuth
// ---------------------------------------------------------------------
export function urlAutorizacion(redirectUri: string, state: string) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: ALCANCES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
    hd: DOMINIO_GOOGLE,
    login_hint: CUENTA_SUGERIDA,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

/** Cambia el código de Google por los tokens. Devuelve el correo de la cuenta y el refresh token. */
export async function canjearCodigo(code: string, redirectUri: string) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const j = (await r.json()) as { access_token?: string; refresh_token?: string; id_token?: string; scope?: string; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`Google no aceptó el código (${j.error ?? r.status}).`);
  // El id_token llega directo de Google por HTTPS: basta con leer su contenido.
  const datos = j.id_token ? JSON.parse(Buffer.from(j.id_token.split(".")[1], "base64url").toString("utf8")) : {};
  const email = String(datos.email ?? "").toLowerCase();
  return { email, dominio: String(datos.hd ?? email.split("@")[1] ?? "").toLowerCase(), refreshToken: j.refresh_token ?? "", accessToken: j.access_token, alcances: j.scope ?? "" };
}

// Token de acceso (dura ~1 hora): se guarda en memoria mientras sirva.
let cache: { token: string; vence: number; refresh: string } | null = null;

async function tokenDeAcceso(c: Conexion) {
  if (cache && cache.refresh === c.refresh_token && cache.vence > Date.now() + 60_000) return cache.token;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: c.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const j = (await r.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!r.ok || !j.access_token) {
    throw new Error(j.error === "invalid_grant" ? "Google quitó el permiso: vuelve a pulsar «Conectar con Google»." : `Google no respondió (${j.error ?? r.status}).`);
  }
  cache = { token: j.access_token, vence: Date.now() + (j.expires_in ?? 3600) * 1000, refresh: c.refresh_token };
  return j.access_token;
}

class ErrorGoogle extends Error {
  constructor(public estado: number, mensaje: string) {
    super(mensaje);
  }
}

async function google<T>(token: string, url: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (!r.ok) {
    const texto = await r.text().catch(() => "");
    throw new ErrorGoogle(r.status, `Google respondió ${r.status}: ${texto.slice(0, 200)}`);
  }
  return (r.status === 204 ? undefined : await r.json()) as T;
}

// ---------------------------------------------------------------------
// Drive: carpetas
// ---------------------------------------------------------------------
async function crearEnDrive(token: string, nombre: string, tipo: string, padre?: string | null) {
  const r = await google<{ id: string }>(token, `${DRIVE}/files?supportsAllDrives=true&fields=id`, {
    method: "POST",
    body: JSON.stringify({ name: nombre, mimeType: tipo, ...(padre ? { parents: [padre] } : {}) }),
  });
  return r.id;
}

async function existeEnDrive(token: string, id: string) {
  try {
    const r = await google<{ trashed?: boolean }>(token, `${DRIVE}/files/${id}?supportsAllDrives=true&fields=id,trashed`);
    return !r.trashed;
  } catch (e) {
    if (e instanceof ErrorGoogle && (e.estado === 404 || e.estado === 403)) return false;
    throw e;
  }
}

/** Carpeta "Portal ASTRA" (la crea si no está o si la borraron). */
async function carpetaRaiz(token: string, c: Conexion) {
  if (c.carpeta_raiz_id && (await existeEnDrive(token, c.carpeta_raiz_id))) return c.carpeta_raiz_id;
  const id = await crearEnDrive(token, "Portal ASTRA", CARPETA);
  const admin = crearClienteAdmin();
  await admin.from("google_conexion").update({ carpeta_raiz_id: id }).eq("id", 1);
  await admin.from("google_carpetas").delete().neq("clave", ""); // las subcarpetas viejas quedaron en la raíz anterior
  c.carpeta_raiz_id = id;
  return id;
}

/**
 * Carpeta del portal por clave (p. ej. "academy", "arl/pruebas/<id>"), dentro de su carpeta madre.
 * Se crea la primera vez y se recuerda en google_carpetas.
 */
export async function asegurarCarpeta(clave: string, nombre: string, madre?: { clave: string; nombre: string }) {
  const c = await leerConexion();
  if (!c || !googleConfigurado()) throw new Error("Google no está conectado.");
  const token = await tokenDeAcceso(c);
  return carpetaConToken(token, c, clave, nombre, madre);
}

async function carpetaConToken(token: string, c: Conexion, clave: string, nombre: string, madre?: { clave: string; nombre: string }) {
  const admin = crearClienteAdmin();
  const { data } = await admin.from("google_carpetas").select("drive_id").eq("clave", clave).maybeSingle();
  if (data?.drive_id && (await existeEnDrive(token, data.drive_id as string))) return data.drive_id as string;
  const padre = madre ? await carpetaConToken(token, c, madre.clave, madre.nombre) : await carpetaRaiz(token, c);
  const id = await crearEnDrive(token, nombre, CARPETA, padre);
  await admin.from("google_carpetas").upsert({ clave, drive_id: id }, { onConflict: "clave" });
  return id;
}

/** Al conectar: crea "Portal ASTRA" y una carpeta por área. */
export async function prepararDrive() {
  const c = await leerConexion();
  if (!c) throw new Error("Google no está conectado.");
  const token = await tokenDeAcceso(c);
  await carpetaRaiz(token, c);
  const { data: areas } = await crearClienteAdmin().from("areas").select("id, nombre, clave").order("nombre");
  for (const a of areas ?? []) await carpetaConToken(token, c, `area/${a.id}`, a.nombre as string);
}

// ---------------------------------------------------------------------
// Sheets: respaldo de Academy
// ---------------------------------------------------------------------
const PESTANAS = ["Presencial", "Virtual", "Grupos"] as const;

async function hojaAcademy(token: string, c: Conexion) {
  if (c.hoja_academy_id && (await existeEnDrive(token, c.hoja_academy_id))) return c.hoja_academy_id;
  const { data: academy } = await crearClienteAdmin().from("areas").select("id, nombre").eq("clave", "academy").maybeSingle();
  const carpeta = academy ? await carpetaConToken(token, c, `area/${academy.id}`, academy.nombre as string) : await carpetaRaiz(token, c);
  const id = await crearEnDrive(token, "Academy · Inscripciones (respaldo del portal)", HOJA, carpeta);
  // Pestañas: la primera se renombra; las otras se agregan. Fila 1 congelada (encabezados).
  const info = await google<{ sheets: { properties: { sheetId: number } }[] }>(token, `${SHEETS}/${id}?fields=sheets.properties.sheetId`);
  const primera = info.sheets[0].properties.sheetId;
  await google(token, `${SHEETS}/${id}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        { updateSheetProperties: { properties: { sheetId: primera, title: PESTANAS[0], gridProperties: { frozenRowCount: 1 } }, fields: "title,gridProperties.frozenRowCount" } },
        ...PESTANAS.slice(1).map((title) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } })),
      ],
    }),
  });
  await crearClienteAdmin().from("google_conexion").update({ hoja_academy_id: id }).eq("id", 1);
  c.hoja_academy_id = id;
  return id;
}

type Fila = (string | number | boolean | null)[];

const fechaBo = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-BO", { timeZone: "America/La_Paz", dateStyle: "short", timeStyle: "short" }) : "";
const edad = (f: string | null) => {
  if (!f) return "";
  const n = new Date(f);
  const hoy = new Date();
  let a = hoy.getFullYear() - n.getFullYear();
  if (hoy.getMonth() < n.getMonth() || (hoy.getMonth() === n.getMonth() && hoy.getDate() < n.getDate())) a--;
  return a;
};
const si = (b: boolean) => (b ? "Sí" : "No");

/** Arma las filas de las tres pestañas con lo que hay hoy en la base. */
async function filasAcademy(): Promise<Record<(typeof PESTANAS)[number], Fila[]>> {
  const admin = crearClienteAdmin();
  const [{ data: ins }, { data: grupos }] = await Promise.all([
    admin
      .from("ac_inscripciones")
      .select("*, grupo:ac_grupos!ac_inscripciones_grupo_id_fkey(tipo, cursos, programa, colegio, nivel, nombre, dias, horario, sede, mentor:perfiles!ac_grupos_mentor_id_fkey(id, nombre, email), otros:ac_grupo_mentores(perfil:perfiles(id, nombre, email)))")
      .order("creado_en"),
    admin.from("ac_grupos").select("*, mentor:perfiles!ac_grupos_mentor_id_fkey(id, nombre, email), otros:ac_grupo_mentores(perfil:perfiles(id, nombre, email)), inscritos:ac_inscripciones!ac_inscripciones_grupo_id_fkey(estado)").order("colegio").order("nivel"),
  ]);
  type P = { id: string; nombre: string; email: string };
  type G = {
    tipo: string; cursos: string[]; programa: string; colegio: string; nivel: string | null; nombre: string; dias: string; horario: string; sede: string;
    mentor: P | null; otros: { perfil: P | null }[];
  } | null;
  const mentor = (g: G) => (g ? mentoresDe(g).map((m) => m.nombre || m.email).join(", ") : "");

  const presencial: Fila[] = [
    ["Fecha", "Estado", "Quiere", "Colegio", "Curso", "Grupo", "Nombre del grupo", "Días", "Horario", "Sede", "Mentor", "Nombres", "Apellidos", "Edad", "Fecha de nacimiento", "Ciudad", "Mamá/papá/tutor", "Parentesco", "Celular (WhatsApp)", "Correo", "Salud", "Autoriza fotos", "Cómo nos conoció", "Notas", "ID"],
  ];
  const virtual: Fila[] = [
    ["Fecha", "Nombres", "Apellidos", "Edad", "Fecha de nacimiento", "Ciudad", "Colegio", "Curso", "Mamá/papá/tutor", "Parentesco", "Celular (WhatsApp)", "Correo", "Correo de la cuenta", "Cómo nos conoció", "ID"],
  ];
  for (const i of ins ?? []) {
    const g = i.grupo as unknown as G;
    if (i.modalidad === "presencial") {
      presencial.push([
        fechaBo(i.creado_en), i.estado, nombreTipo(i.oferta), i.est_colegio, i.est_curso, g ? tituloGrupo(g) : "", g?.nombre ?? "", g?.dias ?? "", g?.horario ?? "", g?.sede ?? "", mentor(g),
        i.est_nombres, i.est_apellidos, edad(i.est_fecha_nacimiento), i.est_fecha_nacimiento ?? "", i.est_ciudad,
        i.es_adulto ? "(se inscribió solo/a)" : i.tut_nombre, i.tut_parentesco, i.tut_celular, i.tut_correo, i.salud, si(i.autoriza_fotos), i.como_nos_conocio, i.notas, i.id,
      ]);
    } else {
      virtual.push([
        fechaBo(i.creado_en), i.est_nombres, i.est_apellidos, edad(i.est_fecha_nacimiento), i.est_fecha_nacimiento ?? "", i.est_ciudad, i.est_colegio, i.est_curso,
        i.es_adulto ? "(se inscribió solo/a)" : i.tut_nombre, i.tut_parentesco, i.tut_celular, i.tut_correo, i.est_correo, i.como_nos_conocio, i.id,
      ]);
    }
  }
  const tablaGrupos: Fila[] = [["Tipo", "Colegio o lugar", "Cursos", "Programa", "Nombre del grupo", "Días", "Horario", "Sede", "Edades", "Cupo", "Inscritos", "Mentores", "Inicio", "Fin", "Abierto"]];
  for (const g of grupos ?? []) {
    const inscritos = ((g.inscritos ?? []) as { estado: string }[]).filter((x) => x.estado === "asignada" || x.estado === "confirmada").length;
    const edades = g.edad_min != null || g.edad_max != null ? `${g.edad_min ?? ""}–${g.edad_max ?? ""}` : "";
    tablaGrupos.push([nombreTipo(g.tipo), g.colegio, cursosDe(g), g.programa, g.nombre, g.dias, g.horario, g.sede, edades, g.cupo ?? "", inscritos, mentor(g as G), g.inicio ?? "", g.fin ?? "", si(g.abierto)]);
  }
  return { Presencial: presencial, Virtual: virtual, Grupos: tablaGrupos };
}

/**
 * Copia las inscripciones y los grupos de Academy en la hoja de Google (reescribe las pestañas).
 * Sin "forzar", solo trabaja si hubo cambios desde el último respaldo.
 */
export async function respaldarAcademy({ forzar = false } = {}): Promise<{ ok: boolean; mensaje: string }> {
  if (!googleConfigurado()) return { ok: false, mensaje: "Falta configurar Google en Vercel." };
  const admin = crearClienteAdmin();
  const c = await leerConexion();
  if (!c) return { ok: false, mensaje: "Google no está conectado." };
  // "Tomar" el trabajo: si otro respaldo ya lo tomó o no hay cambios, no se hace nada.
  const { data: tomado } = await (forzar
    ? admin.from("google_conexion").update({ respaldo_pendiente: false }).eq("id", 1).select("id")
    : admin.from("google_conexion").update({ respaldo_pendiente: false }).eq("id", 1).eq("respaldo_pendiente", true).select("id"));
  if (!tomado?.length) return { ok: true, mensaje: "Sin cambios desde el último respaldo." };
  try {
    const token = await tokenDeAcceso(c);
    const hoja = await hojaAcademy(token, c);
    const filas = await filasAcademy();
    await google(token, `${SHEETS}/${hoja}/values:batchClear`, {
      method: "POST",
      body: JSON.stringify({ ranges: PESTANAS.map((p) => `'${p}'`) }),
    });
    await google(token, `${SHEETS}/${hoja}/values:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: PESTANAS.map((p) => ({ range: `'${p}'!A1`, values: filas[p].map((f) => f.map((v) => v ?? "")) })),
      }),
    });
    await admin.from("google_conexion").update({ ultimo_respaldo: new Date().toISOString(), ultimo_error: null }).eq("id", 1);
    return { ok: true, mensaje: "Respaldo al día en Google Sheets." };
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : "Error desconocido";
    await admin.from("google_conexion").update({ respaldo_pendiente: true, ultimo_error: mensaje.slice(0, 300) }).eq("id", 1);
    console.error("[google] respaldo de Academy:", mensaje);
    return { ok: false, mensaje };
  }
}

// ---------------------------------------------------------------------
// Acceso para otros módulos (p. ej. las carpetas de las publicaciones de Marketing)
// ---------------------------------------------------------------------
export const DRIVE_API = DRIVE;
export const DRIVE_SUBIDA = "https://www.googleapis.com/upload/drive/v3";

/** Token y ayudas de Drive de la cuenta conectada. null si Google no está conectado. */
export async function sesionDrive() {
  const c = await leerConexion();
  if (!c || !googleConfigurado()) return null;
  const token = await tokenDeAcceso(c);
  return {
    token,
    pedir: <T,>(url: string, init?: RequestInit) => google<T>(token, url, init),
    carpeta: (clave: string, nombre: string, madre?: { clave: string; nombre: string }) => carpetaConToken(token, c, clave, nombre, madre),
    existe: (id: string) => existeEnDrive(token, id),
  };
}
