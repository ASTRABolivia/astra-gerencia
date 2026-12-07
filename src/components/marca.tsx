import Image from "next/image";
import logo from "../../public/logo-astra.png";

/** Logo oficial de ASTRA con la etiqueta "Gerencia", como la de "Gestión 2027" del brochure. */
export function Marca({ claro = false, grande = false }: { claro?: boolean; grande?: boolean }) {
  return (
    <div className={`flex items-center ${grande ? "flex-col gap-4 text-center" : "gap-3"}`}>
      <Image src={logo} alt="ASTRA Bolivia" priority className={grande ? "size-24" : "size-11"} />
      <div className="leading-none">
        <p className={`titulo-astra ${grande ? "text-2xl" : "text-base"} ${claro ? "!text-white" : ""}`}>
          ASTRA Bolivia
        </p>
        <span
          className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
            claro ? "bg-white text-noche" : "bg-noche text-dorado"
          }`}
        >
          Gerencia
        </span>
      </div>
    </div>
  );
}
