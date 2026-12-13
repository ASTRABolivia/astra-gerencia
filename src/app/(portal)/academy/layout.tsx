import { CabeceraAcademy } from "@/components/academy/cabecera";
import { SubnavAcademy } from "@/components/academy/subnav";
import { obtenerAcademy } from "@/lib/academy";

/** Vista del área Academy: inscripciones presenciales, grupos con su mentor y listas. Colores del isotipo de ASTRA Academy. */
export default async function AcademyLayout({ children }: { children: React.ReactNode }) {
  const { supabase, academy, delArea } = await obtenerAcademy();
  const { count } = delArea
    ? await supabase.from("ac_inscripciones").select("id", { count: "exact", head: true }).eq("modalidad", "presencial").in("estado", ["nueva", "espera"])
    : { count: 0 };
  return (
    <>
      <CabeceraAcademy antetitulo="ASTRA Academy · Educación" titulo={academy.nombre} descripcion={delArea ? "Colegios, grupos con su mentor, estudiantes, cursos virtuales, tareas y eventos." : "Tus grupos: estudiantes y sus notas."}>
        <SubnavAcademy delArea={delArea} espera={count ?? 0} />
      </CabeceraAcademy>
      {children}
    </>
  );
}
