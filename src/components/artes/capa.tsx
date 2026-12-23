export function Porta({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <main className="porta">
      <section className="capa"><b className="text-[20px] font-extrabold tracking-[-0.03em]">PE5 Artes</b><h1>{titulo}</h1></section>
      <section className="form-lado">{children}</section>
    </main>
  );
}
