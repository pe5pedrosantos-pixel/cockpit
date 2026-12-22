/** Caminho SVG suave que passa por todos os pontos. */
export function curva(p: [number, number][]): string {
  return p.reduce((s, [x, y], i) => {
    if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
    const [a, b] = p[i - 1];
    const m = ((a + x) / 2).toFixed(1);
    return `${s}C${m} ${b.toFixed(1)} ${m} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }, "");
}
