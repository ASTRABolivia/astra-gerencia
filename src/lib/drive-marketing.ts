import "server-only";
import { diaBolivia, fecha as fechaTexto, fechaHora, nombreDe } from "./formato";
import { DRIVE_API, DRIVE_SUBIDA, sesionDrive, urlCarpeta } from "./google";
import { ESTADOS_PIEZA, FORMATOS, MOMENTOS, PILARES, PROMOCIONA, REDES, hora5, op, type ArchivoPieza } from "./marketing-opciones";
import { crearClienteAdmin } from "./supabase/server";
import { ANCHO_UTIL, documentoWord, subtitulo, tabla, texto, titulo } from "./word";

/*
 * Carpeta de cada publicación de Marketing en el Drive de ASTRA:
 *   Portal ASTRA / Marketing / "dd/mm - Nombre de la publicación" /
 *       · los archivos de referencia que sube el equipo (documentos, imágenes, videos)
 *       · "Detalles - <nombre>.docx" con los datos de la publicación (membrete de ASTRA)
 * La carpeta se crea al subir el primer archivo y se comparte "cualquiera con el enlace puede ver",
 * para que todo el equipo abra los archivos desde el portal sin pedir acceso.
 * Los ids se guardan en google_carpetas (clave "mkt/pieza/<id>" y "mkt/pieza/<id>/word").
 */

const claveCarpeta = (id: string) => `mkt/pieza/${id}`;
const claveWord = (id: string) => `mkt/pieza/${id}/word`;
const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type PiezaDrive = {
  id: string;
  titulo: string;
  formato: string;
  pilar: string;
  promociona: string | null;
  aliado: string | null;
  redes: string[];
  ratios: string[];
  fecha: string | null;
  hora: string | null;
  fecha_entrega: string | null;
  colaboracion: string | null;
  etiquetas: string | null;
  referencia_link: string | null;
  momento: string | null;
  estado: string;
  copy: string | null;
  responsable: { nombre: string; email: string } | null;
  campana: { nombre: string } | null;
  evento: { titulo: string; fecha: string } | null;
};

/** "dd/mm - Nombre" con el día de publicación ("sin fecha - Nombre" si aún no tiene). */
export function nombreCarpetaPieza(p: { titulo: string; fecha: string | null }) {
  const dia = p.fecha ? `${p.fecha.slice(8, 10)}/${p.fecha.slice(5, 7)}` : "sin fecha";
  return `${dia} - ${p.titulo}`.slice(0, 200);
}

async function leerPieza(id: string): Promise<PiezaDrive | null> {
  const { data } = await crearClienteAdmin()
    .from("mkt_piezas")
    .select(
      "id, titulo, formato, pilar, promociona, aliado, redes, ratios, fecha, hora, fecha_entrega, colaboracion, etiquetas, referencia_link, momento, estado, copy, " +
        "responsable:perfiles!mkt_piezas_responsable_id_fkey(nombre, email), campana:iniciativas(nombre), evento:eventos(titulo, fecha)",
    )
    .eq("id", id)
    .maybeSingle();
  return (data as unknown as PiezaDrive | null) ?? null;
}

async function idGuardado(clave: string) {
  const { data } = await crearClienteAdmin().from("google_carpetas").select("drive_id").eq("clave", clave).maybeSingle();
  return (data?.drive_id as string | undefined) ?? null;
}

/** Carpeta de la publicación (la crea si hace falta, dentro de la carpeta de Marketing). */
async function carpetaDePieza(d: NonNullable<Awaited<ReturnType<typeof sesionDrive>>>, p: PiezaDrive) {
  const admin = crearClienteAdmin();
  const { data: mkt } = await admin.from("areas").select("id, nombre").eq("clave", "marketing").single();
  const antes = await idGuardado(claveCarpeta(p.id));
  const nombre = nombreCarpetaPieza(p);
  const id = await d.carpeta(claveCarpeta(p.id), nombre, { clave: `area/${mkt!.id}`, nombre: mkt!.nombre as string });
  if (id !== antes) {
    // Nueva: que se pueda ver con el enlace (si la política de Google Workspace no lo permite, se sigue igual).
    await d
      .pedir(`${DRIVE_API}/files/${id}/permissions?supportsAllDrives=true`, { method: "POST", body: JSON.stringify({ type: "anyone", role: "reader" }) })
      .catch((e) => console.warn("[drive] No se pudo compartir la carpeta con enlace:", e instanceof Error ? e.message : e));
  } else {
    // Ya existía: si cambió el nombre o la fecha de la publicación, se renombra.
    const actual = await d.pedir<{ name: string }>(`${DRIVE_API}/files/${id}?fields=name&supportsAllDrives=true`);
    if (actual.name !== nombre) await d.pedir(`${DRIVE_API}/files/${id}?supportsAllDrives=true`, { method: "PATCH", body: JSON.stringify({ name: nombre }) });
  }
  return id;
}

