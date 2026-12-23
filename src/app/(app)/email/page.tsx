import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { Campanhas, NovaCampanha } from "@/components/email/campanhas";
import { Contatos } from "@/components/email/contatos";
import { MarcaPainel } from "@/components/email/marca";
import { NovaMarca } from "@/components/email/nova-marca";
import { Resultados } from "@/components/email/resultados";
import { Segmentos } from "@/components/email/segmentos";
import { Seg } from "@/components/motion/seg";
import { Hero } from "@/components/ui/hero";
import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { companies, emCampaigns, emSegments } from "@/lib/db/schema";
import type { Registro } from "@/lib/email/resend";
import {
  contar, emailPronto, enviadosHoje, faltaNaMarca, lerRegras, listarMarcas, numerosDaMarca, numerosPorCampanha, saude, valoresDosCampos, virarAgendadas,
} from "@/lib/email/servico";
import { nomePlataforma } from "@/lib/email/tipos";
import { isStorageConfigured } from "@/lib/social/storage";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "E-mail" };

const ABAS = [
  { key: "campanhas", nome: "Campanhas" },
  { key: "contatos", nome: "Contatos" },
  { key: "segmentos", nome: "Segmentos" },
  { key: "resultados", nome: "Resultados" },
  { key: "marca", nome: "Marca e envio" },
] as const;

export default async function EmailPage({ searchParams }: { searchParams: Promise<{ marca?: string; aba?: string }> }) {
  const p = await searchParams;
  if (!(await emailPronto())) {
    return (
      <div className="page">
        <Hero eyebrow="E-mail marketing" title="Falta preparar o banco" detail="Rode a migração 0009 para abrir esta área." />
      </div>
    );
  }
  const [marcas, admin] = await Promise.all([listarMarcas(), isAdmin()]);
  const marca = marcas.find((m) => m.slug === p.marca) ?? marcas[0];
  const empresas = admin ? await db.select({ id: companies.id, name: companies.name, color: companies.color }).from(companies).orderBy(companies.id) : [];
  if (!marca) {
    return (
      <div className="page">
        <Hero eyebrow="E-mail marketing" title="Nenhuma marca ainda" detail="Crie a primeira para montar a base e as campanhas." actions={admin && <NovaMarca empresas={empresas} />} />
      </div>
    );
  }
  const foraDaqui = marca.provider === "rd";
  const aba = foraDaqui ? "marca" : (ABAS.find((a) => a.key === p.aba)?.key ?? "campanhas");
  await virarAgendadas(marca.id);

  const [base, campanhas, segmentos, numeros, hoje] = await Promise.all([
    contar(marca.id, []),
    db.select().from(emCampaigns).where(eq(emCampaigns.brandId, marca.id)).orderBy(desc(emCampaigns.updatedAt)),
    db.select().from(emSegments).where(eq(emSegments.brandId, marca.id)).orderBy(asc(emSegments.name)),
    numerosPorCampanha(marca.id),
    enviadosHoje(marca.id),
  ]);
  const falta = faltaNaMarca(marca);
  const links = (q: { marca?: string; aba?: string }) => `/email?marca=${q.marca ?? marca.slug}&aba=${q.aba ?? aba}`;

  const titulo = foraDaqui
    ? "As campanhas saem pelo RD"
    : base.ativos === 0
      ? "Comece pela base"
      : `${base.ativos.toLocaleString("pt-BR")} ${base.ativos === 1 ? "pessoa pode" : "pessoas podem"} receber`;
  const detalhe = foraDaqui
    ? "A base, os segmentos e os envios desta marca ficam no RD Marketing."
    : marca.paused
      ? `Envios parados: ${marca.pauseReason}`
      : falta.length
        ? `Para enviar: ${falta[0].charAt(0).toLowerCase()}${falta[0].slice(1)}`
        : `Pronta para enviar pelo ${nomePlataforma(marca.provider)}. Hoje cabem mais ${Math.max(0, marca.dailyLimit - hoje).toLocaleString("pt-BR")}.`;

  return (
    <div className="page">
      <Hero
        eyebrow={`E-mail marketing, ${marca.name}`}
        title={titulo}
        detail={detalhe}
        actions={!foraDaqui && <NovaCampanha brandId={marca.id} />}
      >
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Seg label="Marca">
            {marcas.map((m) => (
              <Link key={m.id} href={links({ marca: m.slug })} aria-current={m.id === marca.id ? "page" : undefined} prefetch={false}>
                <i className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} />
                {m.name}
              </Link>
            ))}
          </Seg>
          {admin && <NovaMarca empresas={empresas} />}
        </div>
      </Hero>

      {!foraDaqui && (
        <Seg label="Parte" className="self-start">
          {ABAS.map((a) => (
            <Link key={a.key} href={links({ aba: a.key })} aria-current={a.key === aba ? "page" : undefined} prefetch={false} scroll={false}>
              {a.nome}
              {a.key === "contatos" && <span className="conta">{base.total}</span>}
              {a.key === "marca" && falta.length > 0 && <span className="conta">{falta.length}</span>}
            </Link>
          ))}
        </Seg>
      )}

      {aba === "campanhas" && (
        <Campanhas
          campanhas={campanhas.map((c) => ({
            id: c.id, title: c.title, subject: c.subject, status: c.status, nota: c.statusNote, quando: (c.scheduledAt ?? c.sentAt ?? c.updatedAt).toISOString(),
            publico: c.audience ?? segmentos.find((s) => s.id === c.segmentId)?.name ?? "Toda a base", autor: c.approvedBy ?? c.createdBy, n: numeros.get(c.id) ?? null,
          }))}
        />
      )}
      {aba === "contatos" && (
        <Contatos brandId={marca.id} doPedro={marca.slug === "pedro-santos"} admin={admin} vazia={base.total === 0} valores={await valoresDosCampos(marca.id)} key={marca.id} />
      )}
      {aba === "segmentos" && (
        <Segmentos
          brandId={marca.id}
          valores={await valoresDosCampos(marca.id)}
          segmentos={await Promise.all(segmentos.map(async (s) => {
            const regras = lerRegras(s.rules);
            return { id: s.id, name: s.name, regras, ...(await contar(marca.id, regras)) };
          }))}
        />
      )}
      {aba === "resultados" && (
        <Resultados
          n={await numerosDaMarca(marca.id, 90)}
          saude={await saude(marca.id)}
          campanhas={campanhas.filter((c) => c.status === "enviada").map((c) => ({ id: c.id, title: c.title, quando: (c.sentAt ?? c.updatedAt).toISOString(), n: numeros.get(c.id) ?? null }))}
        />
      )}
      {aba === "marca" && (
        <MarcaPainel
          key={marca.id}
          admin={admin}
          podeSubir={isStorageConfigured()}
          falta={falta}
          marca={{
            id: marca.id, name: marca.name, color: marca.color, logoUrl: marca.logoUrl, provider: marca.provider, chave: marca.apiKeyEnc ? (marca.apiKeyHint ?? "") : null,
            retorno: !!marca.webhookSecretEnc, domain: marca.domain, domainStatus: marca.domainStatus, registros: (marca.domainRecords as Registro[] | null) ?? [],
            fromName: marca.fromName, fromLocal: marca.fromLocal, replyTo: marca.replyTo, footerAddress: marca.footerAddress, footerReason: marca.footerReason,
            dailyLimit: marca.dailyLimit, paused: marca.paused, pauseReason: marca.pauseReason, testada: !!marca.testedAt,
          }}
        />
      )}
    </div>
  );
}
