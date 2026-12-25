import { completeBirthDateSegment, formatBirthDateInput, parseBirthDateInput } from '../../domain/birthDateInput';
import React, { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, Clock3, Sparkles } from 'lucide-react';
import { BirthInput, Gender, NatalChart } from '../../domain/types';

interface ActiveChartFormProps {
  chart: NatalChart;
  onSubmit: (input: BirthInput, lunarMonth: number) => void | Promise<unknown>;
  /** Tháng Nguyệt hạn (âm lịch) đang xem; An sao sẽ an lại Tứ Hóa theo tháng chọn ở đây. */
  lunarMonth?: number;
}

function chartToInput(chart: NatalChart): BirthInput {
  return {
    name: chart.name,
    date: chart.solarDate,
    time: chart.time,
    gender: chart.gender,
    calendar: 'solar',
    isLeapMonth: false,
    forecastYear: chart.forecastYear,
    notes: chart.notes ?? '',
  };
}

export const ActiveChartForm: React.FC<ActiveChartFormProps> = ({ chart, onSubmit, lunarMonth = 1 }) => {
  const [form, setForm] = useState<BirthInput>(() => chartToInput(chart));
  const [month, setMonth] = useState(lunarMonth);
  useEffect(() => { setMonth(lunarMonth); }, [lunarMonth]);
  const [birthDateText, setBirthDateText] = useState(() => formatBirthDateInput(chart.solarDate));
  const birthDate = parseBirthDateInput(birthDateText, form.calendar);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { setForm(chartToInput(chart)); setBirthDateText(formatBirthDateInput(chart.solarDate)); setError(''); }, [chart.id]);
  useEffect(() => {
    setForm((current) => ({ ...current, forecastYear: chart.forecastYear }));
  }, [chart.forecastYear]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!birthDate) {
      setError('Vui lòng nhập ngày sinh hợp lệ theo DD-MM-YYYY.');
      return;
    }
    try { setSubmitting(true); await onSubmit({ ...form, date: birthDate }, month); setError(''); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể lập lá số. Vui lòng kiểm tra lại thông tin.'); }
    finally { setSubmitting(false); }
  };

  return <section className="chart-active-form-panel" aria-labelledby="chart-active-form-title">
    <div className="chart-active-form-heading">
      <span className="chart-active-form-mark"><Sparkles size={17} /></span>
      <div><span className="chart-section-kicker">HOÀI NGUYỆT CÁC · LẬP MỆNH BÀN</span><h2 id="chart-active-form-title">An Sao Lá Số</h2><p>Thông tin đang hiển thị đã được điền sẵn; chỉnh sửa ngày giờ sinh, năm xem hoặc tháng xem rồi An sao để an lại Tứ Hóa năm/tháng đó.</p><small>Đang xem {chart.forecastYear} ({chart.forecastCanChi.stem} {chart.forecastCanChi.branch}) · Nạp âm {chart.napAm}</small></div>
    </div>
    <form className="chart-active-form" onSubmit={submit}>
      <label className="chart-active-field chart-active-name"><span>Họ và tên</span><input required autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="chart-active-field"><span><CalendarDays size={12} />Ngày sinh dương lịch</span><input aria-label="Ngày sinh dương lịch" required type="text" inputMode="numeric" placeholder="DD-MM-YYYY" value={birthDateText} onChange={(event) => setBirthDateText(completeBirthDateSegment(event.currentTarget, event.nativeEvent as InputEvent))} onBlur={() => { if (birthDate) setBirthDateText(formatBirthDateInput(birthDate)); }} /></label>
      <label className="chart-active-field"><span><Clock3 size={12} />Giờ sinh</span><input aria-label="Giờ sinh" required type="time" value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })} /></label>
      <label className="chart-active-field"><span>Giới tính</span><select value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value as Gender })}><option value="Nam">Nam</option><option value="Nữ">Nữ</option></select></label>
      <label className="chart-active-field chart-active-year"><span>Năm xem</span><input aria-label="Năm xem" required type="number" min="1900" max="2100" value={form.forecastYear} onChange={(event) => setForm({ ...form, forecastYear: Number(event.target.value) })} /></label>
      <label className="chart-active-field chart-active-year"><span>Tháng xem (âm)</span><select aria-label="Tháng Nguyệt hạn (âm lịch)" value={month} onChange={(event) => setMonth(Number(event.target.value))}>
        {Array.from({ length: 12 }, (_, index) => index + 1).map((m) => <option key={m} value={m}>Tháng {m}</option>)}
      </select></label>
      <button className="chart-active-submit" type="submit" disabled={submitting}><Sparkles size={14} /><span>{submitting ? 'Đang an sao…' : 'An Sao Lá Số'}</span><ArrowRight size={15} /></button>
      {error && <p className="chart-active-error" role="alert">{error}</p>}
    </form>
  </section>;
};
