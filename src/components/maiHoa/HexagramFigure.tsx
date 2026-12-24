import type { HexagramSummary } from '../../domain/maiHoa';

/** Vẽ sáu hào từ dữ liệu: hào 6 trên cùng, hào 1 dưới cùng; hào động có màu và nhãn chữ. */
export function HexagramFigure({ title, hexagram, movingLine }: { title: string; hexagram: HexagramSummary; movingLine?: number }) {
  const positions = [6, 5, 4, 3, 2, 1];
  return (
    <section className="rounded-xl border border-amber-900/30 bg-slate-900/60 p-4" aria-label={`${title}: ${hexagram.name}`}>
      <p className="text-xs uppercase tracking-wider text-amber-500/80">{title}</p>
      <h3 className="mt-1 font-serif text-lg text-amber-100">
        {hexagram.name} <span className="text-sm text-stone-400">(số {hexagram.number})</span>
      </h3>
      <p className="text-xs text-stone-400">
        Thượng {hexagram.upper} · Hạ {hexagram.lower} · Họ {hexagram.palace.palace} ({hexagram.palace.element}) · {hexagram.palace.stage}
      </p>
      <ol className="mt-3 space-y-1.5" aria-label="Sáu hào từ trên xuống">
        {positions.map((position) => {
          const yang = hexagram.lines[position - 1] === 1;
          const moving = position === movingLine;
          const bar = moving ? 'bg-amber-400' : 'bg-stone-300';
          return (
            <li key={position} className="flex items-center gap-2" aria-label={`Hào ${position} ${yang ? 'dương' : 'âm'}${moving ? ', hào động' : ''}`}>
              <span className="w-10 text-right text-[11px] text-stone-500">Hào {position}</span>
              <span className="flex h-3 w-32 gap-3" aria-hidden="true">
                {yang ? <span className={`h-full flex-1 rounded-sm ${bar}`} /> : <><span className={`h-full flex-1 rounded-sm ${bar}`} /><span className={`h-full flex-1 rounded-sm ${bar}`} /></>}
              </span>
              <span className="w-14 text-[11px] font-semibold text-amber-300">{moving ? '◉ Động' : ''}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
