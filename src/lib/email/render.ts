import { linkValido, type Bloco } from "./tipos";

/** Monta o e-mail final. A mesma função faz a prévia na tela e o envio. */

export interface MarcaVisual {
  name: string;
  color: string;
  logoUrl: string | null;
  footerAddress: string | null;
  footerReason: string | null;
}
export interface Destinatario {
  name?: string | null;
  organization?: string | null;
  city?: string | null;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** {{primeiro_nome}} ou {{primeiro_nome|texto se não houver nome}} */
export function preencher(s: string, p: Destinatario): string {
  const nome = p.name?.trim() ?? "";
  const v: Record<string, string> = {
    primeiro_nome: nome.split(/\s+/)[0] ?? "",
    nome,
    empresa: p.organization?.trim() ?? "",
    cidade: p.city?.trim() ?? "",
  };
  return s.replace(/\{\{\s*([^}|]*?)\s*(?:\|([^}]*))?\}\}/g, (m, k: string, reserva?: string) =>
    k in v ? v[k] || (reserva ?? "").trim() : m
  );
}

/** **negrito**, [texto](link) e quebras de linha. O resto é texto puro. */
function rico(s: string, cor: string): string {
  return esc(s)
    .replace(/\[([^\]]+)\]\(([^)]*)\)/g, (_, t: string, u: string) => {
      const url = u.replace(/&amp;/g, "&");
      return linkValido(url) ? `<a href="${esc(url)}" style="color:${cor};text-decoration:underline">${t}</a>` : t;
    })
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\r?\n/g, "<br>");
}

const hex = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#15161a");
const luz = (c: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const x = parseInt(c.slice(i, i + 2), 16) / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Preto ou branco, o que der mais contraste sobre a cor. */
export const sobre = (c: string) => ((luz(hex(c)) + 0.05) / 0.05 > 1.05 / (luz(hex(c)) + 0.05) ? "#15161a" : "#ffffff");
/** A cor da marca só vira cor de link se der para ler no branco. */
const corDeLink = (c: string) => (1.05 / (luz(hex(c)) + 0.05) >= 4.5 ? hex(c) : "#15161a");

const FONTE = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function montarEmail(e: {
  marca: MarcaVisual;
  subject: string;
  preheader: string;
  blocks: Bloco[];
  para: Destinatario;
  linkSair: string;
}): { subject: string; html: string; text: string } {
  const cor = hex(e.marca.color);
  const cl = corDeLink(cor);
  const p = (s: string) => preencher(s, e.para);
  const partes: string[] = [];
  const texto: string[] = [];
  const linha = (html: string, topo = 0) => partes.push(`<tr><td style="padding:${topo}px 32px 20px">${html}</td></tr>`);

  for (const b of e.blocks) {
    if (b.tipo === "titulo") {
      const t = p(b.texto);
      linha(`<h1 style="margin:0;${FONTE};font-size:28px;line-height:1.2;font-weight:800;letter-spacing:-0.02em;color:#15161a">${rico(t, cl)}</h1>`, 8);
      texto.push(t.toUpperCase());
    } else if (b.tipo === "texto") {
      const t = p(b.texto);
      linha(
        t
          .split(/\n{2,}/)
          .map((x, i) => `<p style="margin:${i ? 16 : 0}px 0 0;${FONTE};font-size:16px;line-height:1.6;color:#2b2c33">${rico(x, cl)}</p>`)
          .join("")
      );
      texto.push(t.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\[([^\]]+)\]\(([^)]*)\)/g, "$1 ($2)"));
    } else if (b.tipo === "destaque") {
      const t = p(b.texto);
      linha(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="${cor}" style="background:${cor};border-radius:16px;padding:22px 24px;${FONTE};font-size:19px;line-height:1.4;font-weight:700;color:${sobre(cor)}">${rico(t, sobre(cor))}</td></tr></table>`
      );
      texto.push(t);
    } else if (b.tipo === "imagem") {
      if (!linkValido(b.url)) continue;
      const img = `<img src="${esc(b.url.trim())}" alt="${esc(b.alt)}" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:16px">`;
      linha(linkValido(b.link) ? `<a href="${esc(b.link.trim())}">${img}</a>` : img);
      if (b.alt) texto.push(`[${b.alt}]${linkValido(b.link) ? ` ${b.link}` : ""}`);
    } else if (b.tipo === "botao") {
      const t = p(b.texto);
      const u = linkValido(b.link) ? b.link.trim() : "#";
      linha(
        `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${cor}" style="background:${cor};border-radius:12px"><a href="${esc(u)}" style="display:inline-block;padding:14px 26px;${FONTE};font-size:16px;font-weight:700;color:${sobre(cor)};text-decoration:none">${esc(t)}</a></td></tr></table>`,
        4
      );
      texto.push(`${t}: ${u}`);
    } else {
      linha(`<div style="border-top:1px solid #e4e4de;font-size:0;line-height:0">&nbsp;</div>`, 4);
      texto.push("----------");
    }
  }

  const topo =
    e.marca.logoUrl && linkValido(e.marca.logoUrl)
      ? `<img src="${esc(e.marca.logoUrl)}" alt="${esc(e.marca.name)}" height="40" style="display:block;height:40px;width:auto;max-width:220px;border:0">`
      : `<span style="${FONTE};font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#15161a">${esc(e.marca.name)}</span>`;
  const motivo = e.marca.footerReason?.trim() || `Você recebe este e-mail porque está na lista de ${e.marca.name}.`;
  const endereco = e.marca.footerAddress?.trim();
  const subject = p(e.subject).replace(/\s+/g, " ").trim();

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f1">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(p(e.preheader))}${"&#8199;&#847; ".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f1"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:24px;overflow:hidden">
<tr><td bgcolor="${cor}" style="background:${cor};height:8px;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:26px 32px 22px">${topo}</td></tr>
${partes.join("\n")}
<tr><td style="padding:0 0 12px;font-size:0;line-height:0">&nbsp;</td></tr>
</table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px"><tr><td align="center" style="padding:20px 24px;${FONTE};font-size:13px;line-height:1.6;color:#5c5d64">
${esc(motivo)}${endereco ? `<br>${esc(endereco)}` : ""}<br><a href="${esc(e.linkSair)}" style="color:#5c5d64;text-decoration:underline">Sair desta lista</a>
</td></tr></table>
</td></tr></table></body></html>`;

  const text = [...texto, "----------", motivo, endereco, `Sair desta lista: ${e.linkSair}`].filter(Boolean).join("\n\n");
  return { subject, html, text };
}
