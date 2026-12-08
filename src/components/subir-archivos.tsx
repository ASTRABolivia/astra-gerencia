"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { prepararSubida, registrarAdjunto } from "@/lib/acciones/archivos";
import { MAX_ARCHIVO } from "@/lib/tipos";

const LADO_MAX = 2048; // px: suficiente para ver bien una foto en pantalla
const CALIDAD = 0.85;

/** Reduce fotos grandes a JPEG de máximo 2048 px. Si no se puede (o no conviene), devuelve el original. */
async function reducirFoto(archivo: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(archivo.type)) return archivo; // GIF y otros, tal cual
  try {
    const imagen = await createImageBitmap(archivo);
    const escala = Math.min(1, LADO_MAX / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    const ctx = lienzo.getContext("2d");
    if (!ctx) return archivo;
    ctx.fillStyle = "#ffffff"; // fondo blanco para PNG con transparencia
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    imagen.close();
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/jpeg", CALIDAD));
    if (!blob || blob.size >= archivo.size) return archivo;
    const nombre = archivo.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], nombre, { type: "image/jpeg" });
  } catch {
    return archivo;
  }
}

/** Sube con XMLHttpRequest para poder mostrar el porcentaje. */
function subir(url: string, archivo: File, alAvanzar: (pct: number) => void): Promise<void> {
  return new Promise((resolver, rechazar) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", archivo.type);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("cache-control", "max-age=3600");
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (anon) xhr.setRequestHeader("apikey", anon);
    xhr.upload.onprogress = (e) => e.lengthComputable && alAvanzar(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolver() : rechazar(new Error(String(xhr.status))));
    xhr.onerror = () => rechazar(new Error("red"));
    xhr.send(archivo);
  });
}

export function SubirArchivos({ tareaId }: { tareaId: string }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  async function alElegir(lista: FileList | null) {
    const archivos = Array.from(lista ?? []);
    if (!archivos.length) return;
    setOcupado(true);
    setErrores([]);
    const fallos: string[] = [];

    for (const [i, original] of archivos.entries()) {
      const prefijo = archivos.length > 1 ? `(${i + 1} de ${archivos.length}) ` : "";
      try {
        if (!/^(image|video)\//.test(original.type)) {
          fallos.push(`${original.name}: solo se aceptan fotos o videos.`);
          continue;
        }
        setEstado(`${prefijo}Preparando ${original.name}…`);
        const archivo = original.type.startsWith("image/") ? await reducirFoto(original) : original;
        if (archivo.size > MAX_ARCHIVO) {
          fallos.push(`${original.name}: pesa más de 50 MB. Súbelo a Drive o YouTube y pega el link abajo.`);
          continue;
        }
        const r = await prepararSubida(tareaId, archivo.name, archivo.type, archivo.size);
        if ("error" in r) {
          fallos.push(`${original.name}: ${r.error}`);
          continue;
        }
        await subir(r.url, archivo, (pct) => setEstado(`${prefijo}Subiendo ${original.name}… ${pct}%`));
        setEstado(`${prefijo}Guardando ${original.name}…`);
        const fin = await registrarAdjunto(tareaId, r.ruta, original.name);
        if (fin.error) fallos.push(`${original.name}: ${fin.error}`);
      } catch {
        fallos.push(`${original.name}: se cortó la subida. Revisa tu conexión e intenta de nuevo.`);
      }
    }

    setEstado(null);
    setErrores(fallos);
    setOcupado(false);
    if (entrada.current) entrada.current.value = "";
    router.refresh();
  }

  return (
    <div>
      <label
        className={`inline-flex cursor-pointer items-center gap-2 rounded-full border border-noche px-4 py-2 text-sm font-semibold text-noche hover:bg-noche hover:text-white ${ocupado ? "pointer-events-none opacity-50" : ""}`}
      >
        <span aria-hidden>＋</span> Agregar foto o video
        <input
          ref={entrada}
          type="file"
          accept="image/*,video/*"
          multiple
          disabled={ocupado}
          className="sr-only"
          onChange={(e) => alElegir(e.target.files)}
        />
      </label>
      <p className="mt-2 text-xs text-gris">Fotos y videos de hasta 50 MB. Las fotos se reducen solas para ocupar menos espacio.</p>
      {estado && (
        <p role="status" className="mt-3 rounded-xl bg-fondo px-3.5 py-2.5 text-sm text-noche">
          {estado}
        </p>
      )}
      {errores.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1 rounded-xl bg-[#f7e3e1] px-3.5 py-2.5 text-sm text-[#8a2a24]">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
