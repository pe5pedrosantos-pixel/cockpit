import { AREAS_ATUACAO, RELACOES, SENIORIDADES, UFS } from "./tipos";

/** Lê planilha colada ou CSV e arruma os campos. Roda no navegador. */

export const COLUNAS = {
  email: "E-mail",
  name: "Nome",
  phone: "Telefone",
  organization: "Empresa",
  jobTitle: "Cargo",
  area: "Área de atuação",
  seniority: "Senioridade",
  uf: "Estado",
  city: "Cidade",
  relation: "Relação",
  tags: "Etiquetas",
} as const;
export type Coluna = keyof typeof COLUNAS;

export interface LinhaContato {
  email: string;
  name?: string;
  phone?: string;
  organization?: string;
  jobTitle?: string;
  area?: string;
  seniority?: string;
  uf?: string;
  city?: string;
  relation?: string;
  tags?: string[];
}

const chave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

const SINONIMOS: Record<Coluna, string[]> = {
  email: ["email", "mail", "emailaddress", "enderecodeemail", "correio", "subscriber"],
  name: ["nome", "name", "nomecompleto", "fullname", "contato", "contact", "primeironome", "firstname"],
  phone: ["telefone", "phone", "celular", "whatsapp", "fone", "mobile", "tel"],
  organization: ["empresa", "company", "organizacao", "organization", "companhia", "razaosocial", "negocio"],
  jobTitle: ["cargo", "funcao", "title", "jobtitle", "role", "profissao", "ocupacao"],
  area: ["area", "areadeatuacao", "segmento", "setor", "industry", "mercado", "ramo"],
  seniority: ["senioridade", "nivel", "seniority", "niveldecargo", "niveldesenioridade", "hierarquia"],
  uf: ["estado", "uf", "state", "regiao"],
  city: ["cidade", "city", "municipio", "cidadeuf"],
  relation: ["relacao", "tipo", "type", "status", "vinculo"],
  tags: ["etiquetas", "tags", "tag", "etiqueta", "grupos", "groups", "lista"],
};
export const adivinhaColuna = (titulo: string): Coluna | null =>
  (Object.keys(SINONIMOS) as Coluna[]).find((c) => SINONIMOS[c].includes(chave(titulo))) ?? null;

/** Separa em linhas e células: vírgula, ponto e vírgula ou o tab do Excel. */
export function lerTabela(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const primeira = t.slice(0, t.indexOf("\n") < 0 ? undefined : t.indexOf("\n"));
  const sep = ["\t", ";", ","].map((s) => [s, primeira.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const linhas: string[][] = [];
  let linha: string[] = [];
  let cel = "";
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch !== '"') cel += ch;
      else if (t[i + 1] === '"') {
        cel += '"';
        i++;
      }
      else aspas = false;
    } else if (ch === '"' && cel === "") aspas = true;
    else if (ch === sep || ch === "\n") {
      linha.push(cel.trim());
      cel = "";
      if (ch === "\n") {
        linhas.push(linha);
        linha = [];
      }
    } else cel += ch;
  }
  linha.push(cel.trim());
  linhas.push(linha);
  return linhas.filter((l) => l.some(Boolean));
}

const UF_POR_NOME = new Map(Object.entries(UFS).flatMap(([uf, nome]) => [[chave(uf), uf], [chave(nome), uf]]));
const CAPITAIS = new Map(
  Object.entries({
    AC: "Rio Branco", AL: "Maceió", AP: "Macapá", AM: "Manaus", BA: "Salvador", CE: "Fortaleza", DF: "Brasília", ES: "Vitória", GO: "Goiânia", MA: "São Luís", MT: "Cuiabá", MS: "Campo Grande",
    MG: "Belo Horizonte", PA: "Belém", PB: "João Pessoa", PR: "Curitiba", PE: "Recife", PI: "Teresina", RJ: "Rio de Janeiro", RN: "Natal", RS: "Porto Alegre", RO: "Porto Velho", RR: "Boa Vista",
    SC: "Florianópolis", SP: "São Paulo", SE: "Aracaju", TO: "Palmas",
  }).map(([uf, cidade]) => [chave(cidade), uf])
);
export const arrumaUf = (s: string | undefined) => (s ? UF_POR_NOME.get(chave(s)) : undefined);

