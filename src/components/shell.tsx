"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Building2,
  CalendarDays,
  CircleCheckBig,
  Ellipsis,
  Filter,
  House,
  Images,
  Layers,
  LogOut,
  Mail,
  PanelLeft,
  Plug,
  Settings2,
  Smartphone,
  SunMoon,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { logoutAction } from "@/lib/actions/auth-actions";
import { AREA_NAMES, areaOf, type Area } from "@/lib/areas";
import { calmo, entra, guardaOrigem } from "@/lib/motion";

const ICONS: Record<Area, LucideIcon> = {
  hoje: House,
  funil: Filter,
  entregas: Layers,
  biblioteca: Images,
  social: Smartphone,
  email: Mail,
  grana: Wallet,
  clientes: Building2,
  tarefas: CircleCheckBig,
  calendario: CalendarDays,
  livro: BookOpen,
  integracoes: Plug,
  cadastros: Settings2,
};
const HREF: Record<Area, string> = {
  hoje: "/",
  funil: "/leads",
  entregas: "/entregas",
  biblioteca: "/biblioteca",
  social: "/social",
  email: "/email",
  grana: "/erp",
  clientes: "/clientes",
  tarefas: "/tarefas",
  calendario: "/calendario",
  livro: "/livro",
  integracoes: "/integracoes",
  cadastros: "/cadastros",
};
const ORDEM: Area[] = ["hoje", "funil", "entregas", "biblioteca", "social", "email", "grana", "clientes", "tarefas", "calendario", "livro", "integracoes", "cadastros"];
const PRINCIPAIS: Area[] = ["hoje", "funil", "entregas", "social"];
const SO_ADMIN: Area[] = ["grana"];
const VOLTA = 56.55; // perímetro do anel

interface Onda {
  el: HTMLElement;
  coberta: boolean;
  chegou: boolean;
  prazo: ReturnType<typeof setTimeout>;
}

/**
 * Moldura do cockpit: barra lateral, barra de baixo no celular e a troca de
 * tela. A cor da área nasce no clique, cobre a tela enquanto a página chega
 * e pousa no bloco principal dela.
 */