/**
 * Abre una subida directa a Drive (el navegador manda el archivo sin pasar por el portal, así no hay límite
 * de tamaño del servidor). Devuelve el enlace de subida que usa el navegador.
 */
export async function abrirSubida(piezaId: string, archivo: { nombre: string; tipo: string; tamano: number }, origen: string) {
  const d = await sesionDrive();
  if (!d) throw new Error("Google Drive no está conectado. Pide al admin que lo conecte en Equipo.");
  const p = await leerPieza(piezaId);
  if (!p) throw new Error("No se encontró la publicación.");
  const carpeta = await carpetaDePieza(d, p);
  const r = await fetch(`${DRIVE_SUBIDA}/files?uploadType=resumable&supportsAllDrives=true&fields=id`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${d.token}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": archivo.tipo || "application/octet-stream",
      "X-Upload-Content-Length": String(archivo.tamano),
      // Con el origen del portal, Google deja que el navegador suba a este enlace.
      Origin: origen,
    },
    body: JSON.stringify({ name: archivo.nombre, parents: [carpeta] }),
  });
  const url = r.headers.get("location");
  if (!r.ok || !url) throw new Error(`Google no abrió la subida (${r.status}).`);
  return url;
}

/** Sube un archivo chico pasando por el servidor (plan B si el navegador no puede subir directo). */
export async function subirPorServidor(piezaId: string, archivo: File) {
  const d = await sesionDrive();
  if (!d) throw new Error("Google Drive no está conectado.");
  const p = await leerPieza(piezaId);
  if (!p) throw new Error("No se encontró la publicación.");
  const carpeta = await carpetaDePieza(d, p);
  return subirMultipart(d.token, { name: archivo.name, parents: [carpeta] }, new Uint8Array(await archivo.arrayBuffer()), archivo.type || "application/octet-stream");
}

async function subirMultipart(token: string, meta: Record<string, unknown>, datos: Uint8Array, tipo: string, existente?: string) {
  const limite = `astra${Date.now().toString(36)}`;
  const cuerpo = Buffer.concat([
    Buffer.from(`--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${limite}\r\nContent-Type: ${tipo}\r\n\r\n`),
    Buffer.from(datos),
    Buffer.from(`\r\n--${limite}--`),
  ]);
  const url = existente
    ? `${DRIVE_SUBIDA}/files/${existente}?uploadType=multipart&supportsAllDrives=true&fields=id`
    : `${DRIVE_SUBIDA}/files?uploadType=multipart&supportsAllDrives=true&fields=id`;
  const r = await fetch(url, {
    method: existente ? "PATCH" : "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${limite}` },
    body: cuerpo,
  });
  if (!r.ok) throw new Error(`Google no guardó el archivo (${r.status}): ${(await r.text()).slice(0, 160)}`);
  return ((await r.json()) as { id: string }).id;
}

/** Datos de un archivo recién subido; comprueba que esté en la carpeta de esa publicación. */
export async function archivoSubido(piezaId: string, driveId: string) {
  const d = await sesionDrive();
  if (!d) throw new Error("Google Drive no está conectado.");
  const carpeta = await idGuardado(claveCarpeta(piezaId));
  const f = await d.pedir<{ id: string; name: string; mimeType: string; size?: string; webViewLink: string; parents?: string[] }>(
    `${DRIVE_API}/files/${encodeURIComponent(driveId)}?fields=id,name,mimeType,size,webViewLink,parents&supportsAllDrives=true`,
  );
  if (!carpeta || !f.parents?.includes(carpeta)) throw new Error("Ese archivo no es de esta publicación.");
  return { drive_id: f.id, nombre: f.name.slice(0, 255), tipo: f.mimeType, tamano: f.size ? Number(f.size) : null, url: f.webViewLink };
}

/** Manda un archivo a la papelera de Drive (se puede recuperar desde ahí 30 días). */
export async function aLaPapelera(driveId: string) {
  const d = await sesionDrive();
  if (!d) return;
  await d.pedir(`${DRIVE_API}/files/${encodeURIComponent(driveId)}?supportsAllDrives=true`, { method: "PATCH", body: JSON.stringify({ trashed: true }) });
}

/** Link de la carpeta de la publicación (si ya tiene). */
export async function carpetaPieza(piezaId: string) {
  const id = await idGuardado(claveCarpeta(piezaId));
  return id ? urlCarpeta(id) : null;
}