/** "Curitiba/PR", "Curitiba - PR", "Curitiba, Paraná" */
export function separaCidade(s: string | undefined): { city?: string; uf?: string } {
  if (!s) return {};
  const m = s.match(/^(.+?)\s*[/,–-]\s*([^/,–-]+)$/);
  const uf = m ? arrumaUf(m[2]) : undefined;
  if (m && uf) return { city: m[1].trim(), uf };
  // só o nome do estado; "São Paulo" e "Rio de Janeiro" ficam como cidade
  const so = arrumaUf(s);
  // capital escrita sem o estado: só as que não deixam dúvida
  const daCapital = CAPITAIS.get(chave(s));
  if (daCapital) return { city: s.trim(), uf: daCapital };
  if (so && !["SP", "RJ"].includes(so)) return { uf: so };
  return { city: s.trim() };
}

/** Pelo cargo escrito. Só o que é claro; na dúvida fica vazio para a equipe preencher. */
export function senioridadeDoCargo(cargo: string | undefined): string | undefined {
  const c = ` ${(cargo ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()} `;
  if (/\b(soci[oa]|don[oa]|proprietari[oa]|fundador[a]?|founder|owner|ceo|empresari[oa]|empreendedor[a]?)\b/.test(c)) return "dono";
  if (/\b(diretor[a]?|director|vp|cfo|cto|coo|cmo|president[ea])\b/.test(c)) return "diretor";
  if (/\b(gerente|gestor[a]?|coordenador[a]?|supervisor[a]?|head|manager|lider)\b/.test(c)) return "gestor";
  if (/\b(analista|engenheir[oa]|tecnic[oa]|especialista|consultor[a]?|vendedor[a]?|executiv[oa]|designer|arquitet[oa])\b/.test(c)) return "analista";
  if (/\b(auxiliar|assistente|operador[a]?|instalador[a]?|eletricista|estagiari[oa]|ajudante)\b/.test(c)) return "operacional";
  return undefined;
}

const daLista = (lista: readonly { key: string; nome: string }[], s: string | undefined) => {
  if (!s) return undefined;
  const k = chave(s);
  return lista.find((x) => chave(x.key) === k || chave(x.nome) === k)?.key;
};

/** Também recusa finais digitados errado, como ".con": voltariam e pesam na reputação do domínio. */
export const EMAIL_OK = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.(?!(?:con|cmo|vom|comm|coom)$)[a-z]{2,}$/i;

export function arrumaLinha(b: Partial<Record<Coluna, string>>): LinhaContato | null {
  const email = (b.email?.match(/<([^>]+)>/)?.[1] ?? b.email ?? "").trim().toLowerCase();
  if (!EMAIL_OK.test(email)) return null;
  const c = separaCidade(b.city);
  const area = b.area?.trim();
  const limpo = (s: string | undefined) => s?.trim() || undefined;
  return {
    email,
    name: limpo(b.name),
    phone: limpo(b.phone),
    organization: limpo(b.organization),
    jobTitle: limpo(b.jobTitle),
    area: area ? (AREAS_ATUACAO.find((a) => chave(a) === chave(area)) ?? area) : undefined,
    seniority: daLista(SENIORIDADES, b.seniority) ?? senioridadeDoCargo(b.seniority) ?? senioridadeDoCargo(b.jobTitle),
    uf: arrumaUf(b.uf) ?? c.uf,
    city: c.city,
    relation: daLista(RELACOES, b.relation),
    tags: b.tags?.split(/[;,|]/).map((t) => t.trim()).filter(Boolean).slice(0, 20),
  };
}

export function montarLinhas(tabela: string[][], colunas: (Coluna | null)[]) {
  const vistos = new Set<string>();
  const boas: LinhaContato[] = [];
  let ruins = 0;
  let repetidas = 0;
  for (const l of tabela) {
    const b: Partial<Record<Coluna, string>> = {};
    colunas.forEach((c, i) => {
      if (c && l[i]) b[c] = b[c] ? `${b[c]} ${l[i]}` : l[i];
    });
    const x = arrumaLinha(b);
    if (!x) ruins++;
    else if (vistos.has(x.email)) repetidas++;
    else {
      vistos.add(x.email);
      boas.push(x);
    }
  }
  return { boas, ruins, repetidas };
}

/** Arquivo do Excel brasileiro costuma vir em Windows-1252. */
export function lerArquivo(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
