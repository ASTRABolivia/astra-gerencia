import { redirect } from "next/navigation";
import { Marca } from "@/components/marca";
import { crearCliente } from "@/lib/supabase/server";
import { FormularioLogin } from "./formulario-login";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  const { motivo } = await searchParams;
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/");

  const aviso = motivo === "inactivo" ? "Tu cuenta no está activa. Habla con el administrador." : undefined;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--noche)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Marca claro />
        </div>
        <div className="rounded-2xl bg-white p-7 shadow-xl">
          <h1 className="text-lg font-semibold text-slate-900">Portal del equipo</h1>
          <p className="mt-1 mb-6 text-sm text-slate-500">Entra con el correo y la contraseña que te dio el administrador.</p>
          <FormularioLogin aviso={aviso} />
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">
          ¿Olvidaste tu contraseña? Pide al administrador que la restablezca.
        </p>
      </div>
    </div>
  );
}
