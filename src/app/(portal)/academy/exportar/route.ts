import { NextResponse, type NextRequest } from "next/server";
import { edad, nombreTipo, textoGrupo, type Grupo, type Inscripcion } from "@/lib/academy-opciones";
import { crearCliente } from "@/lib/supabase/server";

/** Descarga para Excel (CSV) de las inscripciones o de la lista de un grupo. Respeta los permisos (RLS). */
export async function GET(request: NextRequest) {
  const supabase = await crearCliente();
  const p = request.nextUrl.searchParams;
  const grupo = p.get("grupo");
  let consulta = supabase
    .from("ac_inscripciones")
    .select("*, grupo:ac_grupos!ac_inscripciones_grupo_id_fkey(programa, nombre, dias, horario, sede, edad_min, edad_max)")
    .order("est_apellidos");
  if (grupo) consulta = consulta.eq("grupo_id", grupo).in("estado", ["asignada", "confirmada"]);
  else consulta = consulta.eq("modalidad", p.get("ver") === "virtual" ? "virtual" : "presencial");
  const { data, error } = await consulta;
  if (error) return new NextResponse("Sin permiso", { status: 403 });

  const filas = [
    ["Estado", "Quiere", "Programa", "Grupo", "Nombres", "Apellidos", "Edad", "Fecha de nacimiento", "Colegio", "Curso", "Ciudad", "Mamá/papá/tutor", "Parentesco", "Celular (WhatsApp)", "Correo", "Salud", "Autoriza fotos", "Notas", "Fecha de inscripción"],
    ...((data ?? []) as (Inscripcion & { grupo: Grupo | null })[]).map((i) => [
      i.estado, nombreTipo(i.oferta), i.grupo?.programa ?? i.programa, i.grupo ? textoGrupo(i.grupo) : "", i.est_nombres, i.est_apellidos, String(edad(i.est_fecha_nacimiento) ?? ""),
      i.est_fecha_nacimiento ?? "", i.est_colegio, i.est_curso, i.est_ciudad, i.es_adulto ? "(se inscribió solo/a)" : i.tut_nombre, i.tut_parentesco,
      i.tut_celular, i.tut_correo, i.salud, i.autoriza_fotos ? "Sí" : "No", i.notas, i.creado_en.slice(0, 10),
    ]),
  ];
  const celda = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const csv = "﻿" + filas.map((f) => f.map((v) => celda(String(v ?? ""))).join(";")).join("\r\n");
  const nombre = grupo ? "lista-grupo" : `inscripciones-${p.get("ver") === "virtual" ? "virtuales" : "presenciales"}`;
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nombre}.csv"` },
  });
}