/**
 * Vuelve a escribir el Word de detalles y renombra la carpeta si cambió el nombre o la fecha.
 * Si la publicación todavía no tiene carpeta (nadie subió archivos), no hace nada.
 */
export async function actualizarDrivePieza(piezaId: string) {
  if (!(await idGuardado(claveCarpeta(piezaId)))) return;
  const d = await sesionDrive();
  if (!d) return;
  const p = await leerPieza(piezaId);
  if (!p) return;
  const carpeta = await carpetaDePieza(d, p);
  const { data: arch } = await crearClienteAdmin()
    .from("mkt_pieza_archivos")
    .select("nombre, url, tipo, subido_en, persona:perfiles(nombre, email)")
    .eq("pieza_id", piezaId)
    .order("subido_en");
  const archivos = (arch ?? []) as unknown as (Pick<ArchivoPieza, "nombre" | "url" | "tipo" | "subido_en"> & { persona: { nombre: string; email: string } | null })[];
  const docx = await wordPieza(p, archivos);
  const nombre = `Detalles - ${p.titulo}.docx`.slice(0, 200);
  const anterior = await idGuardado(claveWord(piezaId));
  const existe = anterior ? await d.existe(anterior) : false;
  const id = await subirMultipart(d.token, existe ? { name: nombre } : { name: nombre, parents: [carpeta] }, docx, WORD, existe ? anterior! : undefined);
  if (id !== anterior) await crearClienteAdmin().from("google_carpetas").upsert({ clave: claveWord(piezaId), drive_id: id }, { onConflict: "clave" });
}

function wordPieza(p: PiezaDrive, archivos: { nombre: string; url: string; subido_en: string; persona: { nombre: string; email: string } | null }[]) {
  const fila = (k: string, v: string | null | undefined) => [{ t: k, negrita: true, fondo: "F2F3F7" }, { t: v?.trim() ? v : "—" }];
  const filas = [
    fila("Publicación", p.titulo),
    fila("Formato", op(FORMATOS, p.formato).texto),
    fila("Proporción", p.ratios.join(" · ")),
    fila("Pilar", op(PILARES, p.pilar).texto),
    fila("Promociona", p.promociona ? `${op(PROMOCIONA, p.promociona).texto}${p.aliado ? ` · ${p.aliado}` : ""}` : null),
    fila("Redes", p.redes.map((r) => op(REDES, r).texto).join(", ")),
    fila("Cuenta colaborativa", p.colaboracion),
    fila("Cuentas etiquetadas", p.etiquetas),
    fila("Campaña", p.campana?.nombre ?? "Contenido regular"),
    fila("Evento", p.evento ? `${p.evento.titulo} (${fechaTexto(p.evento.fecha)})${p.momento ? ` · ${op(MOMENTOS, p.momento).texto}` : ""}` : null),
    fila("Responsable", p.responsable ? nombreDe(p.responsable) : "Sin asignar"),
    fila("Fecha de entrega", p.fecha_entrega ? fechaTexto(p.fecha_entrega) : null),
    fila("Fecha de publicación", p.fecha ? `${fechaTexto(p.fecha)}${p.hora ? ` · ${hora5(p.hora)}` : ""}` : null),
    fila("Estado", op(ESTADOS_PIEZA, p.estado).texto),
    fila("Publicación de referencia", p.referencia_link),
  ];
  const cuerpo = [
    titulo("Detalles de la publicación", `Marketing y Comunicación · ${nombreCarpetaPieza(p)}`),
    tabla([2900, ANCHO_UTIL - 2900], filas, { encabezado: false }),
    subtitulo("Texto / brief"),
    texto(p.copy?.trim() || "Sin texto todavía."),
    subtitulo("Archivos de referencia"),
    archivos.length
      ? tabla(
          [3600, 3640, 2100],
          [
            [{ t: "Archivo" }, { t: "Enlace" }, { t: "Subido" }],
            ...archivos.map((a) => [{ t: a.nombre }, { t: a.url }, { t: `${a.persona ? nombreDe(a.persona) : "—"} · ${fechaTexto(diaBolivia(a.subido_en))}` }]),
          ],
        )
      : texto("Todavía no hay archivos."),
    texto(`Documento generado por el Portal ASTRA el ${fechaHora(new Date().toISOString())}. Se actualiza solo cuando cambia la publicación.`, { color: "5D6178", tam: 8, cursiva: true }),
  ].join("");
  return documentoWord(cuerpo, { titulo: `Detalles - ${p.titulo}` });
}
