import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CamposGrupo } from "@/components/academy/campos-grupo";
import { Boton, Formulario } from "@/components/formulario";
import { Tarjeta } from "@/components/ui";
import { obtenerAcademy } from "@/lib/academy";
import { crearGrupo } from "@/lib/acciones/academy";
import { SELECT_GRUPO, nombrePrincipal, type Grupo } from "@/lib/academy-opciones";

/**
 * Nuevo grupo en su propia página. Sirve para duplicar uno (?duplicar=<id>: se copian todos sus datos y mentores,
 * sin estudiantes; solo hay que cambiar el horario) y para sumar un grupo a un taller (?tipo=taller&taller=<id>).
 */
export default async function NuevoGrupo({ searchParams }: { searchParams: Promise<{ duplicar?: string; tipo?: string; taller?: string; colegio?: string }> }) {
  const b = await searchParams;
  const { supabase, academy, jefe } = await obtenerAcademy();
  if (!jefe) redirect("/academy");
  const [{ data: original }, { data: mentores }, { data: iniciativas }, { data: colegiosData }] = await Promise.all([
    b.duplicar ? supabase.from("ac_grupos").select(SELECT_GRUPO).eq("id", b.duplicar).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre"),
    supabase.from("iniciativas").select("id, nombre, tipo").eq("area_id", academy.id).in("tipo", ["taller", "curso"]).eq("estado", "activa").order("nombre"),
    supabase.from("ac_grupos").select("colegio"),
  ]);
  if (b.duplicar && !original) notFound();
  const grupo = original as unknown as Grupo | null;
  const tipo = grupo?.tipo ?? (b.tipo === "taller" ? "taller" : "modular");
  const taller = (iniciativas ?? []).find((i) => i.id === b.taller);
  const volver = grupo ? `/academy/grupos/${grupo.id}` : tipo === "taller" ? `/academy/talleres${taller ? `#t-${taller.id}` : ""}` : "/academy";

  return (
    <div className="space-y-6">
      <Link href={volver} className="text-sm font-semibold text-rojo hover:underline">
        ← Volver
      </Link>
      <div>
        <p className={`text-[11px] font-bold uppercase tracking-wide ${tipo === "taller" ? "text-[#9a5a12]" : "text-[#2f8a76]"}`}>
          {grupo ? "Duplicar grupo" : tipo === "taller" ? "Nuevo grupo de taller" : "Nuevo curso modular"}
        </p>
        <h2 className="titulo-astra mt-1 text-2xl">{grupo ? nombrePrincipal(grupo) : (taller?.nombre ?? (tipo === "taller" ? "Taller" : "Curso modular"))}</h2>
        {grupo && (
          <p className="mt-1 text-sm text-gris">Se copian los datos y los mentores del grupo (no sus estudiantes). Cambia el horario, los días o lo que haga falta.</p>
        )}
      </div>
      <Tarjeta className="max-w-3xl">
        <Formulario accion={crearGrupo} className="space-y-4">
          <input type="hidden" name="ir_al_grupo" value="1" />
          <CamposGrupo
            grupo={grupo ? { ...grupo, nombre: grupo.nombre ? `${grupo.nombre} (copia)` : "" } : undefined}
            tipo={tipo}
            colegioInicial={b.colegio ?? ""}
            iniciativaInicial={taller?.id ?? ""}
            colegios={[...new Set(((colegiosData ?? []) as { colegio: string }[]).map((g) => g.colegio.trim()).filter(Boolean))]}
            mentores={(mentores ?? []) as { id: string; nombre: string; email: string }[]}
            iniciativas={(iniciativas ?? []) as { id: string; nombre: string; tipo: string }[]}
          />
          <Boton className="w-full">{grupo ? "Crear la copia" : "Crear grupo"}</Boton>
        </Formulario>
      </Tarjeta>
    </div>
  );
}
