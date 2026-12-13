import Link from "next/link";
import { redirect } from "next/navigation";
import { PantallaAcceso } from "@/components/pantalla-acceso";
import { URL_NEXUS } from "@/lib/nexus-opciones";
import { crearCliente } from "@/lib/supabase/server";

/**
 * Una cuenta de estudiante de ASTRA Academy (cursos en línea) abrió el portal del equipo.
 * No se cierra su sesión (es la misma de ASTRA Academy): se le ofrece volver o entrar con otra cuenta.
 */
export default async function SinAccesoPage() {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: perfil } = await supabase.from("perfiles").select("id").eq("id", user.id).maybeSingle();
  if (perfil) redirect("/");

  return (
    <PantallaAcceso titulo="Portal del equipo" subtitulo="Tu cuenta es de estudiante de ASTRA Academy">
      <p className="text-sm leading-relaxed text-gris">
        Este portal es solo para el equipo de ASTRA. Con <strong className="text-noche">{user.email}</strong> puedes seguir tus cursos en ASTRA Academy.
      </p>
      <div className="mt-6 flex flex-col gap-3">
        <a href={URL_NEXUS} className="inline-flex items-center justify-center rounded-full bg-noche px-5 py-2.5 text-sm font-medium text-white hover:bg-noche-suave">
          Ir a mis cursos
        </a>
        <Link href="/salir" prefetch={false} className="inline-flex items-center justify-center rounded-full bg-white px-5 py-2.5 text-sm font-medium text-noche ring-1 ring-linea hover:bg-fondo">
          Entrar con otra cuenta
        </Link>
      </div>
    </PantallaAcceso>
  );
}
