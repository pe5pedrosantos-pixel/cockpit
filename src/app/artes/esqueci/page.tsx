import type { Metadata } from "next";
import { Porta } from "@/components/artes/capa";
import { Esqueci } from "@/components/artes/porta";

export const metadata: Metadata = { title: "Esqueci a senha" };
export default function EsqueciPage() {
  return <Porta titulo="Acontece."><Esqueci /></Porta>;
}
