"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { confirmarSubidaReferencia, iniciarSubidaReferencia, subirReferenciaPorServidor } from "@/lib/acciones/marketing";

type Subida = { nombre: string; avance: number; estado: "subiendo" | "listo" | "error"; mensaje?: string };

/** Sube directo del navegador a Google Drive (con barra de avance); si no se puede, los archivos chicos pasan por el portal. */
function subirDirecto(url: string, archivo: File, alAvanzar: (n: number) => void): Promise<string | null> {
  return new Promise((resolver) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", archivo.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && alAvanzar(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) return resolver(null);
      try {
        resolver((JSON.parse(xhr.responseText) as { id?: string }).id ?? null);
      } catch {
        resolver(null);
      }
    };
    xhr.onerror = () => resolver(null);
    xhr.send(archivo);
  });
}

/** Sube un archivo a la carpeta de Drive de la publicación (directo; plan B por el portal si es chico). */
export async function subirUnArchivo(piezaId: string, archivo: File, alAvanzar: (n: number) => void): Promise<{ error?: string }> {
  const inicio = await iniciarSubidaReferencia(piezaId, { nombre: archivo.name, tipo: archivo.type, tamano: archivo.size });
  if (!inicio.url) return { error: inicio.error };
  const driveId = await subirDirecto(inicio.url, archivo, alAvanzar);
  if (driveId) return confirmarSubidaReferencia(piezaId, driveId);
  const fd = new FormData();
  fd.set("archivo", archivo);
  return subirReferenciaPorServidor(piezaId, fd);
}

export function SubirReferencias({ piezaId }: { piezaId: string }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [subidas, setSubidas] = useState<Subida[]>([]);
  const ocupado = subidas.some((s) => s.estado === "subiendo");

  const cambiar = (i: number, c: Partial<Subida>) => setSubidas((l) => l.map((s, j) => (j === i ? { ...s, ...c } : s)));

  async function elegir(lista: FileList | null) {
    const archivos = [...(lista ?? [])];
    if (!archivos.length) return;
    const base = subidas.length;
    setSubidas((l) => [...l, ...archivos.map((a) => ({ nombre: a.name, avance: 0, estado: "subiendo" as const }))]);
    for (const [k, archivo] of archivos.entries()) {
      const i = base + k;
      const r = await subirUnArchivo(piezaId, archivo, (n) => cambiar(i, { avance: n }));
      cambiar(i, r.error ? { estado: "error", mensaje: r.error } : { estado: "listo", avance: 100 });
    }
    if (entrada.current) entrada.current.value = "";
    router.refresh();
  }

  return (
    <div>
      <label
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-violet-300 bg-violet-50/50 px-4 py-6 text-center transition hover:bg-violet-50 ${ocupado ? "pointer-events-none opacity-60" : ""}`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          elegir(e.dataTransfer.files);
        }}
      >
        <span className="text-sm font-semibold text-violet-800">{ocupado ? "Subiendo…" : "＋ Subir documentos, imágenes o videos"}</span>
        <span className="text-xs text-gris">Toca para elegir o arrastra aquí. Se guardan en la carpeta de esta publicación en el Drive de ASTRA.</span>
        <input ref={entrada} type="file" multiple className="sr-only" disabled={ocupado} onChange={(e) => elegir(e.target.files)} />
      </label>
      {subidas.length > 0 && (
        <ul className="mt-3 space-y-2">
          {subidas.map((s, i) => (
            <li key={i} className="rounded-xl bg-fondo px-3 py-2 text-xs ring-1 ring-linea">
              <p className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-noche">{s.nombre}</span>
                <span className={`shrink-0 font-semibold ${s.estado === "error" ? "text-rojo" : s.estado === "listo" ? "text-emerald-700" : "text-gris"}`}>
                  {s.estado === "error" ? "No se subió" : s.estado === "listo" ? "✓ Listo" : `${s.avance}%`}
                </span>
              </p>
              {s.estado === "subiendo" && (
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white">
                  <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${s.avance}%` }} />
                </div>
              )}
              {s.mensaje && <p className="mt-1 text-rojo">{s.mensaje}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
