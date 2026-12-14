"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mensaje } from "@/components/formulario";
import { guardarFoto, quitarFoto } from "@/lib/acciones/academy";
import { clienteNavegador } from "@/lib/supabase/navegador";
import type { Estado } from "@/lib/tipos";

/** Achica la foto en el navegador (máx. 600 px, JPEG) para que suba rápido y ocupe poco. */
async function achicar(archivo: File): Promise<Blob> {
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, 600 / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext("2d")!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("sin imagen"))), "image/jpeg", 0.85));
}

/** Subir, cambiar o quitar la foto del estudiante (solo el jefe de Academy y el admin). */
export function FotoEstudiante({ inscripcionId, tieneFoto }: { inscripcionId: string; tieneFoto: boolean }) {
  const entrada = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [estado, setEstado] = useState<Estado>({});
  const [ocupado, setOcupado] = useState(false);

  async function elegida(archivo: File | undefined) {
    if (!archivo) return;
    setEstado({});
    if (!archivo.type.startsWith("image/")) return setEstado({ error: "Elige una imagen (JPG, PNG o WEBP)." });
    setOcupado(true);
    try {
      const foto = await achicar(archivo);
      const ruta = `${inscripcionId}/${Date.now()}.jpg`;
      const { error } = await clienteNavegador().storage.from("academy-fotos").upload(ruta, foto, { contentType: "image/jpeg" });
      if (error) throw error;
      setEstado(await guardarFoto(inscripcionId, ruta));
      router.refresh();
    } catch {
      setEstado({ error: "No se pudo subir la foto. Revisa tu conexión e intenta de nuevo." });
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={entrada} type="file" accept="image/*" className="hidden" onChange={(e) => elegida(e.target.files?.[0])} />
      <button
        type="button"
        disabled={ocupado}
        onClick={() => entrada.current?.click()}
        className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-noche ring-1 ring-linea hover:ring-[#44ae97] disabled:opacity-60"
      >
        {ocupado ? "Subiendo…" : tieneFoto ? "Cambiar foto" : "Subir foto"}
      </button>
      {tieneFoto && !ocupado && (
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm("¿Quitar la foto? Se mostrará su avatar.")) return;
            setOcupado(true);
            setEstado(await quitarFoto(inscripcionId));
            setOcupado(false);
            router.refresh();
          }}
          className="rounded-full px-3 py-1.5 text-xs font-semibold text-gris hover:text-[#b8141f]"
        >
          Quitar foto
        </button>
      )}
      <Mensaje estado={estado} />
    </div>
  );
}
