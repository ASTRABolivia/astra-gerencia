"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { crearPiezaConArchivos } from "@/lib/acciones/marketing";
import { subirUnArchivo } from "./subir-referencias";

const peso = (b: number) => (b < 1024 ** 2 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 ** 2).toFixed(1)} MB`);

/**
 * Nueva publicación con archivos de referencia: primero se crea la publicación, después el navegador
 * sube los archivos a su carpeta de Drive ("dd/mm - nombre") y al final abre la publicación.
 */
export function FormularioNuevaPieza({ children, drive }: { children: ReactNode; drive: boolean }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [avance, setAvance] = useState<Record<number, number>>({});
  const [estado, setEstado] = useState<{ ocupado?: string; error?: string }>({});

  function agregar(lista: FileList | null) {
    setArchivos((a) => [...a, ...(lista ? [...lista] : [])]);
    if (entrada.current) entrada.current.value = "";
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (estado.ocupado) return;
    setEstado({ ocupado: "Guardando…" });
    const r = await crearPiezaConArchivos(new FormData(e.currentTarget));
    if (!r.id) return setEstado({ error: r.error ?? "No se pudo guardar." });
    const fallos: string[] = [];
    for (const [i, archivo] of archivos.entries()) {
      setEstado({ ocupado: `Subiendo archivos a Drive (${i + 1} de ${archivos.length})…` });
      const s = await subirUnArchivo(r.id, archivo, (n) => setAvance((a) => ({ ...a, [i]: n })));
      if (s.error) fallos.push(`${archivo.name}: ${s.error}`);
    }
    if (fallos.length) {
      // La publicación ya está creada: se abre igual y desde ahí se puede volver a intentar.
      alert(`La publicación se creó, pero no se subieron:\n${fallos.join("\n")}\nPuedes volver a subirlos en la publicación.`);
    }
    router.push(`/marketing/piezas/${r.id}`);
  }

  return (
    <form onSubmit={enviar} className="space-y-5">
      {children}

      <fieldset className="rounded-2xl bg-fondo p-4 ring-1 ring-linea">
        <legend className="px-1 text-sm font-semibold text-noche">Archivos de referencia (opcional)</legend>
        {drive ? (
          <>
            <p className="mb-3 text-xs text-gris">
              Documentos, imágenes o videos para que el equipo vea cómo debe quedar. Se guardan en tu Drive, en Marketing → “dd/mm - nombre de la publicación”, junto con un Word con los detalles.
            </p>
            {archivos.length > 0 && (
              <ul className="mb-3 space-y-1.5">
                {archivos.map((a, i) => (
                  <li key={`${a.name}-${i}`} className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-linea">
                    <span className="min-w-0 truncate text-noche">{a.name}</span>
                    <span className="flex shrink-0 items-center gap-3 text-xs text-gris">
                      {estado.ocupado && avance[i] != null ? `${avance[i]}%` : peso(a.size)}
                      {!estado.ocupado && (
                        <button type="button" onClick={() => setArchivos((l) => l.filter((_, j) => j !== i))} className="font-semibold text-rojo hover:underline">
                          Quitar
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <label className={`inline-flex cursor-pointer items-center rounded-full bg-white px-4 py-2 text-sm font-semibold text-violet-800 ring-1 ring-violet-300 hover:bg-violet-50 ${estado.ocupado ? "pointer-events-none opacity-60" : ""}`}>
              ＋ Elegir archivos
              <input ref={entrada} type="file" multiple className="sr-only" onChange={(e) => agregar(e.target.files)} />
            </label>
          </>
        ) : (
          <p className="text-xs text-amber-900">Para adjuntar archivos, el admin tiene que conectar Google Drive (Equipo → Google Drive y Sheets).</p>
        )}
      </fieldset>

      <p className="text-xs text-gris">Si eliges responsable, le llega un correo, la publicación pasa a “En producción” y aparece en sus tareas.</p>
      {estado.error && <p role="alert" className="rounded-xl bg-[#f7e3e1] px-3.5 py-2.5 text-sm text-[#8a2a24]">{estado.error}</p>}
      <button
        disabled={!!estado.ocupado}
        className="inline-flex items-center justify-center rounded-full bg-noche px-6 py-3 text-sm font-semibold text-white transition hover:bg-noche-suave disabled:opacity-60"
      >
        {estado.ocupado ?? (archivos.length ? `Crear publicación y subir ${archivos.length} archivo${archivos.length === 1 ? "" : "s"}` : "Crear publicación")}
      </button>
    </form>
  );
}
