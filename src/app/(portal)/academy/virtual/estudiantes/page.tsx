import { Seccion } from "@/components/ui";
import { obtenerNexus } from "@/lib/nexus";
import { enlaceWhatsapp, type Inscripcion } from "@/lib/academy-opciones";
import { fecha, nombreDe } from "@/lib/formato";

type Fila = {
  id: string;
  nombre: string;
  email: string;
  ciudad: string | null;
  institucion: string | null;
  creado_en: string;
  inscripciones: { curso_id: string; completado_en: string | null }[];
};

/** Estudiantes: el jefe ve a todos; cada docente, a los inscritos en sus cursos (lo filtra la base). */
export default async function EstudiantesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { supabase, jefe } = await obtenerNexus();
  let consulta = supabase
    .from("nx_estudiantes")
    .select("id, nombre, email, ciudad, institucion, creado_en, inscripciones:nx_inscripciones(curso_id, completado_en)")
    .order("creado_en", { ascending: false })
    .limit(500);
  const buscar = (q ?? "").trim().replace(/[%,()]/g, "").slice(0, 60);
  if (buscar) consulta = consulta.or(`nombre.ilike.%${buscar}%,email.ilike.%${buscar}%,ciudad.ilike.%${buscar}%`);
  const [{ data }, { data: cursos }, { data: formulario }] = await Promise.all([
    consulta,
    supabase.from("nx_cursos").select("id, titulo"),
    // Quienes llegaron por el formulario de inscripción eligiendo "virtual" (con los datos de su familia).
    supabase.from("ac_inscripciones").select("*").eq("modalidad", "virtual").order("creado_en", { ascending: false }).limit(300),
  ]);
  const familias = (formulario ?? []) as Inscripcion[];
  const estudiantes = (data ?? []) as Fila[];
  const titulo = new Map((cursos ?? []).map((c) => [c.id as string, c.titulo as string]));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Seccion>{jefe ? "Estudiantes registrados" : "Estudiantes de tus cursos"}</Seccion>
          <p className="mt-1 text-sm text-gris">{estudiantes.length === 500 ? "Se muestran los 500 más recientes." : `${estudiantes.length} en total.`}</p>
        </div>
        <form className="flex gap-2">
          <label className="sr-only" htmlFor="q">
            Buscar
          </label>
          <input id="q" name="q" defaultValue={q} placeholder="Buscar por nombre, correo o ciudad" className="w-64 rounded-full border-0 bg-white px-4 py-2 text-sm ring-1 ring-linea focus:ring-2 focus:ring-noche focus:outline-none" />
          <button className="rounded-full bg-noche px-4 py-2 text-sm font-medium text-white">Buscar</button>
        </form>
      </div>
      {estudiantes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-gris">
          {buscar ? "Nadie coincide con esa búsqueda." : "Todavía no hay estudiantes. Se registran solos en ASTRA Academy (astrabolivia.org/academy)."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-linea">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-linea text-xs uppercase tracking-wide text-gris">
              <tr>
                <th className="px-4 py-3 font-semibold">Estudiante</th>
                <th className="px-4 py-3 font-semibold">Ciudad · institución</th>
                <th className="px-4 py-3 font-semibold">Cursos</th>
                <th className="px-4 py-3 font-semibold">Se registró</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              {estudiantes.map((e) => (
                <tr key={e.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium text-noche">{nombreDe(e)}</p>
                    <p className="text-xs text-gris">{e.email}</p>
                  </td>
                  <td className="px-4 py-3 text-gris">{[e.ciudad, e.institucion].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-4 py-3">
                    {e.inscripciones.length === 0 ? (
                      <span className="text-gris">Ninguno</span>
                    ) : (
                      <ul className="flex flex-col gap-0.5">
                        {e.inscripciones.map((i) => (
                          <li key={i.curso_id} className="text-noche">
                            {titulo.get(i.curso_id) ?? "Curso"}
                            {i.completado_en && <span className="ml-1.5 text-xs font-semibold text-emerald-700">✓ completó</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-gris">{fecha(e.creado_en.slice(0, 10))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {familias.length > 0 && (
        <section className="mt-10">
          <Seccion>Inscritos por el formulario ({familias.length})</Seccion>
          <p className="mt-1 mb-4 text-sm text-gris">Eligieron cursos virtuales en astrabolivia.org/academy/inscripcion. Aquí están los datos de contacto de su familia.</p>
          <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-linea">
            <table className="w-full text-left text-sm">
              <thead className="bg-fondo text-xs uppercase tracking-wide text-gris">
                <tr>
                  <th className="px-4 py-3">Estudiante</th>
                  <th className="px-4 py-3">Colegio y curso</th>
                  <th className="px-4 py-3">Contacto</th>
                  <th className="px-4 py-3">Fecha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {familias.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3 font-medium text-noche">
                      {f.est_nombres} {f.est_apellidos}
                      <span className="block text-xs font-normal text-gris">{f.est_correo || "Cuenta del equipo"}</span>
                    </td>
                    <td className="px-4 py-3 text-gris">{[f.est_colegio, f.est_curso].filter(Boolean).join(" · ")}</td>
                    <td className="px-4 py-3">
                      <span className="block text-noche">{f.es_adulto ? "Se inscribió solo/a" : `${f.tut_nombre} (${f.tut_parentesco})`}</span>
                      <a href={enlaceWhatsapp(f.tut_celular)} target="_blank" rel="noreferrer" className="text-xs font-semibold text-emerald-700 hover:underline">
                        WhatsApp {f.tut_celular}
                      </a>
                    </td>
                    <td className="px-4 py-3 text-gris">{fecha(f.creado_en.slice(0, 10))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
