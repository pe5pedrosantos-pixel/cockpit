"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ExternalLink } from "lucide-react";
import { adjustPostAction, approvePostsAction } from "@/lib/actions/social";
import { WEEKDAYS_SHORT, addDays, background, weekdayOf } from "@/lib/social/constants";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { PostDialog } from "@/components/social/post-dialog";
import type { LineData, PostData } from "@/components/social/types";
import { calmo, festa, MOLA } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Tempo para desfazer antes de a aprovação valer. */
const ESPERA = 5000;

/**
 * Aprovação em pilha: arrastar para a direita aprova, para a esquerda pede
 * ajuste. A aprovação só é enviada depois de alguns segundos, para dar
 * tempo de desfazer (ela dispara o agendamento).
 */
export function ApprovalDeck({
  waiting,
  lines,
  aiEnabled,
  storageEnabled,
  eyebrow,
  actions,
}: {
  waiting: PostData[];
  lines: LineData[];
  aiEnabled: boolean;
  storageEnabled: boolean;
  eyebrow: string;
  actions?: React.ReactNode;
}) {
  // resolvidos nesta visita, antes de o servidor confirmar
  const [feitos, setFeitos] = useState<Record<number, "ok" | "aj">>({});
  const [aprovados, setAprovados] = useState(0);
  const [semana, setSemana] = useState<Record<string, "ok" | "aj">>({});
  const [desfazer, setDesfazer] = useState<PostData | null>(null);
  const [ajuste, setAjuste] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editar, setEditar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [rede, setRede] = useState<"linkedin" | "instagram">("linkedin");
  const deck = useRef<HTMLDivElement>(null);
  const trava = useRef(false);
  const antigos = useRef<string[] | null>(null);
  const voltou = useRef(false);
  const espera = useRef<{ post: PostData; timer: ReturnType<typeof setTimeout> } | null>(null);

  const fila = waiting.filter((p) => !feitos[p.id]);
  const p = fila[0] as PostData | undefined;

  // o que já saiu da fila no servidor pode voltar um dia (ajuste refeito)
  useEffect(() => {
    setFeitos((f) => {
      const ids = Object.keys(f).filter((id) => waiting.some((w) => w.id === Number(id)));
      return ids.length === Object.keys(f).length ? f : Object.fromEntries(ids.map((id) => [id, f[Number(id)]]));
    });
  }, [waiting]);

  const envia = useCallback(async (post: PostData) => {
    const volta = (msg: string) => {
      setErro(msg);
      setAprovados((n) => n - 1);
      setFeitos((f) => {
        const n = { ...f };
        delete n[post.id];
        return n;
      });
    };
    try {
      const r = await approvePostsAction([post.id]);
      if (!r.ok) volta(r.message);
    } catch {
      volta("Não foi possível aprovar. Tente de novo.");
    }
  }, []);

  /** Manda agora o que estava esperando o prazo de desfazer. */
  const confirma = useCallback(() => {
    const e = espera.current;
    if (!e) return;
    espera.current = null;
    clearTimeout(e.timer);
    setDesfazer(null);
    void envia(e.post);
  }, [envia]);

  useEffect(() => {
    const some = () => document.visibilityState === "hidden" && confirma();
    document.addEventListener("visibilitychange", some);
    return () => {
      document.removeEventListener("visibilitychange", some);
      confirma();
    };
  }, [confirma]);

  const aprova = useCallback(
    (x = 0) => {
      const c = deck.current?.querySelector<HTMLElement>(".arte");
      if (!p || !c || trava.current) return;
      const u = c.querySelector("u");
      if (u) {
        u.textContent = "Aprovado";
        u.style.opacity = "1";
      }
      const fim = () => {
        trava.current = false;
        confirma();
        antigos.current = [...(deck.current?.querySelectorAll<HTMLElement>(".arte") ?? [])].slice(1).map((z) => z.style.transform);
        setErro(null);
        setAjuste(null);
        setFeitos((f) => ({ ...f, [p.id]: "ok" }));
        setSemana((s) => ({ ...s, [p.date]: "ok" }));
        setAprovados((n) => n + 1);
        setDesfazer(p);
        espera.current = { post: p, timer: setTimeout(confirma, ESPERA) };
        if (fila.length === 1) festa(deck.current);
      };
      if (calmo()) return fim();
      trava.current = true;
      c.animate(
        [
          { transform: `translateX(${x}px) rotate(${x / 22}deg)`, opacity: 1 },
          { transform: "translateX(130%) rotate(24deg)", opacity: 0 },
        ],
        { duration: 360, easing: "cubic-bezier(.4,0,.8,.5)", fill: "forwards" }
      ).finished.then(fim, () => {
        trava.current = false;
      });
    },
    [p, fila.length, confirma]
  );

  const volta = () => {
    const e = espera.current;
    if (!e) return;
    clearTimeout(e.timer);
    espera.current = null;
    voltou.current = true;
    setDesfazer(null);
    setAprovados((n) => n - 1);
    setFeitos((f) => {
      const n = { ...f };
      delete n[e.post.id];
      return n;
    });
    setSemana((s) => {
      const n = { ...s };
      delete n[e.post.date];
      return n;
    });
  };

  const mandaAjuste = async () => {
    if (!p || !ajuste || ajuste.trim().length < 3) return;
    setEnviando(true);
    try {
      const r = await adjustPostAction(p.id, ajuste);
      if (r.ok) {
        setFeitos((f) => ({ ...f, [p.id]: "aj" }));
        setSemana((s) => ({ ...s, [p.date]: "aj" }));
        setAjuste(null);
        setErro(null);
      } else setErro(r.message);
    } catch {
      setErro("Não foi possível enviar o ajuste. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  };

  useLayoutEffect(() => {
    const cs = [...(deck.current?.querySelectorAll<HTMLElement>(".arte") ?? [])];
    if (calmo()) return;
    if (voltou.current) {
      voltou.current = false;
      cs[0]?.animate([{ transform: "translateX(110%) rotate(18deg)", opacity: 0 }, { transform: "none", opacity: 1 }], {
        duration: 460,
        easing: "cubic-bezier(.2,1.1,.35,1)",
      });
      return;
    }
    const t = antigos.current;
    if (!t) return;
    antigos.current = null;
    cs.forEach((z, i) =>
      z.animate([{ transform: t[i] || "scale(.85)" }, { transform: z.style.transform || "none" }], { duration: 520, easing: MOLA })
    );
  });

  // setas do teclado, fora de campos de texto e janelas
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.("input,textarea,select,[role=dialog],.seg")) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || !p) return;
      if (e.key === "ArrowRight") aprova();
      if (e.key === "ArrowLeft") setAjuste((a) => a ?? "");
    };
    addEventListener("keydown", tecla);
    return () => removeEventListener("keydown", tecla);
  }, [aprova, p]);

  const pega = (e: React.PointerEvent<HTMLDivElement>) => {
    const c = (e.target as Element).closest<HTMLElement>(".arte");
    if (!c || !p || trava.current || e.button || c !== deck.current?.querySelector(".arte")) return;
    const x0 = e.clientX;
    let x = 0;
    const u = c.querySelector("u");
    c.setPointerCapture(e.pointerId);
    c.classList.add("solta");
    c.onpointermove = (v) => {
      x = v.clientX - x0;
      c.style.transform = `translateX(${x}px) rotate(${x / 22}deg)`;
      if (u) {
        u.textContent = x > 0 ? "Aprovar" : "Ajustar";
        u.style.opacity = String(Math.min(1, Math.abs(x) / 90));
      }
    };
    c.onpointerup = c.onpointercancel = (v) => {
      c.onpointermove = c.onpointerup = c.onpointercancel = null;
      c.classList.remove("solta");
      if (x > 110 && v.type === "pointerup") return aprova(x);
      c.style.transform = "translateX(0px)";
      if (u) u.style.opacity = "0";
      if (x < -110 && v.type === "pointerup") setAjuste((a) => a ?? "");
    };
  };

  const redes = p ? (["linkedin", "instagram"] as const).filter((n) => p.networks.includes(n)) : [];
  const ativa = redes.includes(rede) ? rede : redes[0];
  const legenda = p ? (ativa === "linkedin" ? p.captionLinkedin : p.captionInstagram) : null;
  const hora = p ? (ativa === "linkedin" ? p.timeLinkedin : p.timeInstagram) : null;

  // semana (segunda a domingo) do post da vez
  const ref = p?.date ?? desfazer?.date ?? waiting[0]?.date;
  const segunda = ref ? addDays(ref, -((weekdayOf(ref) + 6) % 7)) : null;

  return (
    <section data-hero className="hero">
      <div className="lin mb-6">
        <p className="font-semibold">{p ? `${eyebrow}: ${fila.length} ${fila.length === 1 ? "post espera" : "posts esperam"} seu OK` : eyebrow}</p>
        <div className="acoes">{actions}</div>
      </div>
      <div className="so">
        <div className="deck" ref={deck} onPointerDown={pega}>
          {p ? (
            fila.slice(0, 4).map((q, i) => (
              <Arte key={q.id} post={q} line={lines.find((l) => l.slug === q.lineSlug)} i={i} />
            ))
          ) : (
            <div className="arte" style={{ cursor: "default" }}>
              <div className="txt">
                <span>{aprovados > 0 ? `${aprovados} ${aprovados === 1 ? "aprovado" : "aprovados"} agora` : "@pe5antos"}</span>
                <strong>Fila resolvida</strong>
                <span>Quando uma peça ficar pronta, ela aparece aqui.</span>
              </div>
            </div>
          )}
        </div>
        <div className="min-w-0">
          {p && (
            <p className="sob">
              {WEEKDAYS_SHORT[weekdayOf(p.date)]} {p.date.slice(8, 10)}/{p.date.slice(5, 7)}
              {p.format ? `, ${p.format}` : ""}
              {hora ? `, às ${hora}` : ""}
            </p>
          )}
          <h1 className="!text-[clamp(28px,3.4vw,46px)]">{p ? p.title : "Pronto. Nada esperando você."}</h1>
          {segunda && (
            <div className="sem" aria-label="Semana">
              {Array.from({ length: 7 }, (_, i) => {
                const d = addDays(segunda, i);
                const s = semana[d];
                const espera = fila.some((q) => q.date === d);
                return (
                  <div key={i} className={cn(s === "ok" && "ok", s === "aj" && "aj", !s && d === p?.date && "ag")}>
                    <i>{s === "ok" ? "✓" : s === "aj" ? "↺" : espera || d === p?.date ? d.slice(8, 10) : ""}</i>
                    {WEEKDAYS_SHORT[weekdayOf(d)]}
                  </div>
                );
              })}
            </div>
          )}
          {p && (
            <>
              {redes.length > 1 && (
                <div className="mb-2 flex gap-4 text-[15px] font-bold">
                  {redes.map((n) => (
                    <button key={n} type="button" aria-pressed={n === ativa} onClick={() => setRede(n)} className={cn("min-h-9 cursor-pointer", n === ativa ? "underline decoration-2 underline-offset-[6px]" : "opacity-70")}>
                      {n === "linkedin" ? "LinkedIn" : "Instagram"}
                    </button>
                  ))}
                </div>
              )}
              <p className="max-h-44 max-w-[62ch] overflow-y-auto whitespace-pre-line text-[16px]">{legenda || "Sem legenda ainda."}</p>
              {p.pending && <p className="mt-2 font-semibold">Pendência: {p.pending}</p>}
            </>
          )}
          {ajuste !== null && p && (
            <div className="mt-4 flex max-w-[62ch] flex-col gap-2">
              <Textarea autoFocus value={ajuste} onChange={(e) => setAjuste(e.target.value)} placeholder="O que precisa mudar?" aria-label="Pedido de ajuste" />
              <div className="flex gap-2">
                <Button onClick={mandaAjuste} disabled={enviando || ajuste.trim().length < 3}>
                  {enviando ? "Enviando…" : "Enviar ajuste"}
                </Button>
                <Button variant="subtle" onClick={() => setAjuste(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}
          {erro && <p role="alert" className="mt-3 rounded-[13px] bg-paper px-4 py-2.5 font-semibold text-coral">{erro}</p>}
          <div className="acoes mt-5">
            {p && ajuste === null && (
              <>
                <Button onClick={() => aprova()}>
                  <Check className="h-4 w-4" /> Aprovar
                </Button>
                <Button variant="subtle" onClick={() => setAjuste("")}>
                  Pedir ajuste
                </Button>
                <Button variant="subtle" onClick={() => setEditar(true)}>
                  Editar
                </Button>
                {p.artUrl && (
                  <Button variant="subtle" asChild>
                    <a href={p.artUrl} target="_blank" rel="noreferrer">
                      Abrir a arte <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                )}
              </>
            )}
            {desfazer && (
              <Button variant="outline" onClick={volta}>
                Desfazer aprovação
              </Button>
            )}
          </div>
        </div>
      </div>
      {editar && p && (
        <PostDialog
          key={p.id}
          post={p}
          date={p.date}
          suggestedBg={p.background ?? "branco"}
          neighborBgs={[]}
          lines={lines}
          aiEnabled={aiEnabled}
          storageEnabled={storageEnabled}
          onClose={() => setEditar(false)}
        />
      )}
    </section>
  );
}

function Arte({ post: q, line, i }: { post: PostData; line: LineData | undefined; i: number }) {
  const m = q.media[0];
  const img = m?.kind === "imagem" ? m.url : !m ? q.previewUrl : null;
  const bg = background(q.background);
  return (
    <div
      className="arte"
      inert={i > 0}
      style={{
        zIndex: 9 - i,
        transform: i ? `translateX(${i * 20}px) rotate(${i * 3.5}deg) scale(${1 - i * 0.05})` : "translateX(0px)",
        opacity: i > 2 ? 0 : 1,
        ...(img || m?.kind === "video" ? {} : { background: bg?.hex ?? "#fff", color: bg?.ink ?? "#15161A" }),
      }}
    >
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt={q.title} draggable={false} />
      ) : m?.kind === "video" ? (
        <video src={`${m.url}#t=0.5`} muted playsInline preload="metadata" aria-label={q.title} />
      ) : (
        <div className="txt">
          <span>{line?.name ?? "@pe5antos"}</span>
          <strong className="line-clamp-6">{q.title}</strong>
          <span>{m?.kind === "pdf" ? "PDF anexado" : "Sem arte ainda"}</span>
        </div>
      )}
      {q.media.length > 1 && (
        <span className="absolute bottom-[6%] right-[8%] rounded-[10px] bg-[#15161A] px-3 py-1.5 text-[14px] font-bold text-white">
          {q.media.length} telas
        </span>
      )}
      <u />
    </div>
  );
}
