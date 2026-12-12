"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mensaje } from "@/components/formulario";
import { clienteNavegador } from "@/lib/supabase/navegador";
import type { Estado } from "@/lib/tipos";

/**
 * Sube un archivo directo del navegador a Supabase Storage (así no pasa por el servidor del portal)
 * y luego avisa al servidor para guardarlo en la base. Storage comprueba que seas docente del curso.
 */
export function SubirArchivo({
  bucket,
  cursoId,
  aceptar,
  maxMb,
  texto,
  alSubir,
}: {
  bucket: "academy-materiales" | "academy-portadas";
  cursoId: string;
  aceptar?: string;
  maxMb: number;
  texto: string;
  alSubir: (ruta: string, nombre: string, tamano: number) => Promise<Estado>;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [estado, setEstado] = useState<Estado>({});
  const [subiendo, setSubiendo] = useState(false);

  async function elegido(archivo: File | undefined) {
    if (!archivo) return;
    setEstado({});
    if (archivo.size > maxMb * 1024 * 1024) {
      setEstado({ error: `El archivo pesa ${(archivo.size / 1024 / 1024).toFixed(1)} MB. El máximo es ${maxMb} MB.` });
      return;
    }
    setSubiendo(true);
    const punto = archivo.name.lastIndexOf(".");
    const ext = punto > 0 ? archivo.name.slice(punto + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "";
    const base =
      (punto > 0 ? archivo.name.slice(0, punto) : archivo.name)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^A-Za-z0-9-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "archivo";
    const ruta = `${cursoId}/${crypto.randomUUID().slice(0, 8)}-${base}${ext ? `.${ext}` : ""}`;
    const { error } = await clienteNavegador().storage.from(bucket).upload(ruta, archivo, { contentType: archivo.type || undefined });
    if (error) {
      setSubiendo(false);
      setEstado({ error: "No se pudo subir el archivo. Revisa tu conexión e intenta de nuevo." });
      return;
    }
    const nombre = punto > 0 ? archivo.name.slice(0, punto) : archivo.name;
    const r = await alSubir(ruta, nombre, archivo.size);
    setSubiendo(false);
    setEstado(r);
    if (entrada.current) entrada.current.value = "";
    router.refresh();
  }

  return (
    <div>
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-noche ring-1 ring-linea hover:bg-fondo has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-noche">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
        </svg>
        {subiendo ? "Subiendo…" : texto}
        <input ref={entrada} type="file" accept={aceptar} disabled={subiendo} className="sr-only" onChange={(e) => elegido(e.target.files?.[0])} />
      </label>
      <Mensaje estado={estado} />
    </div>
  );
}
