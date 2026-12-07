# Portal de Gerencia · ASTRA Bolivia

Portal interno para que el equipo de ASTRA vea y actualice sus tareas.
Funciona en **astrabolivia.org/gerencia**.

## Qué hace

- **Login con correo y contraseña.** Solo entran las personas que el administrador agrega; nadie de afuera puede registrarse.
- **Tareas** con nombre, detalle, área, responsable, fecha de inicio, fecha de entrega, prioridad, estado y % de avance.
- **Notas de seguimiento** en cada tarea (avances, dudas e indicaciones), con autor y hora.
- **Inicio** con tus tareas abiertas, las vencidas, las que se entregan en los próximos 7 días y el avance por área.
- **Áreas** (Marketing, Academy e Investigación ya vienen creadas). Se pueden agregar más.
- **Equipo**: agregar personas, cambiar su rol o área, restablecer contraseñas y quitar el acceso.

### Quién puede hacer qué

| | Administrador | Jefe de área | Miembro |
|---|---|---|---|
| Ver tareas | Todas | Las de su área y las suyas | Solo las suyas |
| Crear y asignar tareas | En cualquier área | Solo en su área | No |
| Actualizar estado y avance | Sí | Sí | Solo en sus tareas |
| Escribir notas | Sí | En tareas de su área | En sus tareas |
| Crear áreas | Sí | Sí | Solo si el admin lo activa en *Equipo → Ajustes* |
| Agregar personas y cambiar roles | Sí | No | No |

Estos permisos se aplican en la base de datos misma, no solo en la pantalla.
Aunque alguien intentara saltarse la página, no podría ver ni tocar lo que no le corresponde.

---

## Cómo ponerlo en línea (una sola vez, unos 30 minutos)

Necesitas tres cuentas gratuitas: **Supabase** (base de datos y login), **GitHub** (guarda el código) y **Vercel** (lo publica).
Te conviene crearlas con un correo de ASTRA, no con uno personal.

### Paso 1 · Crear la base de datos en Supabase

