import { CabeceraAcademy } from "@/components/academy/cabecera";
import { SubnavAcademy } from "@/components/academy/subnav";
import { obtenerAcademy } from "@/lib/academy";

/** Vista del área Academy: inscripciones presenciales, grupos con su mentor y listas. Colores del isotipo de ASTRA Academy. */
export default async function AcademyLayout({ children }: { children: React.ReactNode }) {
  const { supabase, academy, delArea } = await obtenerAcademy();
  const { data: esperan } = delArea
    ? await supabase.from("ac_inscripciones").select("oferta").eq("modalidad", "presencial").in("estado", ["nueva", "espera"])
    : { data: [] };
  const espera = { modular: 0, taller: 0 };
  for (const x of (esperan ?? []) as { oferta: "modular" | "taller" }[]) espera[x.oferta === "taller" ? "taller" : "modular"]++;
  return (
    <>
      <CabeceraAcademy antetitulo="ASTRA Academy · Educación" titulo={academy.nombre} descripcion={delArea ? "Cursos modulares y talleres en los colegios, estudiantes, cursos virtuales, tareas y eventos." : "Tus grupos: estudiantes y sus notas."}>
        <SubnavAcademy delArea={delArea} espera={espera} />
      </CabeceraAcademy>
      {children}
    </>
  );
}
