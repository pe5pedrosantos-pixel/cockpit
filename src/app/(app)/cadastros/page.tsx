import { CompanyCard } from "@/components/company-card";
import { Hero } from "@/components/ui/hero";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CategoryManager } from "@/components/category-manager";
import { CompanyFormDialog } from "@/components/company-form";
import { getAllCompanies, getCategories } from "@/lib/queries";
import { TeamManager } from "@/components/team-manager";
import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function CadastrosPage() {
  const admin = await isAdmin();
  const [companies, categories, team] = await Promise.all([
    getAllCompanies(),
    getCategories(),
    admin
      ? db.select().from(users).where(eq(users.role, "colaborador")).orderBy(asc(users.name)) : Promise.resolve([]),
  ]);
  const now = new Date();
  const members = team.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    jobTitle: u.jobTitle,
    isActive: u.isActive,
    hasPassword: !!u.passwordHash,
    invitePending: !!u.inviteExpiresAt && u.inviteExpiresAt > now,
  }));

  const ativas = companies.filter((c) => c.isActive).length;

  return (
    <div className="page">
      <Hero
        eyebrow="Cadastros"
        title={`${ativas} ${ativas === 1 ? "empresa ativa" : "empresas ativas"}`}
        detail={`${categories.length} categorias de entrega${admin ? ` e ${members.length} ${members.length === 1 ? "pessoa" : "pessoas"} na equipe` : ""}.`}
        actions={<CompanyFormDialog />}
      />
      <Tabs defaultValue="empresas">
        <TabsList>
          <TabsTrigger value="empresas">Empresas</TabsTrigger>
          {admin && <TabsTrigger value="equipe">Equipe</TabsTrigger>}
          <TabsTrigger value="categorias">Categorias</TabsTrigger>
        </TabsList>
        <TabsContent value="empresas">
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {companies.map((c) => (
              <CompanyCard key={c.id} company={c} />
            ))}
          </div>
        </TabsContent>
        {admin && (
          <TabsContent value="equipe">
            <section className="painel">
              <h2>Equipe</h2>
              <TeamManager members={members} />
            </section>
          </TabsContent>
        )}
        <TabsContent value="categorias">
          <section className="painel">
            <h2>Categorias de entrega</h2>
            <CategoryManager categories={categories} />
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
