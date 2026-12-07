import Link from "next/link";
import { redirect } from "next/navigation";
import { CamposTarea } from "@/components/campos-tarea";
import { Boton, Formulario } from "@/components/formulario";
import { Tarjeta, Titulo } from "@/components/ui";
import { crearTarea } from "@/lib/acciones/tareas";
import { puedeCrearTareas } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import type { PersonaResumen } from "@/lib/tipos";

export default async function NuevaTareaPage() {
  const { supabase, perfil } = await obtenerSesion();
  if (!puedeCrearTareas(perfil)) redirect("/tareas");

  const [{ data: areas }, { data: personas }] = await Promise.all([
    supabase.from("areas").select("id, nombre").order("nombre"),
    supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre"),
  ]);

  return (
    <>
      <Titulo subtitulo="Asígnala a alguien del equipo y ponle fecha">Nueva tarea</Titulo>
      <Tarjeta className="max-w-3xl">
        <Formulario accion={crearTarea}>
          <CamposTarea areas={areas ?? []} personas={(personas ?? []) as PersonaResumen[]} perfil={perfil} />
          <div className="mt-6 flex gap-3">
            <Boton>Crear tarea</Boton>
            <Link href="/tareas" className="rounded-full px-5 py-2.5 text-sm text-gris hover:bg-fondo">
              Cancelar
            </Link>
          </div>
        </Formulario>
      </Tarjeta>
    </>
  );
}
