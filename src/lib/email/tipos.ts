import { z } from "zod";

/** Tipos, listas e validações do e-mail marketing. Vale na tela e no servidor. */

export const PLATAFORMAS = [
  { key: "resend", nome: "Resend", resumo: "Envia pelo cockpit", pronta: true },
  { key: "sendgrid", nome: "SendGrid", resumo: "Envia pelo cockpit, depois de ligado", pronta: false },
  { key: "rd", nome: "RD Marketing", resumo: "Campanhas feitas no RD", pronta: false },
] as const;
export const nomePlataforma = (k: string | null) => PLATAFORMAS.find((p) => p.key === k)?.nome ?? "A decidir";

export const SENIORIDADES = [
  { key: "dono", nome: "Dono ou sócio" },
  { key: "diretor", nome: "Diretor" },
  { key: "gestor", nome: "Gestor" },
  { key: "analista", nome: "Analista ou técnico" },
  { key: "operacional", nome: "Operacional" },
] as const;

export const RELACOES = [
  { key: "cliente", nome: "Cliente" },
  { key: "lead", nome: "Lead" },
  { key: "parceiro", nome: "Parceiro" },
  { key: "comprador", nome: "Comprador do livro" },
  { key: "contato", nome: "Contato" },
] as const;

/** Como a pessoa entrou na base. Não existe opção para lista comprada, de propósito. */
export const ENTRADAS = [
  { key: "cliente", nome: "É ou foi cliente" },
  { key: "cadastro", nome: "Se cadastrou (site, formulário, material)" },
  { key: "evento", nome: "Deixou o contato em evento ou reunião" },
  { key: "conversa", nome: "Conversa direta, pediu para receber" },
] as const;

export const AREAS_ATUACAO = [
  "Energia solar", "Energia e infraestrutura", "Agronegócio", "Tecnologia", "Indústria", "Construção e arquitetura",
  "Saúde", "Educação", "Varejo", "Marketing e comunicação", "Finanças e investimentos", "Jurídico", "Serviços",
];

export const UFS: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
  ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais",
  PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

export const STATUS_CONTATO: Record<string, string> = {
  ativo: "Recebe",
  descadastrado: "Saiu da lista",
  devolvido: "E-mail não existe",
  reclamou: "Marcou como spam",
};

export const STATUS_CAMPANHA: Record<string, string> = {
  rascunho: "Rascunho",
  enviando: "Enviando",
  agendada: "Agendada",
  enviada: "Enviada",
  parada: "Parada",
  cancelada: "Cancelada",
};

const nomeDe = (lista: readonly { key: string; nome: string }[]) => (k: string | null | undefined) =>
  lista.find((x) => x.key === k)?.nome ?? k ?? "";
export const nomeSenioridade = nomeDe(SENIORIDADES);
export const nomeRelacao = nomeDe(RELACOES);
export const nomeEntrada = nomeDe(ENTRADAS);

// ─── segmentação ──────────────────────────────────────────────────────────

/** Valor especial: contatos em que o campo ainda está vazio. */
export const VAZIO = "__vazio";

export const CAMPOS = [
  { key: "uf", nome: "Estado" },
  { key: "city", nome: "Cidade" },
  { key: "area", nome: "Área de atuação" },
  { key: "seniority", nome: "Senioridade" },
  { key: "relation", nome: "Relação" },
  { key: "tag", nome: "Etiqueta" },
  { key: "comportamento", nome: "Comportamento" },
] as const;
export type Campo = (typeof CAMPOS)[number]["key"];

export const COMPORTAMENTOS = [
  { key: "abriu", nome: "Abriu nos últimos", dias: true },
  { key: "clicou", nome: "Clicou nos últimos", dias: true },
  { key: "parado", nome: "Recebeu e não abre há", dias: true },
  { key: "novo", nome: "Entrou na base nos últimos", dias: true },
  { key: "nunca", nome: "Nunca recebeu e-mail", dias: false },
] as const;

export const regra = z.object({
  campo: z.enum(["uf", "city", "area", "seniority", "relation", "tag", "comportamento"]),
  op: z.enum(["e", "nao"]).default("e"),
  valores: z.array(z.string().trim().min(1).max(120)).max(60).default([]),
  dias: z.number().int().min(1).max(730).optional(),
});
export const regras = z.array(regra).max(12);
export type Regra = z.infer<typeof regra>;

export function descreveRegra(r: Regra): string {
  if (r.campo === "comportamento") {
    const c = COMPORTAMENTOS.find((x) => x.key === r.valores[0]);
    return c ? (c.dias ? `${c.nome} ${r.dias ?? 90} dias` : c.nome) : "Comportamento";
  }
  const nomes = r.valores.map((v) =>
    v === VAZIO ? "sem informação" : r.campo === "seniority" ? nomeSenioridade(v) : r.campo === "relation" ? nomeRelacao(v) : v
  );
  const campo = CAMPOS.find((c) => c.key === r.campo)!.nome;
  return `${campo}${r.op === "nao" ? " não é" : ""}: ${nomes.join(" ou ")}`;
}

// ─── conteúdo do e-mail ───────────────────────────────────────────────────

const id = z.string().min(1).max(40);
const link = z.string().trim().max(2000);
export const bloco = z.discriminatedUnion("tipo", [
  z.object({ id, tipo: z.literal("titulo"), texto: z.string().max(300) }),
  z.object({ id, tipo: z.literal("texto"), texto: z.string().max(8000) }),
  z.object({ id, tipo: z.literal("imagem"), url: link, alt: z.string().max(300), link: link }),
  z.object({ id, tipo: z.literal("botao"), texto: z.string().max(80), link: link }),
  z.object({ id, tipo: z.literal("destaque"), texto: z.string().max(1500) }),
  z.object({ id, tipo: z.literal("divisor") }),
]);
export const blocos = z.array(bloco).max(60);
export type Bloco = z.infer<typeof bloco>;

