import Link from "next/link";
import { notFound } from "next/navigation";
import { CamposGrupo } from "@/components/academy/campos-grupo";
import { TarjetaGrupo } from "@/components/academy/tarjeta-grupo";
import { Boton, Formulario } from "@/components/formulario";
import { Seccion, Tarjeta } from "@/components/ui";
import { obtenerAcademy } from "@/lib/academy";
import { crearGrupo } from "@/lib/acciones/academy";
import { CURSOS, NIVELES, SELECT_GRUPO, type Grupo, type TipoGrupo } from "@/lib/academy-opciones";

/** Un colegio: sus cursos modulares y sus talleres, con horario, mentores y cuántos estudiantes tiene cada uno. */
export default async function ColegioAcademy({ params, searchParams }: { params: Promise<{ colegio: string }>; searchParams: Promise<{ nuevo?: string }> }) {
  const colegio = decodeURIComponent((await params).colegio);
  const { nuevo } = await searchParams;
  const { supabase, academy, jefe, perfil } = await obtenerAcademy();
  const sinColegio = colegio === "Sin colegio";
  const consulta = supabase.from("ac_grupos").select(SELECT_GRUPO).order("nivel").order("inicio");
  const [{ data: gruposData }, { data: inscritos }, { data: mentores }, { data: iniciativas }] = await Promise.all([
    sinColegio ? consulta.eq("colegio", "") : consulta.ilike("colegio", colegio.replace(/[%_]/g, "\\$&")),
    supabase.from("ac_inscripciones").select("grupo_id, estado").not("grupo_id", "is", null).in("estado", ["asignada", "confirmada"]),
    jefe ? supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre") : Promise.resolve({ data: [] }),
    jefe
      ? supabase.from("iniciativas").select("id, nombre, tipo").eq("area_id", academy.id).in("tipo", ["taller", "curso"]).eq("estado", "activa").order("nombre")
      : Promise.resolve({ data: [] }),
  ]);
  const grupos = (gruposData ?? []) as unknown as Grupo[];
  if (!grupos.length && !jefe) notFound();
  const lista = (inscritos ?? []) as { grupo_id: string; estado: string }[];
  const modulares = grupos
    .filter((g) => g.tipo !== "taller")
    .sort((a, b) => NIVELES.findIndex((n) => n.clave === a.nivel) - NIVELES.findIndex((n) => n.clave === b.nivel));
  const talleres = grupos
    .filter((g) => g.tipo === "taller")
    .sort((a, b) => CURSOS.indexOf(a.cursos[0] ?? "") - CURSOS.indexOf(b.cursos[0] ?? ""));

  const seccion = (titulo: string, gs: Grupo[], vacio: string) => (
    <section className="min-w-0">
      <Seccion className="mb-4">
        {titulo} ({gs.length})
      </Seccion>
      {gs.length === 0 ? (
        <Tarjeta className="text-center text-sm text-gris">{vacio}</Tarjeta>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {gs.map((g) => (
            <li key={g.id}>
              <TarjetaGrupo
                grupo={g}
                inscritos={lista.filter((x) => x.grupo_id === g.id).length}
                confirmados={lista.filter((x) => x.grupo_id === g.id && x.estado === "confirmada").length}
                yo={perfil.id}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const formulario = (tipo: TipoGrupo) => (
    <details open={nuevo === tipo} className="group rounded-2xl bg-white p-5 ring-1 ring-linea">
      <summary className="cursor-pointer list-none text-sm font-bold text-noche">
        <span className="mr-1 inline-block transition group-open:rotate-90">›</span>
        {tipo === "taller" ? `Nuevo taller en ${colegio}` : `Nuevo curso modular en ${colegio}`}
      </summary>
      <p className="mt-2 mb-4 text-xs text-gris">
        {tipo === "taller"
          ? "Elige los cursos que acepta (uno o varios), las edades, el horario y los mentores."
          : "Elige los cursos (por ejemplo, 5° y 6° de primaria), el horario y los mentores."}
      </p>
      <Formulario accion={crearGrupo} className="space-y-4">
        <CamposGrupo
          tipo={tipo}
          colegioInicial={colegio}
          mentores={(mentores ?? []) as { id: string; nombre: string; email: string }[]}
          iniciativas={(iniciativas ?? []) as { id: string; nombre: string; tipo: string }[]}
        />
        <Boton className="w-full">{tipo === "taller" ? "Crear taller" : "Crear curso modular"}</Boton>
      </Formulario>
    </details>
  );

  return (
    <div className="space-y-6">
      <Link href="/academy" className="text-sm font-semibold text-rojo hover:underline">
        ← Colegios
      </Link>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#2f8a76]">Colegio</p>
        <h2 className="titulo-astra mt-1 text-3xl">{colegio}</h2>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-8">
          {seccion("Cursos modulares", modulares, "Este colegio todavía no tiene cursos modulares.")}
          {seccion("Talleres", talleres, "Este colegio todavía no tiene talleres.")}
        </div>

        {jefe && !sinColegio && (
          <div className="h-fit space-y-3">
            {formulario("modular")}
            {formulario("taller")}
          </div>
        )}
      </div>
    </div>
  );
}
