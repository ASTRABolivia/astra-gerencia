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
      <Titulo>Nueva tarea</Titulo>
      <Tarjeta className="max-w-3xl">
        <Formulario accion={crearTarea}>
          <CamposTarea areas={areas ?? []} personas={(personas ?? []) as PersonaResumen[]} perfil={perfil} />
          <div className="mt-6 flex gap-3">
            <Boton>Crear tarea</Boton>
            <Link href="/tareas" className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">
              Cancelar
            </Link>
          </div>
        </Formulario>
      </Tarjeta>
    </>
  );
}
