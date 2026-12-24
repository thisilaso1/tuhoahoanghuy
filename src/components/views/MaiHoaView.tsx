import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { createCasting, deleteCasting, getCasting, listCastings, type CastingRecordSummary } from '../../api/kinhDich';
import {
  calculateMaiHoa, defaultCastingDateTime, parseDigitBoxes, RULE_NOTES, splitPastedDigits, validateMaiHoaInput,
  type BirthCalendarType, type MaiHoaCalculation, type MaiHoaProfile,
} from '../../domain/maiHoa';
import { HexagramFigure } from '../maiHoa/HexagramFigure';
import { LucHaoLegend, LucHaoTable } from '../maiHoa/LucHaoTable';

const EMPTY_DIGITS = ['', '', '', '', '', ''];
const field = 'w-full rounded-lg border border-white/15 bg-slate-900/70 px-3 py-2 text-sm text-stone-100 focus:border-amber-400/60 focus:outline-none';
const pad = (n: number) => String(n).padStart(2, '0');
/** 'YYYY-MM-DDTHH:mm:ss' → 'DD/MM/YYYY HH:mm:ss'. */
const showLocal = (value: string) => `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)} ${value.slice(11, 19)}`;
const showDate = (value: string) => (value ? `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}` : '');

interface Shown { profile: MaiHoaProfile; result: MaiHoaCalculation; savedId?: string; fromHistory?: boolean }

