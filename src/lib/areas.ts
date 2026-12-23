/** Cada parte do cockpit tem uma área, e cada área tem uma cor (globals.css). */
export type Area =
  | "hoje" | "funil" | "entregas" | "biblioteca" | "social" | "email" | "grana" | "clientes"
  | "tarefas" | "calendario" | "livro" | "integracoes" | "cadastros";

export const AREA_NAMES: Record<Area, string> = {
  hoje: "Hoje",
  funil: "Funil",
  entregas: "Entregas",
  biblioteca: "Biblioteca",
  social: "Social",
  email: "E-mail",
  grana: "Financeiro",
  clientes: "Clientes",
  tarefas: "Tarefas",
  calendario: "Calendário",
  livro: "Livro",
  integracoes: "Integrações",
  cadastros: "Cadastros",
};

const PREFIXES: [string, Area][] = [
  ["/funil", "funil"],
  ["/leads", "funil"],
  ["/entregas", "entregas"],
  ["/empresas", "entregas"],
  ["/biblioteca", "biblioteca"],
  ["/social", "social"],
  ["/email", "email"],
  ["/erp", "grana"],
  ["/clientes", "clientes"],
  ["/tarefas", "tarefas"],
  ["/calendario", "calendario"],
  ["/livro", "livro"],
  ["/integracoes", "integracoes"],
  ["/cadastros", "cadastros"],
];

/** Área de um endereço; null para o que não é tela do cockpit. */
export function areaOf(pathname: string): Area | null {
  if (pathname === "/") return "hoje";
  return PREFIXES.find(([p]) => pathname === p || pathname.startsWith(`${p}/`))?.[1] ?? null;
}