1. Entra en [supabase.com](https://supabase.com), crea una cuenta y pulsa **New project**.
   - Nombre: `astra-gerencia`.
   - Región: **South America (São Paulo)**, que es la más cercana a Bolivia.
   - Guarda la contraseña de la base de datos en un lugar seguro.
2. Cuando el proyecto esté listo, ve a **SQL Editor → New query**. Abre el archivo `supabase/schema.sql` de esta carpeta, copia todo su contenido, pégalo y pulsa **Run**. Debe decir *Success*.
3. Ve a **Authentication → Sign In / Providers** y **desactiva** “Allow new users to sign up”. Así nadie puede crearse una cuenta por su cuenta.
4. Ve a **Project Settings → API Keys** (o *API*) y copia estos tres datos para el paso 3:
   - **Project URL**
   - La clave **anon / publishable** (es pública)
   - La clave **service_role / secret**. Es secreta: no la mandes por WhatsApp ni la pegues en el código.

### Paso 2 · Crear tu cuenta de administrador

1. En Supabase ve a **Authentication → Users → Add user → Create new user**. Escribe tu correo y una contraseña, y deja marcado **Auto Confirm User**.
2. Ve a **SQL Editor → New query**, pega esto (cambia el correo por el tuyo) y pulsa **Run**:

   ```sql
   update public.perfiles
   set rol = 'admin', activo = true, debe_cambiar_clave = false, nombre = 'Tu Nombre'
   where email = 'tucorreo@astrabolivia.org';
   ```

A las demás personas las agregas después desde el propio portal, en la sección **Equipo**.

### Paso 3 · Subir el código a GitHub y publicarlo en Vercel

1. En [github.com](https://github.com) crea un repositorio **privado** llamado `astra-gerencia`.
2. Pulsa **uploading an existing file** y arrastra **todo el contenido** de esta carpeta (no la carpeta en sí). Luego pulsa **Commit changes**.
3. En [vercel.com](https://vercel.com), dentro del equipo de ASTRA, pulsa **Add New → Project** y elige el repositorio `astra-gerencia`.
4. Antes de pulsar *Deploy*, abre **Environment Variables** y agrega estas cuatro:

   | Nombre | Valor |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | El Project URL de Supabase |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | La clave anon / publishable |
   | `SUPABASE_SERVICE_ROLE_KEY` | La clave service_role / secret |
   | `DOMINIOS_PERMITIDOS` | `astrabolivia.org,www.astrabolivia.org` |

5. Pulsa **Deploy**. En uno o dos minutos tendrás una dirección como `astra-gerencia.vercel.app`. El portal se abre en `astra-gerencia.vercel.app/gerencia`.

Este es un proyecto aparte dentro de la misma cuenta de Vercel. Con el plan Pro no tiene costo extra.

### Paso 4 · Que aparezca en astrabolivia.org/gerencia

Esto lo hace tu desarrolladora en la web principal: son unas pocas líneas y no toca nada de lo que ya existe.
Cambia `astra-gerencia.vercel.app` por la dirección real del paso 3.

**Si la web principal está hecha con Next.js**, en su `next.config.js` / `next.config.ts`:

```js
async rewrites() {
  return [
    { source: "/gerencia", destination: "https://astra-gerencia.vercel.app/gerencia" },
    { source: "/gerencia/:path*", destination: "https://astra-gerencia.vercel.app/gerencia/:path*" },
  ];
}
```

**Si está hecha con otra herramienta**, en un archivo `vercel.json` en la raíz de la web principal:

```json
{
  "rewrites": [
    { "source": "/gerencia", "destination": "https://astra-gerencia.vercel.app/gerencia" },
    { "source": "/gerencia/:path*", "destination": "https://astra-gerencia.vercel.app/gerencia/:path*" }
  ]
}
```

Después de publicar ese cambio, **astrabolivia.org/gerencia** muestra el portal.

---

## Uso diario

- **Agregar a alguien:** *Equipo → Agregar persona*. El portal genera una contraseña temporal y un botón para copiar el mensaje de bienvenida, que le mandas por WhatsApp. En su primer ingreso, la persona crea su propia contraseña.
- **Si alguien olvida su contraseña:** *Equipo →* toca su nombre *→ Restablecer contraseña* y le envías la nueva contraseña temporal.
- **Si alguien deja ASTRA:** *Equipo →* su nombre *→ Quitar acceso*. Sus tareas y notas se conservan.
- **Cambiar los colores:** en `src/app/globals.css` están `--marca` (color principal) y `--noche` (fondo del menú).

## A tener en cuenta

- **Plan gratuito de Supabase:** si nadie usa el portal durante 7 días, el proyecto se pausa y hay que reactivarlo con un clic desde supabase.com. Si el equipo lo usa a diario, no pasa. El plan Pro (25 USD/mes) quita la pausa.
- **Respaldos:** el plan gratuito no incluye copias de seguridad automáticas. Cuando el portal tenga información importante, conviene pasar a Pro.
- La carpeta `node_modules` no se sube a GitHub; Vercel la instala sola.

## Para programadores

Hecho con Next.js 15 (App Router, Server Actions), Supabase (Auth + Postgres con RLS) y Tailwind CSS 4. Usa `basePath: "/gerencia"`.

```bash
cp .env.example .env.local   # completar con los datos de Supabase
npm install
npm run dev                  # http://localhost:3000/gerencia
```

- `supabase/schema.sql` tiene las tablas, triggers y políticas RLS. Los permisos se validan en la base de datos.
- `src/lib/acciones/` contiene las Server Actions. La clave `service_role` solo se usa en `equipo.ts` y `auth.ts`, después de comprobar el rol de quien llama.
- Las cuentas se crean con `auth.admin.createUser` y contraseña temporal, así que no depende del SMTP de Supabase, que en el plan gratuito solo envía correos a los miembros del equipo de Supabase.
