/** Painel da entrada: a marca e as cores de cada área subindo. */
const BARRAS = ["#3350FF", "#FFC43A", "#FF9CCB", "#25C287", "#B197FF", "#C5F04A", "#74D2FF"];
const ALTURAS = [46, 72, 58, 88, 64, 40, 76];

export function BrandPanel() {
  return (
    <div className="relative flex min-h-[180px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#FF5C39] p-7 text-[#15161A] md:p-10">
      <p className="text-[clamp(40px,6vw,84px)] font-extrabold leading-[0.9] tracking-[-0.055em]">
        Pe5
        <br />
        Cockpit
      </p>
      <div className="hidden h-[45%] items-end gap-3 md:flex" aria-hidden>
        {BARRAS.map((c, i) => (
          <i
            key={c}
            className="sobe flex-1 rounded-[14px]"
            style={{ backgroundColor: c, height: `${ALTURAS[i]}%`, animationDelay: `${120 + i * 70}ms` }}
          />
        ))}
      </div>
    </div>
  );
}
