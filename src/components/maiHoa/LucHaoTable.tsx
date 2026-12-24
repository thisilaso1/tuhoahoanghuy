import type { LineDetail, MaiHoaCalculation, SixLineRow } from '../../domain/maiHoa';

const canChi = (l: LineDetail) => `${l.stem} ${l.branch} · ${l.element}`;
const marks = (l: LineDetail) => (l.marks.length ? l.marks.join(' ') : '–');
const th = 'whitespace-nowrap border-b border-white/10 px-2 py-1.5 text-left font-medium text-amber-200/90';
const td = 'whitespace-nowrap border-b border-white/5 px-2 py-1.5';
const sticky = 'sticky left-0 z-10 bg-slate-950';

function rowClass(row: SixLineRow) {
  return row.isMoving ? 'bg-amber-500/15 text-amber-50' : '';
}
function positionLabel(row: SixLineRow) {
  return <>Hào {row.position}{row.isMoving && <span className="ml-1 text-amber-300" title="Hào động">◉ động</span>}</>;
}

/** Bảng đối chiếu Lục Hào quẻ chủ – quẻ biến (hào 6 → hào 1) và bảng phụ vượng suy / thần sát. */
export function LucHaoTable({ result }: { result: MaiHoaCalculation }) {
  const rows = [...result.sixLines.rows].reverse();
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="min-w-[960px] w-full text-sm" aria-label="Bảng đối chiếu Lục Hào">
          <thead>
            <tr className="bg-slate-900/80 text-xs">
              <th colSpan={6} className={`${th} text-center`}>Quẻ chủ: {result.main.name} (họ {result.main.palace.palace})</th>
              <th colSpan={5} className={`${th} border-l border-white/10 text-center`}>Quẻ biến: {result.changed.name} (họ {result.changed.palace.palace})</th>
            </tr>
            <tr className="bg-slate-900/60 text-xs">
              <th className={`${th} ${sticky}`}>Hào</th><th className={th}>Thế/Ứng</th><th className={th}>Lục Thân</th><th className={th}>Can Chi/Ngũ hành</th>
              <th className={th}>Phục thần</th><th className={th}>TK</th>
              <th className={`${th} border-l border-white/10`}>Lục Thân</th><th className={th}>Can Chi/Ngũ hành</th><th className={th}>TK</th><th className={th}>Lục Thú</th><th className={th}>Hào</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.position} className={rowClass(row)}>
                <th scope="row" className={`${td} ${sticky} text-left font-normal ${row.isMoving ? 'bg-amber-950' : ''}`}>{positionLabel(row)}</th>
                <td className={td}>{row.isShi ? 'Thế' : row.isYing ? 'Ứng' : ''}</td>
                <td className={td}>{row.main.kinship}</td>
                <td className={td}>{canChi(row.main)}</td>
                <td className={td}>{row.hidden ? `${row.hidden.kinship} · ${row.hidden.stem} ${row.hidden.branch} · ${row.hidden.element}` : ''}</td>
                <td className={td}>{row.main.isVoid ? 'TK' : ''}</td>
                <td className={`${td} border-l border-white/10`}>{row.changed.kinship}</td>
                <td className={td}>{canChi(row.changed)}</td>
                <td className={td}>{row.changed.isVoid ? 'TK' : ''}</td>
                <td className={td}>{row.beast}</td>
                <td className={td}>{row.position}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="min-w-[640px] w-full text-sm" aria-label="Vượng suy và thần sát">
          <thead>
            <tr className="bg-slate-900/60 text-xs">
              <th className={`${th} ${sticky}`}>Hào</th>
              <th className={th}>Chủ: Vượng suy</th><th className={th}>Quái thân</th><th className={th}>Chủ: L M Q Đ</th>
              <th className={`${th} border-l border-white/10`}>Biến: Vượng suy</th><th className={th}>Biến: L M Q Đ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.position} className={rowClass(row)}>
                <th scope="row" className={`${td} ${sticky} text-left font-normal ${row.isMoving ? 'bg-amber-950' : ''}`}>{positionLabel(row)}</th>
                <td className={td}>{row.main.strength}</td>
                <td className={td}>{row.isQuaiThan ? 'Quái thân' : ''}</td>
                <td className={td}>{marks(row.main)}</td>
                <td className={`${td} border-l border-white/10`}>{row.changed.strength}</td>
                <td className={td}>{marks(row.changed)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function LucHaoLegend({ result }: { result: MaiHoaCalculation }) {
  const s = result.sixLines.shenSha;
  return (
    <dl className="grid gap-x-6 gap-y-1 rounded-xl border border-white/10 p-4 text-xs text-stone-300 sm:grid-cols-2">
      <div><dt className="inline font-semibold text-amber-200">TK</dt> <dd className="inline">Tuần Không ({result.sixLines.voidBranches.join('/')})</dd></div>
      <div><dt className="inline font-semibold text-amber-200">L</dt> <dd className="inline">Lộc thần theo Can ngày: {s.loc}</dd></div>
      <div><dt className="inline font-semibold text-amber-200">M</dt> <dd className="inline">Dịch Mã theo tam hợp Chi ngày: {s.ma}</dd></div>
      <div><dt className="inline font-semibold text-amber-200">Q</dt> <dd className="inline">Thiên Ất Quý Nhân theo Can ngày: {s.quyNhan.join('/')}</dd></div>
      <div><dt className="inline font-semibold text-amber-200">Đ</dt> <dd className="inline">Đào Hoa theo tam hợp Chi ngày: {s.daoHoa}</dd></div>
      <div><dt className="inline font-semibold text-amber-200">◉ động</dt> <dd className="inline">Hào động (dòng tô màu ở cả hai phía)</dd></div>
      <div><dt className="inline font-semibold text-amber-200">Thế/Ứng</dt> <dd className="inline">Theo quẻ chủ; Ứng cách Thế ba hào</dd></div>
      <div><dt className="inline font-semibold text-amber-200">Phục thần</dt> <dd className="inline">Lục Thân vắng trên quẻ chủ, lấy từ quẻ thuần họ quẻ chủ</dd></div>
      <div className="sm:col-span-2"><dt className="inline font-semibold text-amber-200">Vượng/Tướng/Hưu/Tù/Tử</dt> <dd className="inline">Trạng thái theo nguyệt kiến, không phải kết luận cát hung.</dd></div>
    </dl>
  );
}
