/** Se muestra al instante mientras el servidor prepara la página (el menú lateral queda visible). */
export default function Cargando() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Cargando">
      <div className="mb-3 h-9 w-64 rounded-lg bg-linea" />
      <div className="mb-8 h-4 w-40 rounded bg-linea/70" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-white ring-1 ring-linea" />
        ))}
      </div>
      <div className="mt-6 h-72 rounded-2xl bg-white ring-1 ring-linea" />
    </div>
  );
}
