import Link from "next/link";
import { PantallaAcceso } from "@/components/pantalla-acceso";
import { Boton, Formulario } from "@/components/formulario";
import { leerRecibido } from "@/lib/enlace-recibido";
import { crearClienteAdmin } from "@/lib/supabase/server";
import { confirmarRecibido } from "./acciones";

export const metadata = { title: "Tarea recibida" };

/**
 * Página pública del botón "Marcar como recibida" del correo.
 * No marca nada al abrirse (algunos correos abren los enlaces solos para revisarlos): hay que pulsar el botón.
 */
export default async function RecibidoPage({ searchParams }: { searchParams: Promise<{ t?: string; p?: string; a?: string; f?: string }> }) {
  const q = await searchParams;
  const enlace = leerRecibido(q);
  if (!enlace) {
    return (
      <PantallaAcceso titulo="Enlace no válido" subtitulo="Abre la tarea desde el portal para marcarla como recibida.">
        <Link href="/" className="inline-block rounded-full bg-noche px-6 py-3 text-sm font-semibold text-white">Ir al portal</Link>
      </PantallaAcceso>
    );
  }
  const admin = crearClienteAdmin();
  const [{ data: tarea }, { data: ya }] = await Promise.all([
    admin.from("tareas").select("titulo, area:areas(nombre)").eq("id", enlace.tareaId).maybeSingle(),
    admin.from("tarea_recibidos").select("recibido_en").eq("tarea_id", enlace.tareaId).eq("perfil_id", enlace.perfilId).maybeSingle(),
  ]);
  if (!tarea) {
    return (
      <PantallaAcceso titulo="Tarea no encontrada" subtitulo="Puede que la hayan borrado.">
        <Link href="/" className="inline-block rounded-full bg-noche px-6 py-3 text-sm font-semibold text-white">Ir al portal</Link>
      </PantallaAcceso>
    );
  }
  const area = (tarea.area as unknown as { nombre: string } | null)?.nombre;
  return (
    <PantallaAcceso titulo="Tarea recibida" subtitulo={ya ? "Ya confirmaste que la recibiste. ¡Gracias!" : "Confirma que recibiste esta tarea"}>
      <div className="mb-6 rounded-2xl bg-fondo p-5 ring-1 ring-linea">
        {area && <p className="text-xs font-bold uppercase tracking-wide text-rojo">{area}</p>}
        <p className="mt-1 text-lg font-bold leading-snug text-noche">{tarea.titulo}</p>
      </div>
      {!ya && (
        <Formulario accion={confirmarRecibido} className="space-y-3">
          {(["t", "p", "a", "f"] as const).map((k) => <input key={k} type="hidden" name={k} value={q[k]} />)}
          <Boton className="w-full">✓ Sí, la recibí</Boton>
        </Formulario>
      )}
      <Link href={`/tareas/${enlace.tareaId}`} className="mt-4 inline-block text-sm font-semibold text-noche underline">Ver la tarea en el portal</Link>
    </PantallaAcceso>
  );
}
