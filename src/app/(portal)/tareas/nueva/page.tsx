import Link from "next/link";
import { redirect } from "next/navigation";
import { CamposTarea } from "@/components/campos-tarea";
import { Boton, Formulario } from "@/components/formulario";
import { Tarjeta, Titulo } from "@/components/ui";
import { crearTarea } from "@/lib/acciones/tareas";
import { puedeCrearTareas } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import type { PersonaResumen } from "@/lib/tipos";

export default async function NuevaTareaPage({ searchParams }: { searchParams: Promise<{ area?: string; proyecto?: string }> }) {
  const { area, proyecto } = await searchParams;
  const { supabase, perfil } = await obtenerSesion();
  if (!puedeCrearTareas(perfil)) redirect("/tareas");

  const [{ data: areas }, { data: personas }, { data: proyectos }] = await Promise.all([
    supabase.from("areas").select("id, nombre, clave").order("nombre"),
    supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre"),
    // RLS: solo devuelve proyectos si la persona está en ARL (o es admin).
    supabase.from("arl_proyectos").select("id, nombre").neq("estado", "terminado").order("nombre"),
  ]);

  return (
    <>
      <Titulo subtitulo="Asígnala a alguien del equipo y ponle fecha">Nueva tarea</Titulo>
      <Tarjeta className="max-w-3xl">
        <Formulario accion={crearTarea}>
          <CamposTarea
            areas={areas ?? []}
            personas={(personas ?? []) as PersonaResumen[]}
            perfil={perfil}
            proyectos={proyectos ?? []}
            areaInicial={area}
            proyectoInicial={proyecto}
          />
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
