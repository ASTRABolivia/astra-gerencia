import Link from "next/link";
import { notFound } from "next/navigation";
import { CamposGrupo } from "@/components/academy/campos-grupo";
import { Boton, BotonAccion, BotonConfirmar, Formulario } from "@/components/formulario";
import { Tarjeta } from "@/components/ui";
import { fotosDe, obtenerAcademy } from "@/lib/academy";
import { AvatarEstudiante } from "@/components/academy/avatar-estudiante";
import { borrarGrupo, cambiarEstadoInscripcion, editarGrupo } from "@/lib/acciones/academy";
import {
  SELECT_GRUPO,
  edad,
  enlaceWhatsapp,
  estadoInscripcion,
  mentoresDe,
  nombreTipo,
  rutaColegio,
  textoGrupo,
  textoMentores,
  fechasGrupo,
  lugarYCursos,
  nombrePrincipal,
  textoHorario,
  type Grupo,
  type Inscripcion,
} from "@/lib/academy-opciones";

/** Lista de un grupo (curso modular o taller): sus estudiantes, papás y teléfonos; cada nombre lleva a su perfil. */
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
      ? supabase.from("iniciativas").select("id, nombre, tipo").eq("area_id", academy.id).in("tipo", ["taller", "curso"]).eq("estado", "activa").order("nombre")
      : Promise.resolve({ data: [] }),
  ]);
  const alumnos = (data ?? []) as Inscripcion[];
  const fotos = await fotosDe(supabase, alumnos);
  const { data: notasData } = alumnos.length
    ? await supabase.from("ac_notas").select("inscripcion_id, calificacion").in("inscripcion_id", alumnos.map((a) => a.id))
    : { data: [] };
  const notas = (notasData ?? []) as { inscripcion_id: string; calificacion: number | null }[];
  const resumenNotas = (id: string) => {
    const de = notas.filter((x) => x.inscripcion_id === id);
    if (!de.length) return null;
    const conNota = de.filter((x) => x.calificacion != null);
    const promedio = conNota.length ? Math.round(conNota.reduce((t, x) => t + Number(x.calificacion), 0) / conNota.length) : null;
    return (
      <span className="rounded-full bg-[#e8f5f1] px-2.5 py-1 text-xs font-semibold text-[#2f8a76]" title="Notas de los mentores">
        {de.length} {de.length === 1 ? "nota" : "notas"}
        {promedio != null && ` · promedio ${promedio}`}
      </span>
    );
  };
  const conSalud = alumnos.filter((a) => a.salud).length;
  const sinFotos = alumnos.filter((a) => !a.autoriza_fotos).length;

  return (
    <div className="space-y-6">
      <p className="flex flex-wrap gap-x-4 text-sm font-semibold">
        <Link href={rutaColegio(grupo.colegio)} className="text-rojo hover:underline">← {grupo.colegio || "Colegios"}</Link>
        {grupo.tipo === "taller" && (
          <Link href={grupo.iniciativa_id ? `/academy/talleres#t-${grupo.iniciativa_id}` : "/academy/talleres"} className="text-rojo hover:underline">
            ← Talleres
          </Link>
        )}
      </p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className={`text-[11px] font-bold uppercase tracking-wide ${grupo.tipo === "taller" ? "text-[#9a5a12]" : "text-[#2f8a76]"}`}>
            {nombreTipo(grupo.tipo)}
            {grupo.tipo === "taller" && grupo.para_todos && " · abierto a cualquier colegio"}
          </p>
          <h2 className="titulo-astra mt-1 text-2xl">{nombrePrincipal(grupo)}</h2>
          {grupo.tipo === "taller" && grupo.nombre.trim() && <p className="mt-1 text-sm font-semibold text-[#2f8a76]">{lugarYCursos(grupo)}</p>}
          <p className="mt-1 text-sm text-gris">
            {grupo.tipo === "taller" && grupo.nombre.trim() ? textoHorario(grupo) : textoGrupo(grupo)}
            {fechasGrupo(grupo) && ` · ${fechasGrupo(grupo)}`} · {mentoresDe(grupo).length > 1 ? "Mentores" : "Mentor"}: {textoMentores(grupo)}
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
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Link href={`/academy/estudiantes/${a.id}`} className="flex min-w-0 items-center gap-3 font-semibold text-noche hover:text-[#2f8a76]">
                        <span className="w-5 shrink-0 text-right text-sm font-normal text-gris">{n + 1}.</span>
                        <AvatarEstudiante id={a.id} nombre={a.est_nombres} foto={fotos[a.id]} tamano="sm" />
                        <span className="min-w-0">
                          {a.est_apellidos}, {a.est_nombres}
                          {anios != null && <span className="font-normal text-gris"> · {anios} años</span>}
                        </span>
                      </Link>
                      <span className="flex flex-wrap items-center gap-2">
                        {resumenNotas(a.id)}
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${est.clase}`}>{est.nombre}</span>
                        {jefe && a.estado === "asignada" && (
                          <BotonAccion accion={cambiarEstadoInscripcion.bind(null, a.id, "confirmada")}>Confirmar</BotonAccion>
                        )}
                        <Link href={`/academy/estudiantes/${a.id}`} className="rounded-full px-3 py-1.5 text-xs font-semibold text-noche ring-1 ring-linea hover:ring-[#44ae97]">
                          Ver perfil
                        </Link>
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-gris">
                      {a.es_adulto ? "Se inscribió solo/a" : `${a.tut_nombre}${a.tut_parentesco ? ` (${a.tut_parentesco})` : ""}`} ·{" "}
                      <a href={enlaceWhatsapp(a.tut_celular)} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">
                        WhatsApp {a.tut_celular}
                      </a>
                      {` · ${a.est_curso}${a.est_colegio.trim().toLowerCase() !== grupo.colegio.trim().toLowerCase() ? ` · ${a.est_colegio}` : ""}`}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-2 text-xs">
                      {a.salud && <span className="rounded-full bg-[#f7e3e1] px-2.5 py-1 text-[#8a2a24]">Salud: {a.salud}</span>}
                      {!a.autoriza_fotos && <span className="rounded-full bg-fondo px-2.5 py-1 text-gris">Sin fotos</span>}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {jefe && (
          <Tarjeta className="h-fit space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="titulo-astra text-sm tracking-wide">Datos del grupo</h3>
              <Link
                href={`/academy/grupos/nuevo?duplicar=${grupo.id}`}
                className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-noche ring-1 ring-linea hover:ring-[#44ae97]"
                title="Crea otro grupo con los mismos datos: solo cambias el horario"
              >
                ⧉ Duplicar grupo
              </Link>
            </div>
            <Formulario accion={editarGrupo.bind(null, grupo.id)} className="space-y-4">
              {/* La clave cambia al guardar: el formulario vuelve a mostrar lo guardado (mentores incluidos). */}
              <CamposGrupo
                key={JSON.stringify([grupo.tipo, grupo.mentor_id, mentoresDe(grupo).map((m) => m.id), grupo.cursos, grupo.nivel, grupo.dias, grupo.horario, grupo.iniciativa_id, grupo.nombre, grupo.inicio, grupo.fin])}
                grupo={grupo}
                cambiarTipo
                mentores={(mentores ?? []) as { id: string; nombre: string; email: string }[]}
                iniciativas={(iniciativas ?? []) as { id: string; nombre: string; tipo: string }[]}
              />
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
