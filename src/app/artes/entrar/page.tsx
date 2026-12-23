import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Porta } from "@/components/artes/capa";
import { Entrar } from "@/components/artes/porta";
import { quemE } from "@/lib/artes/acesso";

export const metadata: Metadata = { title: "Entrar" };
export default async function EntrarPage() {
  if (await quemE()) redirect("/artes");
  return <Porta titulo="Suas artes, do seu jeito."><Entrar /></Porta>;
}