export function Shell({
  brands,
  counts,
  isAdmin,
  userName,
  children,
}: {
  brands: { name: string; slug: string; percent: number | null }[];
  counts: Partial<Record<Area, number>>;
  isAdmin: boolean;
  userName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const atual = areaOf(pathname) ?? "hoje";
  const [indo, setIndo] = useState<Area | null>(null);
  const [min, setMin] = useState(false);
  const [folha, setFolha] = useState(false);
  const area = indo ?? atual;

  const app = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const pil = useRef<HTMLElement>(null);
  const maisRef = useRef<HTMLButtonElement>(null);
  const folhaRef = useRef<HTMLDivElement>(null);
  const onda = useRef<Onda | null>(null);
  const antes = useRef(pathname);

  const itens = ORDEM.filter((a) => isAdmin || !SO_ADMIN.includes(a));

  const acaba = useCallback(() => {
    const o = onda.current;
    if (!o) return;
    clearTimeout(o.prazo);
    o.el.remove();
    onda.current = null;
    if (main.current) main.current.style.opacity = "";
  }, []);

  /** Recolhe a cor até o bloco principal e faz o conteúdo entrar. */
  const pousar = useCallback(() => {
    const o = onda.current;
    if (!o) return;
    onda.current = null;
    clearTimeout(o.prazo);
    requestAnimationFrame(() => {
      const m = main.current;
      if (m) m.style.opacity = "";
      const hero = m?.querySelector<HTMLElement>("[data-hero]");
      const pagina = hero?.parentElement;
      if (!hero || !pagina) {
        o.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" }).finished.then(
          () => o.el.remove(),
          () => o.el.remove()
        );
        return;
      }
      const h = hero.getBoundingClientRect();
      entra(hero.children, 70, 170);
      entra([...pagina.children].filter((x) => x !== hero), 80, 240);
      o.el.textContent = "";
      o.el.animate(
        [
          { clipPath: "inset(0px 0px 0px 0px round 0px)" },
          {
            clipPath: `inset(${Math.max(0, h.top)}px ${Math.max(0, innerWidth - h.right)}px ${Math.max(
              0,
              innerHeight - h.bottom
            )}px ${Math.max(0, h.left)}px round 28px)`,
          },
        ],
        { duration: 520, easing: "cubic-bezier(.3,.9,.2,1)", fill: "forwards" }
      );
      o.el
        .animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 520, fill: "forwards" })
        .finished.then(
          () => o.el.remove(),
          () => o.el.remove()
        );
    });
  }, []);

  const comeca = useCallback(
    (para: Area, x: number, y: number) => {
      acaba();
      setIndo(para);
      if (calmo()) return;
      const el = document.createElement("div");
      el.id = "onda";
      el.dataset.area = para;
      el.setAttribute("aria-hidden", "true");
      el.style.cssText = "background:var(--c);color:var(--ct)";
      const nome = document.createElement("span");
      nome.textContent = AREA_NAMES[para];
      el.append(nome);
      document.body.append(el);
      // o nome só aparece se a página demorar
      nome.animate([{ opacity: 0, translate: "0 24px" }, { opacity: 1, translate: "0 0" }], {
        duration: 420,
        delay: 620,
        easing: "cubic-bezier(.2,.8,.2,1)",
        fill: "both",
      });
      const raio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const o: Onda = { el, coberta: false, chegou: false, prazo: setTimeout(() => { acaba(); setIndo(null); }, 12000) };
      onda.current = o;
      el.animate(
        [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${raio}px at ${x}px ${y}px)` }],
        { duration: 400, easing: "cubic-bezier(.45,0,.3,1)", fill: "forwards" }
      ).finished.then(
        () => {
          o.coberta = true;
          if (onda.current === o && o.chegou) pousar();
        },
        () => {}
      );
    },
    [acaba, pousar]
  );

  // todo link interno que muda de tela dispara a onda
  useEffect(() => {
    const clique = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if ((a.target && a.target !== "_self") || a.hasAttribute("download") || a.origin !== location.origin) return;
      if (a.pathname === location.pathname) return;
      const para = areaOf(a.pathname);
      if (!para) return;
      const r = a.getBoundingClientRect();
      // Enter no teclado não tem coordenada: nasce do próprio link
      const [x, y] = e.clientX || e.clientY ? [e.clientX, e.clientY] : [r.left + r.width / 2, r.top + r.height / 2];
      setFolha(false);
      comeca(para, x, y);
    };
    addEventListener("click", clique, true);
    addEventListener("pointerdown", guardaOrigem, true);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") guardaOrigem(e);
    };
    addEventListener("keydown", tecla, true);
    return () => {
      removeEventListener("click", clique, true);
      removeEventListener("pointerdown", guardaOrigem, true);
      removeEventListener("keydown", tecla, true);
    };
  }, [comeca]);

  // a página nova chegou
  useLayoutEffect(() => {
    if (antes.current === pathname) return;
    antes.current = pathname;
    setIndo(null);
    if (app.current) app.current.dataset.nav = "1";
    const o = onda.current;
    if (o) {
      o.chegou = true;
      if (o.coberta) pousar();
      else if (main.current) main.current.style.opacity = "0";
      return;
    }
    const pagina = main.current?.querySelector("[data-hero]")?.parentElement;
    if (pagina) entra(pagina.children, 70);
  }, [pathname, pousar]);

  useEffect(() => acaba, [acaba]);

  // a cor da área também vale para o que abre fora da moldura (janelas)
  useLayoutEffect(() => {
    document.body.dataset.area = area;
  }, [area]);

  // marcador da barra
  useLayoutEffect(() => {
    const mede = () => {
      const n = nav.current;
      const p = pil.current;
      if (!n || !p) return;
      const celular = matchMedia("(max-width: 820px)").matches;
      if (celular) {
        const i = PRINCIPAIS.indexOf(area);
        p.style.transform = `translateX(${(i < 0 ? 4 : i) * 100}%)`;
      } else {
        const el = n.querySelector<HTMLElement>(`[data-r="${area}"]`);
        if (el) p.style.transform = `translateY(${el.offsetTop}px)`;
      }
    };
    mede();
    addEventListener("resize", mede);
    return () => removeEventListener("resize", mede);
  }, [area, min]);

  useEffect(() => {
    try {
      setMin(localStorage.getItem("cockpit-barra") === "min");
    } catch {}
  }, []);

  useEffect(() => {
    if (!folha) return;
    if (folhaRef.current) entra(folhaRef.current.children, 30);
    const fora = (e: Event) => {
      const t = e.target as Node;
      if (!folhaRef.current?.contains(t) && !maisRef.current?.contains(t)) setFolha(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFolha(false);
    };
    addEventListener("pointerdown", fora);
    addEventListener("keydown", esc);
    return () => {
      removeEventListener("pointerdown", fora);
      removeEventListener("keydown", esc);
    };
  }, [folha]);

  const recolhe = () => {
    setMin(!min);
    try {
      localStorage.setItem("cockpit-barra", min ? "" : "min");
    } catch {}
  };
  const tema = () => {
    const d = document.documentElement;
    const escuro = d.dataset.theme
      ? d.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
    d.dataset.theme = escuro ? "light" : "dark";
    try {
      localStorage.setItem("cockpit-tema", d.dataset.theme);
    } catch {}
  };

  return (
    <div ref={app} className="app" data-area={area} data-min={min ? "1" : undefined}>
      <aside className="sb">
        <Link href="/" prefetch={false} className="marca" aria-label="Cockpit, ir para Hoje">
          <i className="simbolo" />
          <span className="nome">Cockpit</span>
        </Link>
        <div className="meio">
          <nav ref={nav} className="nav" aria-label="Telas">
            <i ref={pil} className="pil" aria-hidden />
            {itens.map((a) => {
              const Icon = ICONS[a];
              const on = a === area;
              return (
                <span key={a} className="contents">
                  {a === "integracoes" && <hr />}
                  <Link
                    href={HREF[a]}
                    prefetch={false}
                    data-r={a}
                    data-on={on ? "1" : undefined}
                    aria-current={a === atual ? "page" : undefined}
                    aria-label={AREA_NAMES[a]}
                    title={min ? AREA_NAMES[a] : undefined}
                    className={`it ${PRINCIPAIS.includes(a) ? "" : "sec"}`}
                  >
                    <Icon strokeWidth={2.2} />
                    <span className="nome">{AREA_NAMES[a]}</span>
                    {!!counts[a] && <small>{counts[a]}</small>}
                  </Link>
                </span>
              );
            })}
            <button
              ref={maisRef}
              type="button"
              className="it mais"
              data-on={PRINCIPAIS.includes(area) ? undefined : "1"}
              aria-label="Mais telas"
              aria-expanded={folha}
              onClick={() => setFolha(!folha)}
            >
              <Ellipsis strokeWidth={2.6} />
            </button>
          </nav>
          {brands.length > 0 && (
            <div className="marcas">
              <b>Entregas por marca</b>
              {brands.map((b) => (
                <Link key={b.slug} href={`/empresas/${b.slug}`} prefetch={false}>
                  <svg className="anel" viewBox="0 0 22 22" aria-hidden>
                    <circle className="f" cx="11" cy="11" r="9" />
                    {!!b.percent && (
                      <circle
                        className="v"
                        cx="11"
                        cy="11"
                        r="9"
                        strokeDasharray={VOLTA}
                        strokeDashoffset={VOLTA * (1 - Math.min(b.percent, 100) / 100)}
                      />
                    )}
                  </svg>
                  <span>{b.name}</span>
                  {b.percent !== null && <em>{b.percent}%</em>}
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="pe">
          <button type="button" onClick={recolhe} aria-label={min ? "Abrir a barra" : "Recolher a barra"} title={min ? "Abrir a barra" : "Recolher a barra"}>
            <PanelLeft />
          </button>
          <button type="button" onClick={tema} aria-label="Alternar claro e escuro" title="Alternar claro e escuro">
            <SunMoon />
          </button>
          <form action={logoutAction}>
            <button type="submit" aria-label={`Sair (${userName})`} title={`Sair (${userName})`}>
              <LogOut />
            </button>
          </form>
        </div>
      </aside>

      {folha && (
        <div ref={folhaRef} className="folha">
          {itens
            .filter((a) => !PRINCIPAIS.includes(a))
            .map((a) => (
              <Link key={a} href={HREF[a]} prefetch={false} data-area={a} onClick={() => setFolha(false)}>
                {AREA_NAMES[a]}
                {counts[a] ? ` · ${counts[a]}` : ""}
              </Link>
            ))}
          <button type="button" className="neutro" onClick={tema}>
            Claro ou escuro
          </button>
          <form action={logoutAction}>
            <button type="submit" className="neutro">
              Sair
            </button>
          </form>
        </div>
      )}

      <main ref={main}>{children}</main>
    </div>
  );
}
