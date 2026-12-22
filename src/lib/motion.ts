/**
 * Movimentos do cockpit (só navegador). Tudo respeita "reduzir movimento".
 */
export const MOLA = "cubic-bezier(.2,1.25,.35,1)";
export const SAI = "cubic-bezier(.2,.8,.2,1)";

export const calmo = () =>
  typeof matchMedia === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Chama f(0→1) quadro a quadro, desacelerando. Devolve como parar. */
export function anda(ms: number, f: (p: number) => void): () => void {
  if (calmo()) {
    f(1);
    return () => {};
  }
  let id = 0;
  const t0 = performance.now();
  const q = (t: number) => {
    const p = Math.min(1, Math.max(0, (t - t0) / ms));
    f(1 - Math.pow(1 - p, 4));
    if (p < 1) id = requestAnimationFrame(q);
  };
  id = requestAnimationFrame(q);
  return () => cancelAnimationFrame(id);
}

/** Entrada em sequência. */
export function entra(els: Iterable<Element>, passo = 55, base = 0) {
  if (calmo()) return;
  [...els].forEach((x, i) =>
    x.animate([{ opacity: 0, translate: "0 22px" }, { opacity: 1, translate: "0 0" }], {
      duration: 520,
      delay: base + Math.min(i, 14) * passo,
      easing: SAI,
      fill: "backwards",
    })
  );
}

/** O elemento pousa vindo de onde foi solto. */
export function pousa(el: Element | null | undefined, de: DOMRect | null | undefined) {
  if (!el || !de || calmo()) return;
  const r = el.getBoundingClientRect();
  el.animate(
    [
      { transform: `translate(${de.left - r.left}px,${de.top - r.top}px) rotate(3deg)` },
      { transform: "none" },
    ],
    { duration: 480, easing: MOLA }
  );
}

const FESTA = ["#FF5C39", "#3350FF", "#FFC43A", "#FF9CCB", "#25C287"];

/** Confete, para o que merece comemoração. */
export function festa(el: Element | null | undefined) {
  if (!el || calmo()) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < 26; i++) {
    const d = document.createElement("i");
    const a = Math.random() * 6.283;
    const f = 90 + Math.random() * 170;
    const t = 8 + Math.random() * 12;
    d.style.cssText = `position:fixed;z-index:95;pointer-events:none;left:${r.left + r.width / 2}px;top:${
      r.top + Math.min(r.height / 2, 200)
    }px;width:${t}px;height:${t}px;background:${FESTA[i % 5]};border-radius:${i % 2 ? "50%" : "3px"}`;
    document.body.append(d);
    const fim = () => d.remove();
    d.animate(
      [
        { transform: "scale(0)" },
        { transform: `translate(${Math.cos(a) * f}px,${Math.sin(a) * f - 70}px) rotate(${a * 90}deg)`, offset: 0.55 },
        { transform: `translate(${Math.cos(a) * f * 1.2}px,${Math.sin(a) * f + 130}px) rotate(${a * 200}deg)`, opacity: 0 },
      ],
      { duration: 1050, easing: "cubic-bezier(.15,.8,.4,1)" }
    ).finished.then(fim, fim);
  }
}

/**
 * Arrastar com peso: a cópia do cartão inclina conforme a velocidade.
 * Só com mouse ou caneta; no toque, a página precisa rolar.
 */
export function arrasta(
  raiz: HTMLElement,
  item: string,
  alvos: string,
  solta: (cartao: HTMLElement, alvo: HTMLElement, de: DOMRect) => void
): () => void {
  let limpa = () => {};
  const desce = (e: PointerEvent) => {
    const alvoDown = e.target as HTMLElement;
    const c = alvoDown.closest<HTMLElement>(item);
    if (!c || e.button || e.pointerType === "touch") return;
    if (alvoDown.closest("input,select,textarea")) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const r = c.getBoundingClientRect();
    const lista = () => [...raiz.querySelectorAll<HTMLElement>(alvos)];
    let g: HTMLElement | null = null;
    let alvo: HTMLElement | undefined;
    let vx = 0;
    let ux = x0;
    const move = (v: PointerEvent) => {
      if (!g) {
        if (Math.hypot(v.clientX - x0, v.clientY - y0) < 6) return;
        g = c.cloneNode(true) as HTMLElement;
        g.classList.add("fant");
        g.setAttribute("aria-hidden", "true");
        g.style.cssText += `;left:${r.left}px;top:${r.top}px;width:${r.width}px`;
        // herda a cor da área mesmo fora da moldura
        g.style.setProperty("--c", getComputedStyle(c).getPropertyValue("--c"));
        document.body.append(g);
        c.classList.add("pega");
        getSelection()?.removeAllRanges();
      }
      vx = vx * 0.7 + (v.clientX - ux) * 0.3;
      ux = v.clientX;
      const giro = calmo() ? 0 : Math.max(-12, Math.min(12, vx * 1.4));
      g.style.transform = `translate(${v.clientX - x0}px,${v.clientY - y0}px) rotate(${giro}deg) scale(1.04)`;
      const todos = lista();
      alvo = todos.find((q) => {
        const b = q.getBoundingClientRect();
        return v.clientX > b.left && v.clientX < b.right && v.clientY > b.top && v.clientY < b.bottom;
      });
      todos.forEach((q) => q.classList.toggle("alvo", q === alvo));
    };
    const fim = (v: PointerEvent | null) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", fim);
      removeEventListener("pointercancel", fim);
      limpa = () => {};
      if (!g) return;
      const de = g.getBoundingClientRect();
      g.remove();
      c.classList.remove("pega");
      lista().forEach((q) => q.classList.remove("alvo"));
      // o clique que vem junto com o soltar não pode abrir o cartão
      const engole = (z: Event) => {
        z.stopPropagation();
        z.preventDefault();
      };
      addEventListener("click", engole, true);
      setTimeout(() => removeEventListener("click", engole, true), 0);
      if (alvo && v?.type === "pointerup" && c.isConnected) solta(c, alvo, de);
    };
    limpa = () => fim(null);
    addEventListener("pointermove", move);
    addEventListener("pointerup", fim);
    addEventListener("pointercancel", fim);
  };
  raiz.addEventListener("pointerdown", desce);
  return () => {
    raiz.removeEventListener("pointerdown", desce);
    limpa();
  };
}

/** Onde foi o último clique: é de lá que as janelas nascem. */
let origem: DOMRect | null = null;
let origemEm = 0;
export function guardaOrigem(e: Event) {
  const el = (e.target as Element | null)?.closest?.("[data-origem],button,a,[role=button]");
  origem = el ? el.getBoundingClientRect() : null;
  origemEm = performance.now();
}
export const ultimaOrigem = () => (performance.now() - origemEm < 1200 ? origem : null);
