import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { Cores } from "@/components/artes/cores";
import { Hero } from "@/components/ui/hero";
import { exigeCliente } from "@/lib/artes/acesso";
import { corValida, lerMarca, marcaParaCliente, tintaSobre } from "@/lib/artes/regras";
import { arquivosDe } from "@/lib/artes/servico";

export const metadata: Metadata = { title: "Marca" };

const REDE: Record<string, string> = { instagram: "Instagram", linkedin: "LinkedIn", site: "Site", youtube: "YouTube" };

export default async function MarcaPage() {
  const quem = await exigeCliente();
  const m = marcaParaCliente(lerMarca(quem.cliente.brand));
  const arquivos = await arquivosDe(quem.cliente.id);
  const logos = arquivos.filter((a) => a.kind === "logo");
  const cor = corValida(quem.cliente.color);
  const links = Object.entries(m.links).filter(([k, v]) => REDE[k] && /^https:\/\//.test(v));
  const vazia = m.cores.length + m.fontes.length + m.pilares.length + logos.length === 0 && !m.descricao && !m.tom;
  const clara = m.cores.map((c) => c.hex).find((h) => tintaSobre(corValida(h)) === "#15161a" && h.toUpperCase() !== cor.toUpperCase()) ?? "#ffffff";
  const escura = m.cores.map((c) => c.hex).find((h) => tintaSobre(corValida(h)) === "#ffffff") ?? "#15161a";
  const fundo = (v: string | null) => (v === "escuro" ? corValida(escura) : v === "destaque" ? cor : clara);

  return (
    <div className="page" style={{ "--c": cor, "--ct": tintaSobre(cor) } as React.CSSProperties}>
      <Hero eyebrow="A marca que usamos nas suas artes" title={quem.cliente.name} detail={m.tagline || undefined}>
        {links.length > 0 && (
          <p className="mt-5 flex flex-wrap gap-x-5 gap-y-1 font-bold">
            {links.map(([k, v]) => <a key={k} href={v} target="_blank" rel="noreferrer" className="underline decoration-2 underline-offset-4">{REDE[k]}</a>)}
          </p>
        )}
      </Hero>

      {vazia && <p className="painel text-ink-muted">Estamos montando a sua marca aqui. Se já tiver um manual ou o logo em bom tamanho, mande em <Link href="/artes/arquivos" className="font-semibold text-ink underline">Arquivos</Link>.</p>}

      {m.cores.length > 0 && <Cores cores={m.cores.map((c) => ({ ...c, hex: corValida(c.hex) }))} />}

      {logos.length > 0 && (
        <section className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Logos">
          {logos.map((l) => (
            <div key={l.id} className="logo" style={{ background: fundo(l.variant) }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.url} alt={`Logo ${quem.cliente.name}`} />
              <a href={l.url} download={l.name} target="_blank" rel="noreferrer" aria-label={`Baixar ${l.name}`}><Download className="h-5 w-5" /></a>
            </div>
          ))}
        </section>
      )}

      {(m.fontes.length > 0 || m.tom) && (
        <div className="g2">
          {m.tom && (
            <section className="painel">
              <h2>Como a marca fala</h2>
              <p className="max-w-[62ch] text-[17px] leading-relaxed">{m.tom}</p>
              {m.publico && <p className="mt-4 max-w-[62ch] text-ink-muted"><b className="text-ink">Fala com:</b> {m.publico}</p>}
            </section>
          )}
          {m.fontes.length > 0 && (
            <section className="painel">
              <h2>Letras</h2>
              <ul>
                {m.fontes.map((f, i) => (
                  <li key={i} className="border-t border-border py-3 first:border-0 first:pt-0">
                    <b className="block text-[22px] font-extrabold tracking-[-0.03em]">{f.nome}</b>
                    <span className="text-ink-muted">{f.uso}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {m.pilares.length > 0 && (
        <section className="painel">
          <h2>Sobre o que falamos</h2>
          <ul className="flex flex-wrap gap-2">
            {m.pilares.map((p) => <li key={p} className="rounded-[13px] bg-soft px-4 py-2.5 font-semibold">{p}</li>)}
          </ul>
        </section>
      )}
      {!vazia && <p className="px-2 text-ink-muted">Algo mudou na marca? Mande o arquivo novo em <Link href="/artes/arquivos" className="font-semibold text-ink underline">Arquivos</Link>.</p>}
    </div>
  );
}
