import { redirect } from "next/navigation";

/** Los grupos ahora se ven por colegio, en la portada de Academy. */
export default function Grupos() {
  redirect("/academy");
}
