import { Fragment, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ensureSavedChart, saveLimitDays } from '../../api/userData';
import {
  calculateMonthQi, formulaText, HA_DO_NUMBERS, KHI_HOA_RULE_VERSION, LETTERS, pairQualifies, QI_LAYER_LABELS, QI_LAYER_SHORT, scoreQi,
  STAR_CRITERION_LABELS, type DayQi, type Letter, type PalaceQi, type PairResult, type QiEvent, type StarCriterion, type Weights,
} from '../../domain/khiHoaNhatHan';
import type { MonthlyLimitMethod } from '../../domain/annualLimits';
import type { NatalChart } from '../../domain/types';
import { PalaceRing, type Arrow } from './BinhHoanhAnalysis';
import { Fold } from '../common/Fold';
import type { NhatHanOverlay } from './nhatHanOverlay';
import { dailyBalanceFlow, phiKhiResult } from '../../domain/binhHoanh';

const LETTER_BG: Record<Letter, string> = { A: '#34c58a', B: '#e7b23c', C: '#3f7fd8', D: '#e2546c' };
const WEIGHTS_KEY = 'hoai_nguyet_khi_hoa_weights';
const loadWeights = (): Record<Letter, string> => {
  try { return { A: '', B: '', C: '', D: '', ...JSON.parse(localStorage.getItem(WEIGHTS_KEY) ?? '{}') }; } catch { return { A: '', B: '', C: '', D: '' }; }
};
const toWeights = (raw: Record<Letter, string>): Weights =>
  Object.fromEntries(LETTERS.filter((l) => raw[l].trim() !== '' && !Number.isNaN(Number(raw[l]))).map((l) => [l, Number(raw[l])]));

function Chips({ events }: { events: QiEvent[] }) {
  if (!events.length) return <span className="opacity-50">—</span>;
  return <span className="inline-flex flex-wrap gap-0.5">{events.map((e) => <span key={e.id} title={e.reason}
    className="inline-grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold text-slate-950"
    style={{ background: LETTER_BG[e.letter], outline: e.kind === 'TU_HOA' ? '1px dashed #fff' : undefined }}>{e.letter}</span>)}</span>;
}

interface Props { chart: NatalChart; lunarYear: number; lunarMonth: number; isLeap: boolean; monthlyMethod?: MonthlyLimitMethod; onNhatHanOverlay?: (overlay: NhatHanOverlay | null) => void }

