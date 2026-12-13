import Link from "next/link";
import { Portada } from "@/components/nexus/portada";
import { Seccion, botonPrincipal } from "@/components/ui";
import { obtenerNexus } from "@/lib/nexus";
import { SELECT_CURSO, estadoCurso, tema, textoNivel, type Curso } from "@/lib/nexus-opciones";

type Fila = Curso & {
  lecciones: { count: number }[];
  inscripciones: { count: number }[];
  docentes: { perfil_id: string }[];
};

/** Cursos en línea: los que enseño (o todos, si soy jefe de Academy) y cifras generales. */
export default async function NexusPage() {
  const { supabase, perfil, jefe } = await obtenerNexus();
  const [{ data }, { count: estudiantes }] = await Promise.all([
    supabase
      .from("nx_cursos")
      .select(`${SELECT_CURSO}, lecciones:nx_lecciones(count), inscripciones:nx_inscripciones(count), docentes:nx_curso_docentes(perfil_id)`)
      .order("destacado", { ascending: false })
      .order("creado_en", { ascending: false }),
    jefe ? supabase.from("nx_estudiantes").select("id", { count: "exact", head: true }) : Promise.resolve({ count: null }),
  ]);
  const cursos = (data ?? []) as unknown as Fila[];
  const mios = cursos.filter((c) => jefe || c.docentes.some((d) => d.perfil_id === perfil.id));
  const otros = cursos.filter((c) => !mios.includes(c));
  const enRevision = mios.filter((c) => c.estado === "revision");
  const publicados = cursos.filter((c) => c.estado === "publicado").length;
  const inscripciones = mios.reduce((s, c) => s + (c.inscripciones?.[0]?.count ?? 0), 0);

  const cifras = [
    { valor: publicados, texto: "cursos publicados" },
    { valor: inscripciones, texto: jefe ? "inscripciones" : "inscripciones en tus cursos" },
    ...(jefe ? [{ valor: estudiantes ?? 0, texto: "estudiantes registrados" }] : []),
  ];

  return (
    <>
      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        {cifras.map((c) => (
          <div key={c.texto} className="rounded-2xl bg-white p-5 ring-1 ring-linea">
            <p className="titulo-astra text-3xl">{c.valor}</p>
            <p className="mt-1 text-sm text-gris">{c.texto}</p>
          </div>
        ))}
      </div>

      {jefe && enRevision.length > 0 && (
        <div className="mb-8 rounded-2xl bg-sky-50 p-5 ring-1 ring-sky-200">
          <p className="text-sm font-semibold text-noche">Esperan tu visto bueno para publicarse:</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {enRevision.map((c) => (
              <li key={c.id}>
                <Link href={`/academy/virtual/cursos/${c.id}`} className="inline-flex rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-noche ring-1 ring-sky-200 hover:ring-noche">
                  {c.titulo} →
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Seccion>{jefe ? "Todos los cursos" : "Cursos que enseñas"}</Seccion>
        <Link href="/academy/virtual/cursos/nuevo" className={botonPrincipal}>
          + Nuevo curso
        </Link>
      </div>
      {mios.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-gris">
          Todavía no tienes cursos. Crea el primero con «+ Nuevo curso».
        </p>
      ) : (
        <Lista cursos={mios} />
      )}

      {otros.length > 0 && (
        <>
          <Seccion className="mt-10 mb-4">Otros cursos publicados</Seccion>
          <Lista cursos={otros} />
        </>
      )}
    </>
  );
}

function Lista({ cursos }: { cursos: Fila[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cursos.map((c) => {
        const e = estadoCurso(c.estado);
        return (
          <li key={c.id}>
            <Link href={`/academy/virtual/cursos/${c.id}`} className="flex h-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-linea transition hover:ring-2 hover:ring-noche">
              <div className="relative">
                <Portada curso={c} className="h-28" />
                <span className={`absolute top-3 left-3 rounded-full px-3 py-1 text-xs font-bold ${e.clase}`}>{e.nombre}</span>
                {c.destacado && <span className="absolute top-3 right-3 rounded-full bg-dorado px-2.5 py-1 text-xs font-bold text-noche">★ Destacado</span>}
              </div>
              <div className="flex flex-1 flex-col gap-1.5 p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-rojo">
                  {tema(c.tema).nombre} · {textoNivel(c.nivel)}
                </p>
                <p className="font-bold text-noche">{c.titulo}</p>
                <p className="mt-auto pt-3 text-xs text-gris">
                  {c.lecciones?.[0]?.count ?? 0} lecciones · {c.inscripciones?.[0]?.count ?? 0} inscritos
                </p>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
