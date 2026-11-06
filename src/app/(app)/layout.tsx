import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies } from "@/lib/db/schema";
import { Sidebar } from "@/components/sidebar";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
/** uma tela travada falha em 1 minuto, não segura a instância por 5 */
export const maxDuration = 60;

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  // colaborador desativado (ou sessão inválida) volta para o login
  if (!session) redirect("/login");

  // uma única consulta para montar a navegação
  const list = await db
    .select({
      name: companies.name,
      slug: companies.slug,
      color: companies.color,
    })
    .from(companies)
    .where(
      and(eq(companies.isActive, true), eq(companies.hasDeliverables, true))
    )
    .orderBy(asc(companies.name));

  return (
    <div className="min-h-screen">
      <Sidebar companies={list} isAdmin={session.role === "admin"} userName={session.name} />
      <main className="md:pl-60">
        <div className="mx-auto max-w-5xl px-5 py-7 md:px-10 md:py-10">
          {children}
        </div>
      </main>
    </div>
  );
}
