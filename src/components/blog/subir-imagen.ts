"use client";

import { clienteNavegador } from "@/lib/supabase/navegador";

/**
 * Achica la imagen en el navegador (lado mayor `max` px, JPEG) para que la web cargue rápido.
 * Los GIF se suben tal cual (para no perder la animación).
 */
async function achicar(archivo: File, max: number): Promise<{ datos: Blob; tipo: string; ext: string }> {
  if (archivo.type === "image/gif") return { datos: archivo, tipo: "image/gif", ext: "gif" };
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, max / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  const ctx = lienzo.getContext("2d")!;
  ctx.fillStyle = "#ffffff"; // las PNG con fondo transparente quedan sobre blanco
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  const datos = await new Promise<Blob>((ok, mal) =>
    lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("sin imagen"))), "image/jpeg", 0.86),
  );
  return { datos, tipo: "image/jpeg", ext: "jpg" };
}

/** Sube una imagen al bucket público "blog" y devuelve su dirección. */
export async function subirImagenBlog(archivo: File, carpeta: string, max = 1800): Promise<string> {
  if (!archivo.type.startsWith("image/")) throw new Error("Elige una imagen (JPG, PNG, WEBP o GIF).");
  if (archivo.size > 25 * 1024 * 1024) throw new Error("La imagen pesa más de 25 MB.");
  const { datos, tipo, ext } = await achicar(archivo, max);
  if (datos.size > 8 * 1024 * 1024) throw new Error("La imagen sigue pesando más de 8 MB (¿un GIF muy largo?).");
  const ruta = `${carpeta}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const supabase = clienteNavegador();
  const { error } = await supabase.storage.from("blog").upload(ruta, datos, { contentType: tipo, cacheControl: "31536000" });
  if (error) throw new Error("No se pudo subir la imagen. Revisa tu conexión e intenta de nuevo.");
  return supabase.storage.from("blog").getPublicUrl(ruta).data.publicUrl;
}
