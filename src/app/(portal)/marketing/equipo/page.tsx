import { Boton, Formulario } from "@/components/formulario";
import { Chip, SeccionMkt } from "@/components/marketing/ui";
import { Avatar, Tarjeta } from "@/components/ui";
import { guardarRoles } from "@/lib/acciones/marketing";
import { equipoMarketing, obtenerMarketing } from "@/lib/marketing";
import { ROLES_MKT, op } from "@/lib/marketing-opciones";

/** Marketing · Equipo y roles (producción audiovisual, diseño, edición, redes). */
export default async function EquipoMarketingPage() {
  const { supabase, jefe, marketing } = await obtenerMarketing();
  const equipo = (await equipoMarketing(supabase, marketing.id)).filter((m) => m.rol_area !== "admin" || m.roles.length);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Tarjeta>
        <SeccionMkt>Equipo de Marketing</SeccionMkt>
        {equipo.length === 0 && <p className="text-sm text-gris">Aún no hay personas en Marketing. El admin las agrega en Equipo.</p>}
        <ul className="divide-y divide-linea">
          {equipo.map((m) => (
            <li key={m.id} className="py-4">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar persona={m} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-noche">{m.nombre || m.email}</p>
                  <p className="text-xs text-gris">{m.rol_area === "jefe" ? "Jefe de Marketing" : m.rol_area === "admin" ? "Admin" : "Miembro"}</p>
                </div>
                {!jefe && (
                  <span className="flex flex-wrap gap-1.5">
                    {m.roles.length ? m.roles.map((r) => <Chip key={r} clase="bg-violet-100 text-violet-800">{op(ROLES_MKT, r).texto}</Chip>) : <span className="text-xs text-gris">Sin rol</span>}
                  </span>
                )}
              </div>
              {jefe && (
                <Formulario accion={guardarRoles.bind(null, m.id)} className="mt-3 flex flex-wrap items-center gap-2">
                  {ROLES_MKT.map((r) => (
                    <label key={r.valor} className="flex cursor-pointer items-center gap-2 rounded-full bg-fondo px-3 py-1.5 text-sm text-noche ring-1 ring-linea has-checked:bg-violet-50 has-checked:ring-violet-400" title={r.detalle}>
                      <input type="checkbox" name="rol" value={r.valor} defaultChecked={m.roles.includes(r.valor)} className="size-4 accent-violet-600" />
                      {r.texto}
                    </label>
                  ))}
                  <Boton variante="secundario">Guardar</Boton>
                </Formulario>
              )}
            </li>
          ))}
        </ul>
      </Tarjeta>
      <Tarjeta className="h-fit">
        <SeccionMkt>Qué puede hacer cada rol</SeccionMkt>
        <ul className="space-y-3 text-sm">
          {ROLES_MKT.map((r) => (
            <li key={r.valor}>
              <p className="font-semibold text-noche">{r.texto}</p>
              <p className="text-gris">{r.detalle}</p>
            </li>
          ))}
          <li>
            <p className="font-semibold text-noche">Jefe de Marketing y admin</p>
            <p className="text-gris">Crean y asignan publicaciones y sesiones, y dan el visto bueno. Solo ellos ven lo que espera aprobación.</p>
          </li>
        </ul>
      </Tarjeta>
    </div>
  );
}