export const NOME_BLOCO: Record<Bloco["tipo"], string> = {
  titulo: "Título",
  texto: "Texto",
  imagem: "Imagem",
  botao: "Botão",
  destaque: "Destaque",
  divisor: "Divisor",
};

export const linkValido = (u: string) => {
  try {
    return ["https:", "http:", "mailto:"].includes(new URL(u.trim()).protocol);
  } catch {
    return false;
  }
};

export interface Falta {
  texto: string;
  grave: boolean;
}

/** O que falta no conteúdo antes de enviar. Grave impede; o resto só avisa. */
export function conferir(c: { subject: string; preheader: string; blocks: Bloco[] }): Falta[] {
  const f: Falta[] = [];
  const grave = (texto: string) => f.push({ texto, grave: true });
  const aviso = (texto: string) => f.push({ texto, grave: false });
  if (!c.subject.trim()) grave("Escreva o assunto.");
  else if (c.subject.length > 60) aviso("O assunto passa de 60 letras e pode aparecer cortado no celular.");
  if (!c.preheader.trim()) aviso("Sem prévia: o celular mostra o começo do e-mail ao lado do assunto.");
  const cheios = c.blocks.filter((b) => b.tipo !== "divisor");
  if (cheios.length === 0) grave("O e-mail está vazio.");
  for (const b of cheios) {
    if (b.tipo === "imagem") {
      if (!linkValido(b.url)) grave("Há uma imagem sem arquivo.");
      else if (!b.alt.trim()) aviso("Há uma imagem sem descrição, que aparece quando a imagem não carrega.");
      if (b.link.trim() && !linkValido(b.link)) grave("O link de uma imagem não é válido.");
    } else if (b.tipo === "botao") {
      if (!b.texto.trim()) grave("Há um botão sem texto.");
      if (!linkValido(b.link)) grave(`O botão "${b.texto || "sem texto"}" está sem um link válido.`);
    } else if (!b.texto.trim()) grave(`Há um bloco de ${NOME_BLOCO[b.tipo].toLowerCase()} vazio.`);
    if ("texto" in b) {
      for (const [, , u] of b.texto.matchAll(/\[([^\]]+)\]\(([^)]*)\)/g))
        if (!linkValido(u)) grave(`O link "${u}" no texto não é válido.`);
    }
  }
  const tudo = [c.subject, c.preheader, ...cheios.map((b) => ("texto" in b ? b.texto : ""))].join(" ");
  for (const [m, nome] of tudo.matchAll(/\{\{\s*([^}|]*?)\s*(?:\|[^}]*)?\}\}/g))
    if (!(nome in VARIAVEIS)) grave(`O campo ${m} não existe.`);
  return f.filter((x, i) => f.findIndex((y) => y.texto === x.texto) === i);
}

export const VARIAVEIS: Record<string, string> = {
  primeiro_nome: "Primeiro nome",
  nome: "Nome completo",
  empresa: "Empresa",
  cidade: "Cidade",
};

const novoId = () => Math.random().toString(36).slice(2, 10);
export const novoBloco = (tipo: Bloco["tipo"]): Bloco => {
  const base = { id: novoId() };
  if (tipo === "imagem") return { ...base, tipo, url: "", alt: "", link: "" };
  if (tipo === "botao") return { ...base, tipo, texto: "Quero saber mais", link: "" };
  if (tipo === "divisor") return { ...base, tipo };
  return { ...base, tipo, texto: "" };
};

export const MODELOS: { key: string; nome: string; resumo: string; subject: string; blocks: () => Bloco[] }[] = [
  {
    key: "conversa",
    nome: "Conversa",
    resumo: "Parece um e-mail escrito à mão",
    subject: "",
    blocks: () => [
      { id: novoId(), tipo: "texto", texto: "Oi, {{primeiro_nome|tudo bem?}}\n\nConte aqui o motivo do e-mail em uma frase.\n\nDepois, o que a pessoa ganha com isso." },
      { id: novoId(), tipo: "texto", texto: "Um abraço," },
    ],
  },
  {
    key: "novidade",
    nome: "Novidade",
    resumo: "Imagem, chamada e botão",
    subject: "",
    blocks: () => [
      { id: novoId(), tipo: "imagem", url: "", alt: "", link: "" },
      { id: novoId(), tipo: "titulo", texto: "A novidade em uma linha" },
      { id: novoId(), tipo: "texto", texto: "Explique em dois ou três parágrafos curtos." },
      { id: novoId(), tipo: "botao", texto: "Quero saber mais", link: "" },
    ],
  },
  {
    key: "conteudo",
    nome: "Conteúdo",
    resumo: "Newsletter com um destaque",
    subject: "",
    blocks: () => [
      { id: novoId(), tipo: "titulo", texto: "O tema desta edição" },
      { id: novoId(), tipo: "texto", texto: "Abra com a história ou o dado que motivou o assunto." },
      { id: novoId(), tipo: "destaque", texto: "A frase que você quer que a pessoa lembre." },
      { id: novoId(), tipo: "texto", texto: "Feche com o que fazer a partir daqui." },
      { id: novoId(), tipo: "divisor" },
      { id: novoId(), tipo: "botao", texto: "Ler completo", link: "" },
    ],
  },
  { key: "branco", nome: "Em branco", resumo: "Começar do zero", subject: "", blocks: () => [] },
];