/** Bảng Khí hóa Nhật hạn: khí của cung Nhật hạn từng ngày, nguồn từng hóa tượng, đối chiếu Bình Hoành và điểm theo trọng số người dùng. */
export function KhiHoaNhatHanPanel({ chart, lunarYear, lunarMonth, isLeap, monthlyMethod = 'tieu_han', onNhatHanOverlay }: Props) {
  const { authenticatedUser } = useApp();
  const [includeDecade, setIncludeDecade] = useState(true);
  const [includeDaily, setIncludeDaily] = useState(false);
  const [criterion, setCriterion] = useState<StarCriterion>('song');
  const month = useMemo(() => {
    if (isLeap) return null;
    try { return calculateMonthQi(chart, lunarYear, lunarMonth, monthlyMethod, { includeDecade, includeDaily }); } catch { return null; }
  }, [chart, lunarYear, lunarMonth, isLeap, monthlyMethod, includeDecade, includeDaily]);
  const [rawWeights, setRawWeights] = useState(loadWeights);
  const [appliedWeights, setAppliedWeights] = useState<Weights>(() => toWeights(loadWeights()));
  const [letterFilter, setLetterFilter] = useState<Letter | ''>('');
  const [balanceFilter, setBalanceFilter] = useState<'' | 'identical' | 'none'>('');
  const [markIdentical, setMarkIdentical] = useState(true);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const name = (index: number | null) => (index === null ? '—' : chart.palaces.find((p) => p.index === index)?.name ?? '');

  if (isLeap) return <section className="chart-workspace-toolbar mb-4 rounded-xl p-3 text-sm"><h2 className="font-semibold">Khí hóa Nhật hạn</h2>
    <p>Chưa có quy tắc an Nhật hạn cho tháng nhuận trong dự án nên chưa tính.</p></section>;
  if (!month) return null;

  const applyWeights = () => {
    localStorage.setItem(WEIGHTS_KEY, JSON.stringify(rawWeights));
    setAppliedWeights(toWeights(rawWeights));
    setMessage('Đã tổng hợp lại điểm theo trọng số mới (công thức hóa tượng và quan hệ giữ nguyên).');
  };
  const identicalOf = (d: DayQi) => d.pairs.filter((p) => pairQualifies(p.comparison, criterion));
  const verdict = (p: PairResult) => {
    const c = p.comparison;
    if (c.identical && c.tier === 'tam') return { text: 'Đồng nhất · tam tượng', ok: true };
    if (c.identical && c.tier === 'song') return { text: 'Đồng nhất · song tượng', ok: true };
    if (c.identical) return { text: 'Đồng nhất nhưng đơn tượng (không thành vật)', ok: false };
    if (c.dongTo.length) return { text: `Đồng tổ bất đồng cung: ${c.dongTo.join('; ')}`, ok: true };
    return { text: 'Chưa đồng nhất', ok: false };
  };
  const days = month.days.filter((d) => (!letterFilter || d.received.includes(letterFilter))
    && (!balanceFilter || (balanceFilter === 'identical' ? identicalOf(d).length > 0 : identicalOf(d).length === 0)));
  const selected = month.days.find((d) => d.row.lunarDay === selectedDay) ?? null;
  // Chọn ngày ở bảng này thì lá số kẻ đường phi khí của đúng ngày đó (cùng cách tính với tab Nhật hạn di khí).
  useEffect(() => {
    if (!onNhatHanOverlay || selectedDay === null || isLeap) return;
    try {
      const day = dailyBalanceFlow(chart, lunarYear, lunarMonth, monthlyMethod).days.find((d) => d.row.lunarDay === selectedDay);
      if (!day) return;
      onNhatHanOverlay({ dayPalace: day.row.branchIndex, label: `Nhật hạn ${day.row.lunarDay}/${day.row.lunarMonth} âm`,
        lines: day.phiKhi.filter((p) => !p.tuHoa).map((p) => ({ from: p.flight.fromPalaceIndex!, to: p.flight.toPalaceIndex!, type: p.flight.type,
          star: p.flight.star, phatTuong: p.level !== 'none', result: phiKhiResult(p) })) });
    } catch { /* ignore */ }
  }, [onNhatHanOverlay, selectedDay, chart, lunarYear, lunarMonth, monthlyMethod, isLeap]);
  const layerTerms = (qi: PalaceQi, layer: QiEvent['layer']) => qi.terms.filter((t) => t.layer === layer);
  const scoreCell = (qi: PalaceQi) => {
    const s = scoreQi(qi, appliedWeights);
    if (s.status === 'no_weights') return <span className="opacity-60" title={s.note}>Chưa tính</span>;
    return <span title={s.note}>{s.value}{s.status === 'partial' && <span className="ml-1 text-[10px] text-amber-300">tạm tính</span>}</span>;
  };

  const save = async (day: DayQi) => {
    if (!authenticatedUser) { setMessage('Đăng nhập để lưu ngày vào Lịch ứng hạn.'); return; }
    try {
      const saved = await ensureSavedChart(chart, 'kham_thien');
      const identical = identicalOf(day).map((p) => `${name(day.palace.palaceIndex)} ~ ${name(p.partner)} (${verdict(p).text}): ${formulaText(p.left.terms)} | ${formulaText(p.right.terms)}`);
      const score = scoreQi(day.palace, appliedWeights);
      const prediction = `Khí hóa Nhật hạn ${name(day.palace.palaceIndex)}: ${formulaText(day.palace.terms)}`
        + (day.palace.selfHoa.length ? ` · Tự Hóa (chưa định lượng): ${formulaText(day.palace.selfHoa)}` : '')
        + (identical.length ? ` · Bình Hoành: ${identical.join('; ')}` : ' · Chưa có cặp đạt điều kiện');
      const note = `Quy tắc ${KHI_HOA_RULE_VERSION}; Đại hạn ${includeDecade ? 'có' : 'không'}; Lưu nhật ${includeDaily ? 'có' : 'không'}; điều kiện ★: ${STAR_CRITERION_LABELS[criterion]}; trọng số ${LETTERS.map((l) => `${l}=${appliedWeights[l] ?? '—'}`).join(', ')}; điểm ${score.value ?? 'chưa tính'}${score.status === 'partial' ? ' (tạm tính)' : ''}`;
      await saveLimitDays(saved.id, [day.row], () => prediction, note);
      setMessage(`Đã lưu ngày ${day.row.solarDate.split('-').reverse().join('/')} vào Lịch ứng hạn.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Không lưu được.'); }
  };

  const arrows: Arrow[] = selected ? [
    ...selected.palace.terms.filter((t) => t.kind === 'FLIGHT' && t.sourcePalaceIndex !== null)
      .map((t) => ({ from: t.sourcePalaceIndex!, to: t.targetPalaceIndex, color: LETTER_BG[t.letter], label: `${QI_LAYER_SHORT[t.layer]}·${t.letter}` })),
    ...selected.palace.outgoing.map((t) => ({ from: t.sourcePalaceIndex!, to: t.targetPalaceIndex, color: LETTER_BG[t.letter],
      label: t.layer === 'LUU_NHAT' ? `Nhật·${t.letter}` : `xuất·${t.letter}`, dashed: t.layer !== 'LUU_NHAT' })),
  ] : [];
  const field = 'rounded border border-white/20 bg-transparent p-1 text-sm';

  const starDays = month.days.filter((d) => identicalOf(d).length > 0).length;
  return <section className="chart-workspace-toolbar mb-4 rounded-xl p-3 text-sm" aria-labelledby="khi-hoa-title">
    <Fold id="khi-hoa-panel" defaultOpen className="space-y-3"
      title={<h2 id="khi-hoa-title" className="inline font-semibold">Khí hóa Nhật hạn · tháng {lunarMonth}/{lunarYear} âm ({month.days.length} ngày)</h2>}
      info={`${starDays} ngày đạt ★${selected ? ` · đang xem ${selected.row.lunarDay}/${selected.row.lunarMonth}` : ''}`}>
    <div className="mt-3 space-y-3">
    <Fold id="khi-hoa-cach-tinh" className="text-xs" title="Cách tính"
      info={`Hà Đồ tham chiếu: ${LETTERS.map((l) => `${l}=${HA_DO_NUMBERS[l]}`).join(' · ')} (không phải điểm mặc định)`}>
    <p className="mt-1 text-xs opacity-75">Khí(cung, ngày) = Sinh niên + Đại hạn nhập + Lưu niên nhập + Nguyệt hạn nhập (Đại hạn, Lưu niên: can của cung hạn đó phi đi; Nguyệt hạn: Tứ Hóa theo can tháng đang xét){includeDaily ? ' + Lưu nhật nhập (can cung Nhật hạn phi đi)' : ''}.
      Theo Tam tài (giáo trình Đại Hoa): xem tháng thì Đại hạn = thiên, Lưu niên = địa, Nguyệt hạn = nhân; xem ngày thì Lưu nhật là tầng nhân (ứng số).
      Phi hóa chỉ ghi vào cung nhận; phi xuất chỉ để truy vết, không cộng/trừ. Tự Hóa hiển thị riêng (viền nét đứt), chưa định lượng.
      Bình Hoành: so tổ hợp A/B/C/D của cung Nhật hạn với các cung có đường Phi Hóa nối với nó, không so bằng điểm. Đơn tượng không thành vật, nên ★ cần song tượng (≥ 2) trở lên.</p>
    </Fold>

    <div className="flex flex-wrap items-end gap-2">
      {LETTERS.map((l) => <label key={l} className="flex flex-col text-xs">Trọng số {l}
        <input className={field + ' w-16'} inputMode="decimal" value={rawWeights[l]} onChange={(e) => setRawWeights({ ...rawWeights, [l]: e.target.value })} /></label>)}
      <button type="button" className="rounded bg-amber-500/80 px-3 py-1 font-medium text-slate-950" onClick={applyWeights}>Tổng hợp điểm</button>
      <label className="flex flex-col text-xs">Hóa nhận được
        <select className={field} value={letterFilter} onChange={(e) => setLetterFilter(e.target.value as Letter | '')}>
          <option value="">Tất cả</option>{LETTERS.map((l) => <option key={l} value={l}>{l}</option>)}</select></label>
      <label className="flex flex-col text-xs">Bình Hoành
        <select className={field} value={balanceFilter} onChange={(e) => setBalanceFilter(e.target.value as typeof balanceFilter)}>
          <option value="">Tất cả</option><option value="identical">Có cặp đạt điều kiện ★</option><option value="none">Chưa có cặp đạt</option></select></label>
      <label className="flex items-center gap-1 pb-1 text-xs"><input type="checkbox" checked={markIdentical} onChange={(e) => setMarkIdentical(e.target.checked)} />
        Đánh dấu ★ ngày ứng hạn tiềm năng</label>
      <label className="flex flex-col text-xs">Điều kiện ★
        <select className={field} value={criterion} onChange={(e) => setCriterion(e.target.value as StarCriterion)}>
          {(Object.keys(STAR_CRITERION_LABELS) as StarCriterion[]).map((k) => <option key={k} value={k}>{STAR_CRITERION_LABELS[k]}</option>)}</select></label>
      <label className="flex items-center gap-1 pb-1 text-xs"><input type="checkbox" checked={includeDecade} onChange={(e) => setIncludeDecade(e.target.checked)} />
        Tính Đại hạn</label>
      <label className="flex items-center gap-1 pb-1 text-xs"><input type="checkbox" checked={includeDaily} onChange={(e) => setIncludeDaily(e.target.checked)} />
        Tính Lưu nhật (can cung Nhật hạn phi đi)</label>
    </div>
    {message && <p role="status" className="opacity-80">{message}</p>}

    <Fold id="khi-hoa-bang" defaultOpen title="Bảng các ngày trong tháng" info={`${days.length}/${month.days.length} ngày theo bộ lọc · bấm một dòng để xem chi tiết`}>
    <div className="mt-1 overflow-x-auto">
      <table className="w-full text-xs">
        <thead><tr className="text-left">{['Ngày âm', 'Ngày dương', 'Cung Nhật hạn', 'Sinh niên', ...(includeDecade ? ['Đại hạn nhập'] : []), 'Lưu niên nhập', 'Nguyệt hạn nhập',
          ...(includeDaily ? ['Lưu nhật phi đi'] : []), 'Tự hóa', 'Công thức tổng', 'Điểm', 'Bình Hoành']
          .map((h) => <th key={h} className="p-1">{h}</th>)}</tr></thead>
        <tbody>{days.map((d) => {
          const identical = identicalOf(d);
          const active = d.row.lunarDay === selectedDay;
          return <tr key={d.row.lunarDay} onClick={() => setSelectedDay(active ? null : d.row.lunarDay)} aria-selected={active}
            className={`cursor-pointer border-t border-white/5 align-top ${active ? 'bg-amber-500/15' : markIdentical && identical.length ? 'bg-emerald-500/10' : ''}`}>
            <td className="p-1 font-semibold">{d.row.lunarDay}/{d.row.lunarMonth}{markIdentical && identical.length > 0 && <span className="ml-1 text-emerald-300" title="Ngày ứng hạn tiềm năng theo điều kiện đã chọn">★</span>}</td>
            <td className="p-1">{d.row.solarDate.split('-').reverse().join('/')}</td>
            <td className="p-1">{name(d.palace.palaceIndex)}</td>
            <td className="p-1"><Chips events={layerTerms(d.palace, 'SINH_NIEN')} /></td>
            {includeDecade && <td className="p-1"><Chips events={layerTerms(d.palace, 'DAI_HAN')} /></td>}
            <td className="p-1"><Chips events={layerTerms(d.palace, 'LUU_NIEN')} /></td>
            <td className="p-1"><Chips events={layerTerms(d.palace, 'NGUYET_HAN')} /></td>
            {includeDaily && <td className="p-1">{d.dailyEvents.map((e) => <div key={e.id} title={e.reason} className="whitespace-nowrap">
              <span className="font-bold" style={{ color: LETTER_BG[e.letter] }}>{e.letter}</span> → {name(e.targetPalaceIndex)}</div>)}</td>}
            <td className="p-1"><Chips events={d.palace.selfHoa} />{d.palace.selfHoa.length > 0 && <div className="text-[10px] opacity-60">chưa định lượng</div>}</td>
            <td className="p-1 font-mono">{formulaText(d.palace.terms)}</td>
            <td className="p-1">{scoreCell(d.palace)}</td>
            <td className="p-1">{identical.length ? identical.map((p) => <div key={p.partner} className="text-emerald-300">
              {p.comparison.identical ? '=' : '↔'} {name(p.partner)} <span className="opacity-70">({p.comparison.identical ? p.comparison.tier === 'tam' ? 'tam tượng' : 'song tượng' : 'đồng tổ'})</span></div>)
              : <span className="opacity-60">Chưa đạt ({d.pairs.length} cặp)</span>}</td>
          </tr>;
        })}
        {!days.length && <tr><td colSpan={10 + Number(includeDecade) + Number(includeDaily)} className="p-2 opacity-70">Không có ngày nào khớp bộ lọc.</td></tr>}
        </tbody>
      </table>
    </div>
    </Fold>

    {selected && <div className="space-y-3 rounded border border-amber-300/40 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">Ngày {selected.row.lunarDay}/{selected.row.lunarMonth} âm ({selected.row.solarDate.split('-').reverse().join('/')}) · Nhật hạn {name(selected.palace.palaceIndex)}</h3>
        <button type="button" className="rounded border border-amber-300/60 px-3 py-1 text-xs" onClick={() => save(selected)}>Lưu ngày này vào Lịch ứng hạn</button>
      </div>
      <Fold id="khi-hoa-ngay-nguon" defaultOpen title="Sơ đồ phi hóa & nguồn từng hóa tượng" info={formulaText(selected.palace.terms) || 'không có hóa tượng'}>
      <div className="mt-2 grid gap-3 lg:grid-cols-[minmax(0,520px)_1fr]">
        <div><PalaceRing chart={chart} title="Phi hóa liên quan cung Nhật hạn" arrows={arrows}
          links={identicalOf(selected).map((p) => ({ a: selected.palace.palaceIndex, b: p.partner, color: '#7dd3a7' }))}
          highlight={[selected.palace.palaceIndex]} />
          <p className="text-xs opacity-70">Mũi tên liền: Đại hạn (ĐH) / Lưu niên (LN) / Nguyệt hạn (NH) nhập cung Nhật hạn (nguồn → đích){includeDaily ? ' · Nhật: Lưu nhật phi đi' : ''} · nét đứt: phi xuất khác (chỉ truy vết) · vạch xanh: cặp đạt điều kiện ★.</p></div>
        <div className="space-y-2">
          <div><strong>Nguồn từng hóa tượng</strong>
            <ul className="mt-1 space-y-0.5 text-xs">{selected.palace.terms.map((t) => <li key={t.id}><span className="font-bold" style={{ color: LETTER_BG[t.letter] }}>{t.letter}</span>
              {' · '}{QI_LAYER_LABELS[t.layer]} · {t.kind === 'FLIGHT' ? (t.sourcePalaceIndex === null ? 'hóa theo can tháng' : `phi nhập từ ${name(t.sourcePalaceIndex)}`) : 'tọa cung'} · {t.validity} — {t.reason}</li>)}
              {!selected.palace.terms.length && <li className="opacity-60">Cung không có hóa tượng trong công thức.</li>}</ul></div>
          {selected.palace.outgoing.length > 0 && <div><strong>Phi xuất (không cộng/trừ)</strong>
            <ul className="mt-1 text-xs">{selected.palace.outgoing.map((t) => <li key={t.id}>{t.letter} · {QI_LAYER_LABELS[t.layer]} → {name(t.targetPalaceIndex)} — {t.reason}</li>)}</ul></div>}
          {selected.palace.selfHoa.length > 0 && <div><strong>Tự Hóa (chưa định lượng)</strong>
            <ul className="mt-1 text-xs">{selected.palace.selfHoa.map((t) => <li key={t.id}>{t.letter} · {t.selfDirection === 'LY_TAM' ? 'Ly tâm' : 'Hướng tâm'} — {t.reason}</li>)}</ul></div>}
        </div>
      </div>
      </Fold>
      <Fold id="khi-hoa-ngay-binh-hoanh" title={`Đối chiếu Bình Hoành với các cung có đường Phi Hóa nối với ${name(selected.palace.palaceIndex)}`}
        info={`${identicalOf(selected).length}/${selected.pairs.length} cặp đạt ★`}>
        <div className="mt-1 overflow-x-auto"><table className="w-full text-xs">
          <thead><tr className="text-left">{['Vế trái', 'Vế phải', 'Đồng tượng', `${name(selected.palace.palaceIndex)} thiếu`, 'Vế phải thiếu', 'Kết quả', 'Đường nối']
            .map((h) => <th key={h} className="p-1">{h}</th>)}</tr></thead>
          <tbody>{selected.pairs.map((p) => <tr key={p.partner} className="border-t border-white/5 align-top">
            <td className="p-1">{name(p.left.palaceIndex)} = <span className="font-mono">{formulaText(p.left.terms)}</span></td>
            <td className="p-1">{name(p.partner)} = <span className="font-mono">{formulaText(p.right.terms)}</span></td>
            <td className="p-1">{p.comparison.commonText || '—'}</td>
            <td className="p-1">{p.comparison.missingLeftText || '—'}</td>
            <td className="p-1">{p.comparison.missingRightText || '—'}</td>
            <td className={`p-1 ${verdict(p).ok ? 'text-emerald-300' : 'opacity-70'}`}>{verdict(p).text}</td>
            <td className="p-1 opacity-70">{p.link}</td>
          </tr>)}</tbody>
        </table></div>
        <p className="text-[11px] opacity-60">Tam tượng nhất vật: đơn tượng không thành vật, song tượng thành vật đối, tam tượng định cát hung; đơn tượng đồng tổ bất đồng cung (A–D, B–C) cũng là song tượng. Đồng nhất là điều kiện đối chiếu cấu trúc trong phần mềm, không tự kết luận mọi điều kiện Bình Hoành cổ truyền đã thỏa; “thiếu” là so với vế đối chiếu, không phải giá trị âm.</p>
      </Fold>
      <Fold id="khi-hoa-ngay-12-cung" title={`Khí của 12 cung ${includeDaily ? 'trong ngày này' : 'trong tháng'}`}>
        <div className="mt-1 grid grid-cols-2 gap-1 text-xs sm:grid-cols-3 lg:grid-cols-6">{selected.palaces.map((p) => <Fragment key={p.palaceIndex}>
          <div className={`rounded border p-1 ${p.palaceIndex === selected.palace.palaceIndex ? 'border-amber-300' : 'border-white/10'}`}>
            <div className="font-semibold">{name(p.palaceIndex)}</div><Chips events={[...p.terms, ...p.selfHoa]} /></div></Fragment>)}</div>
      </Fold>
    </div>}
    </div>
    </Fold>
  </section>;
}