export function MaiHoaView() {
  const { authenticatedUser, navigateTo } = useApp();
  const initial = defaultCastingDateTime();
  const [personName, setPersonName] = useState('');
  const [birth, setBirth] = useState({ day: '', month: '', year: '' });
  const [birthType, setBirthType] = useState<BirthCalendarType>('solar');
  const [birthLeap, setBirthLeap] = useState(false);
  const [castDate, setCastDate] = useState(initial.date);
  const [castTime, setCastTime] = useState(initial.time);
  const [digits, setDigits] = useState<string[]>(EMPTY_DIGITS);
  const [question, setQuestion] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const [history, setHistory] = useState<CastingRecordSummary[]>([]);
  const [search, setSearch] = useState('');
  const [historyMessage, setHistoryMessage] = useState('');
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  const resultRef = useRef<HTMLDivElement | null>(null);

  // Gợi ý họ tên / ngày sinh từ hồ sơ tài khoản (người dùng vẫn sửa được).
  useEffect(() => {
    if (!authenticatedUser) return;
    setPersonName((current) => current || authenticatedUser.name || '');
    if (authenticatedUser.birthDate) {
      const [year, month, day] = authenticatedUser.birthDate.split('-');
      setBirth((current) => (current.year ? current : { day: String(Number(day)), month: String(Number(month)), year }));
      if (authenticatedUser.calendar) setBirthType(authenticatedUser.calendar);
      setBirthLeap(authenticatedUser.isLeapMonth === true);
    }
  }, [authenticatedUser]);

  const loadHistory = useCallback(async (q: string) => {
    try { setHistory(await listCastings(q)); setHistoryMessage(''); }
    catch (error) { setHistoryMessage(error instanceof Error ? error.message : 'Không tải được lịch sử.'); }
  }, []);
  useEffect(() => { if (authenticatedUser) void loadHistory(''); else setHistory([]); }, [authenticatedUser, loadHistory]);

  const setDigit = (index: number, raw: string) => {
    const value = raw.replace(/\D/g, '').slice(-1);
    setDigits((current) => current.map((d, i) => (i === index ? value : d)));
    if (value && index < 5) boxes.current[index + 1]?.focus();
  };
  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text');
    if (text.replace(/\s/g, '').length <= 1) return; // một ký tự: để ô tự xử lý
    event.preventDefault();
    const split = splitPastedDigits(text);
    if ('error' in split) { setErrors([split.error]); return; }
    setDigits(split.boxes);
    setErrors([]);
    boxes.current[5]?.focus();
  };
  const onKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) boxes.current[index - 1]?.focus();
    if (event.key === 'ArrowLeft' && index > 0) boxes.current[index - 1]?.focus();
    if (event.key === 'ArrowRight' && index < 5) boxes.current[index + 1]?.focus();
  };

  const buildBirthDate = (): string | { error: string } => {
    const { day, month, year } = birth;
    if (!day && !month && !year) return '';
    if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return { error: 'Ngày sinh cần đủ ngày, tháng và năm (4 chữ số).' };
    return `${year}-${pad(Number(month))}-${pad(Number(day))}`;
  };

  const submit = async () => {
    setNotice('');
    const parsed = parseDigitBoxes(digits);
    const birthDate = buildBirthDate();
    const problems: string[] = [];
    if ('error' in parsed) problems.push(parsed.error);
    if (typeof birthDate !== 'string') problems.push(birthDate.error);
    const castingLocalDateTime = `${castDate}T${castTime.length === 5 ? castTime + ':00' : castTime}`;
    const profile: MaiHoaProfile = {
      personName: personName.trim(), birthDate: typeof birthDate === 'string' ? birthDate : '', birthCalendarType: birthType,
      birthIsLeapMonth: birthType === 'lunar' && birthLeap, question: question.trim(),
    };
    const numbers = 'numbers' in parsed ? parsed.numbers : [];
    if (!problems.length) problems.push(...validateMaiHoaInput({ ...profile, numbers, castingLocalDateTime }));
    setErrors(problems);
    if (problems.length) return;

    const local = calculateMaiHoa({ numbers, castingLocalDateTime });
    setShown({ profile, result: local });
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    if (!authenticatedUser) {
      setNotice('Quẻ chỉ hiển thị tạm thời, không lưu. Đăng nhập để lưu lịch sử gieo quẻ.');
      return;
    }
    setBusy(true);
    try {
      const saved = await createCasting({ ...profile, numbers, castingLocalDateTime });
      setShown({ profile, result: saved.calculationSnapshot, savedId: saved.id });
      setNotice('Đã lưu vào lịch sử gieo quẻ.');
      void loadHistory(search);
    } catch (error) {
      setNotice(error instanceof Error ? `${error.message} Quẻ vẫn hiển thị nhưng chưa được lưu.` : 'Chưa lưu được quẻ.');
    } finally { setBusy(false); }
  };

  const reset = () => {
    const now = defaultCastingDateTime();
    setPersonName(''); setBirth({ day: '', month: '', year: '' }); setBirthType('solar'); setBirthLeap(false);
    setCastDate(now.date); setCastTime(now.time); setDigits(EMPTY_DIGITS); setQuestion(''); setErrors([]); setNotice(''); setShown(null);
    boxes.current[0]?.focus();
  };

  const openRecord = async (id: string) => {
    try {
      const record = await getCasting(id);
      setShown({
        profile: { personName: record.personName, birthDate: record.birthDate, birthCalendarType: record.birthCalendarType, birthIsLeapMonth: record.birthIsLeapMonth, question: record.question },
        result: record.calculationSnapshot, savedId: record.id, fromHistory: true,
      });
      setNotice('');
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (error) { setHistoryMessage(error instanceof Error ? error.message : 'Không mở được bản ghi.'); }
  };
  const removeRecord = async (item: CastingRecordSummary) => {
    if (!window.confirm(`Xóa quẻ ngày ${showLocal(item.castingLocalDateTime)}${item.question ? ` (“${item.question.slice(0, 60)}”)` : ''} khỏi lịch sử? Không thể hoàn tác.`)) return;
    try {
      await deleteCasting(item.id);
      setHistory((current) => current.filter((x) => x.id !== item.id));
      if (shown?.savedId === item.id) setShown(null);
      setHistoryMessage('Đã xóa bản ghi.');
    } catch (error) { setHistoryMessage(error instanceof Error ? error.message : 'Không xóa được bản ghi.'); }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <header>
        <h1 className="font-serif text-2xl text-amber-100">Kinh Dịch – Gieo quẻ Mai Hoa</h1>
        <p className="mt-1 text-sm text-stone-400">
          Sáu số quyết định quẻ chủ, quẻ hỗ, quẻ biến; ngày giờ xem dùng để an lịch pháp, Lục Thú, Nhật thần, Nguyệt lệnh và thần sát.
          Họ tên, ngày sinh và câu hỏi chỉ là ngữ cảnh, không cộng vào phép tính.
        </p>
      </header>

      <form className="grid gap-4 rounded-2xl border border-amber-900/30 bg-slate-900/40 p-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <label className="text-sm">Họ và tên
          <input className={`${field} mt-1`} value={personName} maxLength={120} onChange={(e) => setPersonName(e.target.value)} autoComplete="name" />
        </label>
        <fieldset className="text-sm">
          <legend>Ngày tháng năm sinh</legend>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <input className={`${field} w-16`} inputMode="numeric" placeholder="Ngày" aria-label="Ngày sinh" maxLength={2} value={birth.day} onChange={(e) => setBirth({ ...birth, day: e.target.value.replace(/\D/g, '') })} />
            <input className={`${field} w-16`} inputMode="numeric" placeholder="Tháng" aria-label="Tháng sinh" maxLength={2} value={birth.month} onChange={(e) => setBirth({ ...birth, month: e.target.value.replace(/\D/g, '') })} />
            <input className={`${field} w-24`} inputMode="numeric" placeholder="Năm" aria-label="Năm sinh" maxLength={4} value={birth.year} onChange={(e) => setBirth({ ...birth, year: e.target.value.replace(/\D/g, '') })} />
            <select className={`${field} w-auto`} aria-label="Loại lịch ngày sinh" value={birthType} onChange={(e) => { setBirthType(e.target.value as BirthCalendarType); if (e.target.value === 'solar') setBirthLeap(false); }}>
              <option value="solar">Dương lịch</option>
              <option value="lunar">Âm lịch</option>
            </select>
            {birthType === 'lunar' && (
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={birthLeap} onChange={(e) => setBirthLeap(e.target.checked)} /> Tháng nhuận</label>
            )}
          </div>
        </fieldset>
        <label className="text-sm">Ngày xem
          <input type="date" className={`${field} mt-1`} value={castDate} onChange={(e) => setCastDate(e.target.value)} required />
        </label>
        <label className="text-sm">Giờ xem (giờ lập quẻ, không phải giờ sinh)
          <input type="time" step={1} className={`${field} mt-1`} value={castTime} onChange={(e) => setCastTime(e.target.value)} required />
        </label>
        <fieldset className="text-sm md:col-span-2">
          <legend>Sáu số gieo quẻ (mỗi ô một chữ số 0–9, theo thứ tự trái → phải; có thể dán cả chuỗi 6 số)</legend>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {digits.map((digit, index) => (
              <span key={index} className="flex items-center gap-2">
                {index === 3 && <span className="text-stone-500" aria-hidden="true">|</span>}
                <input
                  ref={(el) => { boxes.current[index] = el; }}
                  className="h-12 w-12 rounded-lg border border-white/20 bg-slate-950 text-center text-xl font-semibold text-amber-100 focus:border-amber-400 focus:outline-none"
                  inputMode="numeric" pattern="[0-9]" maxLength={1} aria-label={`Số thứ ${index + 1}`} value={digit}
                  onChange={(e) => setDigit(index, e.target.value)} onPaste={onPaste} onKeyDown={(e) => onKeyDown(index, e)} onFocus={(e) => e.target.select()}
                />
              </span>
            ))}
          </div>
          <p className="mt-1 text-xs text-stone-500">Ba số đầu lập Thượng quái, ba số sau lập Hạ quái, tổng sáu số chia 6 lấy hào động.</p>
        </fieldset>
        <label className="text-sm md:col-span-2">Việc cần xem
          <textarea className={`${field} mt-1 min-h-20`} maxLength={2000} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ví dụ: công việc, tình cảm, tài chính, gia đạo…" />
        </label>
        {errors.length > 0 && (
          <ul role="alert" className="list-inside list-disc rounded-lg border border-red-500/40 bg-red-950/40 p-3 text-sm text-red-200 md:col-span-2">
            {errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <button type="submit" disabled={busy} className="rounded-lg bg-amber-300 px-5 py-2 font-semibold text-slate-950 hover:bg-amber-200 disabled:opacity-60">Gieo quẻ</button>
          <button type="button" onClick={reset} className="rounded-lg border border-white/20 px-5 py-2 text-sm hover:border-amber-400/60">Làm mới</button>
        </div>
      </form>

      {notice && <p role="status" className="text-sm text-amber-200">{notice}</p>}

      <div ref={resultRef}>{shown && <CastingResultView shown={shown} />}</div>

      <section className="space-y-3 rounded-2xl border border-white/10 p-4">
        <h2 className="font-serif text-lg text-amber-100">Lịch sử gieo quẻ</h2>
        {!authenticatedUser ? (
          <p className="text-sm text-stone-400">
            Khách chưa đăng nhập chỉ xem kết quả tức thì, hệ thống không lưu.{' '}
            <button type="button" className="text-amber-300 underline" onClick={() => navigateTo('/dang-nhap')}>Đăng nhập</button> để lưu và xem lại lịch sử.
          </p>
        ) : (
          <>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void loadHistory(search); }} role="search">
              <input className={field} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo họ tên hoặc câu hỏi" aria-label="Tìm lịch sử gieo quẻ" />
              <button type="submit" className="rounded-lg border border-white/20 px-4 text-sm">Tìm</button>
            </form>
            {historyMessage && <p role="status" className="text-sm text-stone-300">{historyMessage}</p>}
            {history.length === 0 ? <p className="text-sm text-stone-500">Chưa có quẻ nào.</p> : (
              <ul className="divide-y divide-white/5">
                {history.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="text-stone-200">
                        <span className="text-stone-400">{showLocal(item.castingLocalDateTime)}</span> · {item.mainHexagramName} → {item.changedHexagramName} · hào {item.movingLine} động
                      </p>
                      <p className="truncate text-xs text-stone-500">{item.personName || 'Không tên'}{item.question ? ` — ${item.question}` : ''}</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" className="rounded border border-white/20 px-3 py-1 text-xs hover:border-amber-400/60" onClick={() => void openRecord(item.id)}>Xem lại</button>
                      <button type="button" className="rounded border border-red-400/40 px-3 py-1 text-xs text-red-200 hover:border-red-400" onClick={() => void removeRecord(item)}>Xóa</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function CastingResultView({ shown }: { shown: Shown }) {
  const { profile, result } = shown;
  const c = result.calendar;
  const cc = (x: { stem: string; branch: string }) => `${x.stem} ${x.branch}`;
  return (
    <div className="space-y-5">
      {shown.fromHistory && <p className="text-xs text-stone-400">Đang xem lại bản tính gốc đã lưu (ruleVersion {result.ruleVersion}).</p>}
      <section className="grid gap-x-6 gap-y-1 rounded-2xl border border-amber-900/30 bg-slate-900/40 p-4 text-sm sm:grid-cols-2" aria-label="Thông tin lập quẻ">
        <p><span className="text-stone-400">Họ tên:</span> {profile.personName || '—'}</p>
        <p><span className="text-stone-400">Ngày sinh:</span> {profile.birthDate ? `${showDate(profile.birthDate)} (${profile.birthCalendarType === 'lunar' ? `âm lịch${profile.birthIsLeapMonth ? ', tháng nhuận' : ''}` : 'dương lịch'})` : '—'}</p>
        <p className="sm:col-span-2"><span className="text-stone-400">Việc cần xem:</span> {profile.question || '—'}</p>
        <p><span className="text-stone-400">Giờ lập quẻ:</span> {showLocal(c.castingLocalDateTime)} (UTC+7)</p>
        <p><span className="text-stone-400">Âm lịch:</span> {pad(c.lunar.day)}/{pad(c.lunar.month)}{c.lunar.isLeap ? ' (nhuận)' : ''}/{c.lunar.year} · năm {cc(c.lunarYear)}</p>
        <p className="sm:col-span-2"><span className="text-stone-400">Can Chi:</span> giờ {cc(c.hour)} · ngày {cc(c.day)} · tháng {cc(c.month)} · năm {cc(c.year)}</p>
        <p><span className="text-stone-400">Tiết khí:</span> {c.solarTerm.name} (từ {showLocal(c.solarTerm.startLocal)})</p>
        <p><span className="text-stone-400">Nhật thần:</span> {c.dayGod.branch} – {c.dayGod.element} · <span className="text-stone-400">Nguyệt lệnh:</span> {c.monthCommander.branch} – {c.monthCommander.element}</p>
        <p><span className="text-stone-400">Tuần Không:</span> {c.voidBranches.join('/')} · <span className="text-stone-400">{result.sixLines.quaiThan.label}</span></p>
        <p><span className="text-stone-400">Phương pháp:</span> {result.methodLabel} · số: <span className="font-mono tracking-widest">{result.inputNumbers.join(' ')}</span></p>
        <p><span className="text-stone-400">Phép tính:</span> {result.sums.upper} → Thượng {result.main.upper} · {result.sums.lower} → Hạ {result.main.lower} · tổng {result.sums.total} → hào {result.movingLine} động</p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <HexagramFigure title="Quẻ chủ" hexagram={result.main} movingLine={result.movingLine} />
        <HexagramFigure title="Quẻ hỗ" hexagram={result.mutual} />
        <HexagramFigure title="Quẻ biến" hexagram={result.changed} movingLine={result.movingLine} />
      </div>

      <LucHaoTable result={result} />
      <LucHaoLegend result={result} />
      <details className="text-xs text-stone-500">
        <summary className="cursor-pointer">Quy ước tính ({result.ruleVersion})</summary>
        <ul className="mt-2 list-inside list-disc space-y-1">{RULE_NOTES.map((n) => <li key={n}>{n}</li>)}</ul>
      </details>
    </div>
  );
}
