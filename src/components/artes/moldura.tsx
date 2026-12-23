"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, FolderOpen, LogOut, Palette, SquareCheckBig } from "lucide-react";
import { sairAction } from "@/lib/actions/artes-cliente";

const ITENS = [
  { href: "/artes", nome: "Artes", Icone: SquareCheckBig },
  { href: "/artes/calendario", nome: "Calendário", Icone: CalendarDays },
  { href: "/artes/marca", nome: "Marca", Icone: Palette },
  { href: "/artes/arquivos", nome: "Arquivos", Icone: FolderOpen },
];

export function Moldura({ esperando, nome, cliente, children }: { esperando: number; nome: string; cliente: string; children: React.ReactNode }) {
  const aqui = usePathname();
  const i = Math.max(0, ITENS.findIndex((x) => x.href === aqui));
  return (
    <div className="app cli">
      <aside className="sb">
        <div className="marca"><span className="simbolo" aria-hidden /><span className="nome">PE5 Artes</span></div>
        <nav className="nav meio" aria-label="Principal" style={{ "--i": i } as React.CSSProperties}>
          <i className="pil" aria-hidden />
          {ITENS.map(({ href, nome, Icone }, n) => (
            <Link key={href} href={href} className="it" data-on={n === i ? 1 : undefined} aria-current={n === i ? "page" : undefined}>
              <Icone strokeWidth={2.2} aria-hidden />
              <span className="rotulo">{nome}</span>
              {n === 0 && esperando > 0 && <small aria-label={`${esperando} para aprovar`}>{esperando}</small>}
            </Link>
          ))}
        </nav>
        <p className="quem"><b>{nome}</b><span>{cliente}</span></p>
        <form action={sairAction}><button className="sair"><LogOut className="h-5 w-5" aria-hidden /> Sair</button></form>
      </aside>
      <main>
        <div className="topo"><span>PE5 Artes</span><form action={sairAction}><button>Sair</button></form></div>
        {children}
      </main>
    </div>
  );
}
