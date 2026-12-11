"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { avisarEventoNuevo } from "../correo";
import { nombreDe } from "../formato";
import { TIPOS_EVENTO, esDe, op } from "../marketing-opciones";
import { obtenerSesion } from "../sesion";
import { crearClienteAdmin } from "../supabase/server";
import type { Estado } from "../tipos";

/*
 * Eventos de las áreas (talleres, entregas de certificados, observaciones…).
 * Los carga cualquiera del área; los edita o borra quien los cargó o el jefe del área.
 * Marketing los ve todos para preparar sus campañas. Permisos reales: RLS.
 */

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;

function leer(fd: FormData) {
  const titulo = texto(fd, "titulo");
  const tipo = texto(fd, "tipo") || "otro";
  const fecha = texto(fd, "fecha");
  const fin = texto(fd, "fecha_fin");
  const hora = texto(fd, "hora");
  if (titulo.length < 2 || titulo.length > 140) return { error: "Escribe el nombre del evento." } as const;
  if (!esDe(TIPOS_EVENTO, tipo)) return { error: "Elige el tipo de evento." } as const;
  if (!FECHA.test(fecha)) return { error: "Elige la fecha del evento." } as const;
  if (fin && (!FECHA.test(fin) || fin < fecha)) return { error: "La fecha de fin no puede ser antes del inicio." } as const;
  if (hora && !HORA.test(hora)) return { error: "Revisa la hora." } as const;
  return {
    datos: { titulo, tipo, fecha, fecha_fin: fin || null, hora: hora || null, lugar: texto(fd, "lugar") || null, descripcion: texto(fd, "descripcion") || null },
  } as const;
}

export async function crearEvento(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, perfil } = await obtenerSesion();
  const areaId = texto(fd, "area_id");
  const r = leer(fd);
  if ("error" in r) return { error: r.error };
  const { error } = await supabase.from("eventos").insert({ ...r.datos, area_id: areaId, creado_por: perfil.id });
  if (error) return { error: "No se pudo guardar. Solo puedes cargar eventos de tus áreas." };

  // Todo el equipo se entera: un correo a cada persona activa (menos a quien lo cargó).
  const datos = r.datos;
  const quien = nombreDe(perfil);
  after(async () => {
    try {
      const admin = crearClienteAdmin();
      const [{ data: personas }, { data: area }] = await Promise.all([
        admin.from("perfiles").select("id, email, nombre").eq("activo", true).neq("id", perfil.id),
        admin.from("areas").select("nombre").eq("id", areaId).maybeSingle(),
      ]);
      const para = (personas ?? []).filter((p) => p.email).map((p) => ({ email: p.email as string, nombre: nombreDe(p) }));
      if (!para.length) return;
      await avisarEventoNuevo({
        para,
        cargadoPor: quien,
        evento: { ...datos, tipo: op(TIPOS_EVENTO, datos.tipo).texto, area: area?.nombre ?? "—" },
        ruta: "/#eventos",
      });
    } catch (e) {
      console.error("[correo] Error avisando el evento:", e);
    }
  });

  revalidatePath("/", "layout");
  return { ok: `Evento “${r.datos.titulo}” cargado. Le avisamos por correo a todo el equipo.` };
}

export async function editarEvento(id: string, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const r = leer(fd);
  if ("error" in r) return { error: r.error };
  const { data } = await supabase.from("eventos").update(r.datos).eq("id", id).select("id");
  if (!data?.length) return { error: "No se pudo guardar. Solo quien lo cargó o el jefe del área lo puede editar." };
  revalidatePath("/", "layout");
  return { ok: "Cambios guardados." };
}

export async function borrarEvento(id: string): Promise<Estado> {
  const { supabase } = await obtenerSesion();
  const { data } = await supabase.from("eventos").delete().eq("id", id).select("id");
  if (!data?.length) return { error: "Solo quien lo cargó o el jefe del área lo puede borrar." };
  revalidatePath("/", "layout");
  return { ok: "Evento borrado." };
}
