import Link from "next/link";
import { notFound } from "next/navigation";
import { CamposGrupo } from "@/components/academy/campos-grupo";
import { Boton, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta } from "@/components/ui";
import { obtenerAcademy } from "@/lib/academy";
import { borrarGrupo, editarGrupo, guardarNotas } from "@/lib/acciones/academy";
import { SELECT_GRUPO, edad, enlaceWhatsapp, estadoInscripcion, textoGrupo, tituloGrupo, type Grupo, type Inscripcion } from "@/lib/academy-opciones";
import { campo } from "@/components/ui";

/** Lista de un grupo: lo que ve el mentor (estudiantes, papás y teléfonos). */
export default async function ListaGrupo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, academy, jefe } = await obtenerAcademy();
  const { data: g } = await supabase.from("ac_grupos").select(SELECT_GRUPO).eq("id", id).maybeSingle();
  if (!g) notFound();
  const grupo = g as unknown as Grupo;
  const [{ data }, { data: mentores }, { data: iniciativas }] = await Promise.all([
    supabase.from("ac_inscripciones").select("*").eq("grupo_id", id).in("estado", ["asignada", "confirmada"]).order("est_apellidos"),
    jefe ? supabase.from("perfiles").select("id, nombre, email").eq("activo", true).order("nombre") : Promise.resolve({ data: [] }),
    jefe
      ? supabase.from("iniciativas").select("id, nombre").eq("area_id", academy.id).in("tipo", ["taller", "curso"]).eq("estado", "activa").order("nombre")
      : Promise.resolve({ data: [] }),
  ]);
  const alumnos = (data ?? []) as Inscripcion[];
  const conSalud = alumnos.filter((a) => a.salud).length;
  const sinFotos = alumnos.filter((a) => !a.autoriza_fotos).length;

  return (
    <div className="space-y-6">
      <Link href="/academy/grupos" className="text-sm font-semibold text-rojo hover:underline">← Grupos</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="titulo-astra text-2xl">{tituloGrupo(grupo)}</h2>
          <p className="mt-1 text-sm text-gris">
            {textoGrupo(grupo)} · Mentor: {grupo.mentor ? grupo.mentor.nombre || grupo.mentor.email : "sin asignar"}
          </p>
        </div>
        <a href={`/gerencia/academy/exportar?grupo=${grupo.id}`} className="text-sm font-semibold text-rojo hover:underline">Descargar lista para Excel</a>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-3">
          <p className="text-sm text-noche">
            <strong>{alumnos.length}</strong>
            {grupo.cupo != null && ` de ${grupo.cupo}`} estudiantes
            {conSalud > 0 && <span className="text-[#8a2a24]"> · {conSalud} con algo de salud que revisar</span>}
            {sinFotos > 0 && <span className="text-gris"> · {sinFotos} sin permiso de fotos</span>}
          </p>
          {alumnos.length === 0 ? (
            <Tarjeta className="text-center text-sm text-gris">Todavía no hay estudiantes en este grupo.</Tarjeta>
          ) : (
            <ol className="divide-y divide-linea overflow-hidden rounded-2xl bg-white ring-1 ring-linea">
              {alumnos.map((a, n) => {
                const est = estadoInscripcion(a.estado);
                const anios = edad(a.est_fecha_nacimiento);
                return (
                  <li key={a.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-semibold text-noche">
                        <span className="mr-2 text-gris">{n + 1}.</span>
                        {a.est_apellidos}, {a.est_nombres}
                        {anios != null && <span className="font-normal text-gris"> · {anios} años</span>}
                      </p>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${est.clase}`}>{est.nombre}</span>
                    </div>
                    <p className="mt-1 text-sm text-gris">
                      {a.es_adulto ? "Se inscribió solo/a" : `${a.tut_nombre}${a.tut_parentesco ? ` (${a.tut_parentesco})` : ""}`} ·{" "}
                      <a href={enlaceWhatsapp(a.tut_celular)} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">
                        WhatsApp {a.tut_celular}
                      </a>
                      {a.est_curso && ` · ${a.est_curso}`}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-2 text-xs">
                      {a.salud && <span className="rounded-full bg-[#f7e3e1] px-2.5 py-1 text-[#8a2a24]">Salud: {a.salud}</span>}
                      {!a.autoriza_fotos && <span className="rounded-full bg-fondo px-2.5 py-1 text-gris">Sin fotos</span>}
                    </p>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-semibold text-rojo">Notas{a.notas && " · tiene notas"}</summary>
                      <Formulario accion={guardarNotas.bind(null, a.id)} className="mt-2 space-y-2">
                        <textarea name="notas" rows={2} defaultValue={a.notas} maxLength={1000} className={campo} />
                        <Boton variante="secundario" className="text-xs">Guardar nota</Boton>
                      </Formulario>
                    </details>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {jefe && (
          <Tarjeta className="h-fit space-y-4">
            <h3 className="titulo-astra text-sm tracking-wide">Datos del grupo</h3>
            <Formulario accion={editarGrupo.bind(null, grupo.id)} className="space-y-4">
              <CamposGrupo grupo={grupo} mentores={(mentores ?? []) as { id: string; nombre: string; email: string }[]} iniciativas={(iniciativas ?? []) as { id: string; nombre: string }[]} />
              <Boton className="w-full">Guardar</Boton>
            </Formulario>
            <BotonConfirmar accion={borrarGrupo.bind(null, grupo.id)} pregunta="¿Borrar el grupo? Sus estudiantes quedarán en espera para ubicarlos en otro.">
              Borrar grupo
            </BotonConfirmar>
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
