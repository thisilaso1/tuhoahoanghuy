import { LimitNumberInput } from '../chart/LimitNumberInput';
import { KhamThienLimitLookup } from '../chart/KhamThienLimitLookup';
import { PalaceScoreBoard } from '../chart/PalaceScoreBoard';
import { BinhHoanhPanel } from '../chart/BinhHoanhPanel';
import { ChartPredictionsPanel } from '../chart/ChartPredictionsPanel';
import { KhiHoaNhatHanPanel } from '../chart/KhiHoaNhatHanPanel';
import type { NhatHanOverlay } from '../chart/nhatHanOverlay';
import { calculateAnnualLimitState, getLeapLunarMonth, type MonthlyLimitMethod } from '../../domain/annualLimits';
import React, { useState, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { NatalChart12, ChartLayerVisibility, ChartTheme } from '../chart/NatalChart12';
import { ActiveChartForm } from '../chart/ActiveChartForm';
import { SinglePalaceQiTabs } from '../chart/SinglePalaceQiTabs';
import { SelectedPalacesQiTabs } from '../chart/SelectedPalacesQiTabs';
import { QiFlowGraph } from '../chart/QiFlowGraph';
import { PalaceInspector } from '../chart/PalaceInspector';
import { DEFAULT_PHI_HOA_VISIBILITY, NamPhaiLayoutMode, NamPhaiRelationOptions, PhiHoaFilterPanel, PhiHoaVisibility } from '../chart/PhiHoaFilterPanel';
import { getFontEmbedCSS, toPng } from 'html-to-image';
import { calculateAllFlyingTransformations, TuHoaSchool } from '../../domain/tuHoaEngine';
import { getMonthCanChi } from '../../domain/lunarCalendar';
import { lunarToday } from '../../domain/lunarToday';
import { collectLayeredTransformations } from '../../domain/dailyLimits';
import { AgeMatchMode, PalaceAgeOptions } from '../../domain/palaceAge';
import type { LuuNienMethod } from '../../domain/dynamicPalaces';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Printer,
  Sparkles,
  Layers,
  ArrowRight,
  RotateCcw,
  Palette,
} from 'lucide-react';

export const MenhBanView: React.FC = () => {
  const {
    activeChart,
    createChart,
    updateForecastYear,
    focusedPalaceIndex,
    setFocusedPalaceIndex,
    sendMessageToThienCo,
    navigateTo,
    settings,
    updateSettings,
  } = useApp();

  const [layers, setLayers] = useState<ChartLayerVisibility>(() => ({
    showBirthYear: true,
    showAnnual: true,
    showDynamicPalaces: (() => {
      try { return localStorage.getItem('hoai_nguyet_show_dynamic_palaces') !== '0'; } catch { return true; }
    })(),
  }));
  const luuNienMethod: LuuNienMethod = settings.luuNienMethod ?? 'tieu_han';
  const changeLuuNienMethod = (method: LuuNienMethod) => {
    updateSettings({ luuNienMethod: method });
  };
  const [selectedPhiPalaceIndices, setSelectedPhiPalaceIndices] = useState<number[]>([]);
  const [nhatHanOverlay, setNhatHanOverlay] = useState<NhatHanOverlay | null>(null);
  // Bật/tắt đường phi khí Nhật hạn trên lá số (nút trên lá số và trong Tiện ích lá số); nhớ trên máy.
  const [showNhatHan, setShowNhatHanState] = useState(() => { try { return localStorage.getItem('hoai_nguyet_nhat_han_on_chart') !== '0'; } catch { return true; } });
  const setShowNhatHan = (on: boolean) => { setShowNhatHanState(on); try { localStorage.setItem('hoai_nguyet_nhat_han_on_chart', on ? '1' : '0'); } catch { /* ignore */ } };
  const [selectedLunarMonth, setSelectedLunarMonth] = useState(() => {
    const today = lunarToday(); // năm xem là năm âm: tháng 1 dương trước Tết vẫn thuộc năm âm cũ
    return activeChart.forecastYear === today.lYear ? today.lMonth : 1;
  });
  const [monthlyMethod, setMonthlyMethod] = useState<MonthlyLimitMethod>('tieu_han');
  const [leapMonthYear, setLeapMonthYear] = useState<number>();
  const [showDefaultPhiHoa, setShowDefaultPhiHoa] = useState(true);
  const [phiHoaVisibility, setPhiHoaVisibility] = useState<PhiHoaVisibility>(DEFAULT_PHI_HOA_VISIBILITY);
  const [palaceAgeOptions, setPalaceAgeOptions] = useState<PalaceAgeOptions>({
    enabled: false,
    mode: 'FULL_CAN_CHI',
    startYear: 1920,
    endYear: 2030,
    nearestToBirthYearOnly: false,
  });
  const [namPhaiRelationOptions, setNamPhaiRelationOptions] = useState<NamPhaiRelationOptions>(() => ({
    tamHop: true, xungChieu: true, giapCung: true, lines: true, highlight: true, laiNhan: true,
  }));
  const [namPhaiLayoutMode, setNamPhaiLayoutMode] = useState<NamPhaiLayoutMode>(() => {
    const value = sessionStorage.getItem('hoai_nguyet_nam_phai_layout');
    return value === 'compact' || value === 'wide' ? value : 'auto';
  });
  const setNamPhaiDensity = (value: NamPhaiLayoutMode) => {
    setNamPhaiLayoutMode(value);
    sessionStorage.setItem('hoai_nguyet_nam_phai_layout', value);
  };

  const updatePalaceAgeOptions = (patch: Partial<PalaceAgeOptions>) => {
    setPalaceAgeOptions((current) => ({ ...current, ...patch }));
  };

  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [chartTheme, setChartTheme] = useState<ChartTheme>(() => {
    const saved = localStorage.getItem('hoai_nguyet_chart_theme');
    return saved === 'parchment' || saved === 'night' ? saved : 'paper';
  });
  const [school, setSchool] = useState<TuHoaSchool>(() => settings.school);

  const changeChartTheme = (theme: ChartTheme) => {
    setChartTheme(theme);
    localStorage.setItem('hoai_nguyet_chart_theme', theme);
  };
  const changeSchool = (nextSchool: TuHoaSchool) => {
    setSchool(nextSchool);
    updateSettings({ school: nextSchool });
    localStorage.setItem('hoai_nguyet_tuhoa_school', nextSchool);
    setSelectedPhiPalaceIndices([]);
    setFocusedPalaceIndex(null);
  };

  const toggleLayer = (key: keyof ChartLayerVisibility) => {
    setLayers((prev) => {
      const nextValue = key === 'showDynamicPalaces' ? !(prev.showDynamicPalaces !== false) : !prev[key];
      if (key === 'showDynamicPalaces') {
        try { localStorage.setItem('hoai_nguyet_show_dynamic_palaces', nextValue ? '1' : '0'); } catch { /* ignore */ }
      }
      return { ...prev, [key]: nextValue };
    });
  };

  const togglePhiPalace = (index: number) => {
    setSelectedPhiPalaceIndices((current) => current.includes(index)
      ? current.filter((selected) => selected !== index)
      : [...current, index]);
    setFocusedPalaceIndex(focusedPalaceIndex === index ? null : index);
  };
  const handleSelectPalace = (index: number) => {
    if (school === 'nam_phai') setFocusedPalaceIndex(focusedPalaceIndex === index ? null : index);
    else togglePhiPalace(index);
  };

  const handleDownloadPng = async () => {
    if (!chartContainerRef.current) return;
    try {
      setIsExporting(true);
      await document.fonts.ready;
      // Tìm phần tử lá số thực (chart-export-frame) để render với kích thước cố định
      const chartEl = chartContainerRef.current.querySelector<HTMLElement>('.chart-export-frame') ?? chartContainerRef.current;
      const fontEmbedCSS = await getFontEmbedCSS(chartEl);
      // Include the full wide Nam Phái board; keep the existing compact export size for Khâm Thiên.
      const exportWidth = chartEl.classList.contains('chart-school-nam-phai') ? Math.max(1200, chartEl.scrollWidth) : 1200;
      const exportHeight = chartEl.classList.contains('chart-school-nam-phai') ? Math.max(1200, chartEl.scrollHeight) : 1200;
      const dataUrl = await toPng(chartEl, {
        pixelRatio: 2,
        cacheBust: true,
        fontEmbedCSS,
        width: exportWidth,
        height: exportHeight,
        style: {
          width: `${exportWidth}px`,
          height: `${exportHeight}px`,
        },
        backgroundColor: chartTheme === 'paper' ? '#fbfcfd' : chartTheme === 'parchment' ? '#efe4d0' : '#0a111c',
      });
      const link = document.createElement('a');
      link.download = `la-so-hoai-nguyet-${activeChart.name.toLowerCase().replace(/\s+/g, '-')}.png`;
      link.href = dataUrl;
      link.click();
    } catch (e) {
      console.error('Lỗi khi xuất PNG:', e);
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const khamThienLimits = school === 'kham_thien'
    ? calculateAnnualLimitState(activeChart, activeChart.forecastYear, selectedLunarMonth, monthlyMethod)
    : undefined;
  const leapMonth = khamThienLimits ? getLeapLunarMonth(activeChart.forecastYear) : undefined;
  const isLeapMonth = leapMonthYear === activeChart.forecastYear && leapMonth === selectedLunarMonth;
  const decadeIndex = (() => { try { return collectLayeredTransformations(activeChart, activeChart.forecastYear, selectedLunarMonth).decadePalaceIndex; } catch { return null; } })();
  const decadeStem = decadeIndex === null ? null : activeChart.palaces[decadeIndex]?.stem ?? null;
  const decadeName = decadeIndex === null ? '' : activeChart.palaces[decadeIndex]?.name ?? '';
  const changeLookupYear = (year: number) => {
    setLeapMonthYear(undefined);
    updateForecastYear(year);
  };

  const earliestForecastYear = Math.max(1800, activeChart.lunarDate.year);
  const quickYearStart = Math.max(earliestForecastYear, activeChart.forecastYear - 10);
  const quickYearEnd = Math.min(2199, activeChart.forecastYear + 10);
  const natalFlows = school === 'kham_thien' ? calculateAllFlyingTransformations(activeChart, school) : [];

  return (
    <div className="chart-workspace mx-auto max-w-7xl px-3 py-6 sm:px-6">
      <ActiveChartForm chart={activeChart} lunarMonth={selectedLunarMonth} onSubmit={async (input, month) => {
        await createChart(input, school);
        // An lại Tứ Hóa theo tháng đã chọn: đổi tháng Nguyệt hạn và bật lớp Phi Hóa Nguyệt hạn trên lá số.
        setSelectedLunarMonth(month);
        setLeapMonthYear(undefined);
        setLayers((prev) => ({ ...prev, showMonthlyPhiHoa: true }));
      }} />
      {/* Chart Workspace Toolbar */}
      <div className="chart-workspace-toolbar mb-4 flex flex-col gap-3 rounded-2xl p-3 shadow-xl backdrop-blur-md">
        {/* Action Buttons & Layer Controls */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => changeLookupYear(Math.max(earliestForecastYear, activeChart.forecastYear - 1))}
              disabled={activeChart.forecastYear <= earliestForecastYear}
              className="flex h-[34px] w-[28px] items-center justify-center rounded-lg border border-slate-700 bg-slate-900/80 text-stone-200 hover:bg-slate-800 disabled:opacity-40 transition"
              title="Lùi 1 năm xem hạn"
              aria-label="Lùi 1 năm xem hạn"
            >
              <ChevronLeft size={14} />
            </button>
            <LimitNumberInput key={activeChart.forecastYear} label="Năm xem" value={activeChart.forecastYear}
              min={earliestForecastYear} max={2199} onChange={changeLookupYear} />
            <button
              type="button"
              onClick={() => changeLookupYear(Math.min(2199, activeChart.forecastYear + 1))}
              disabled={activeChart.forecastYear >= 2199}
              className="flex h-[34px] w-[28px] items-center justify-center rounded-lg border border-slate-700 bg-slate-900/80 text-stone-200 hover:bg-slate-800 disabled:opacity-40 transition"
              title="Tăng 1 năm xem hạn"
              aria-label="Tăng 1 năm xem hạn"
            >
              <ChevronRight size={14} />
            </button>
          </div>
          <label className="chart-theme-picker chart-view-period-picker">
            <span>Chọn nhanh</span>
            <select aria-label="Chọn năm xem trong khoảng 10 năm trước hoặc sau" value={activeChart.forecastYear}
              onChange={(event) => changeLookupYear(Number(event.target.value))}>
              {Array.from({ length: quickYearEnd - quickYearStart + 1 }, (_, offset) => {
                const year = quickYearStart + offset;
                return <option key={year} value={year}>{year}</option>;
              })}
            </select>
          </label>
          {school === 'nam_phai' && <label className="chart-theme-picker chart-view-period-picker">
            <span>Tháng hạn</span>
            <select
              aria-label="Tháng hạn âm lịch"
              value={selectedLunarMonth}
              onChange={(event) => setSelectedLunarMonth(Number(event.target.value))}
            >
              {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
                <option key={month} value={month}>Tháng {month}</option>
              ))}
            </select>
          </label>}
          <div className="chart-theme-picker" role="group" aria-label="Màu nền lá số">
            <Palette size={14} />
            {([
              ['paper', 'Trắng'], ['parchment', 'Nâu giấy'], ['night', 'Xanh đêm'],
            ] as [ChartTheme, string][]).map(([theme, label]) => (
              <button key={theme} onClick={() => changeChartTheme(theme)} className={chartTheme === theme ? 'selected' : ''} aria-pressed={chartTheme === theme}>
                {label}
              </button>
            ))}
          </div>
          <label className={`chart-age-toggle ${palaceAgeOptions.enabled ? 'active' : ''}`}>
            <input
              type="checkbox"
              checked={palaceAgeOptions.enabled}
              onChange={(event) => updatePalaceAgeOptions({ enabled: event.target.checked })}
            />
            Hiển thị tuổi ứng cung
          </label>
          {palaceAgeOptions.enabled && (
            <div className="chart-age-options" aria-label="Cấu hình tuổi ứng cung">
              <label>
                <span>Đối chiếu</span>
                <select value={palaceAgeOptions.mode} onChange={(event) => updatePalaceAgeOptions({ mode: event.target.value as AgeMatchMode })}>
                  <option value="FULL_CAN_CHI">Can Chi trùng</option>
                  <option value="BRANCH_ONLY">Chỉ trùng Chi</option>
                </select>
              </label>
              <label>
                <span>Từ năm</span>
                <input type="number" value={palaceAgeOptions.startYear} onChange={(event) => updatePalaceAgeOptions({ startYear: Number(event.target.value) })} />
              </label>
              <label>
                <span>Đến năm</span>
                <input type="number" value={palaceAgeOptions.endYear} onChange={(event) => updatePalaceAgeOptions({ endYear: Number(event.target.value) })} />
              </label>
              <label className="chart-age-nearest">
                <input type="checkbox" checked={palaceAgeOptions.nearestToBirthYearOnly} onChange={(event) => updatePalaceAgeOptions({ nearestToBirthYearOnly: event.target.checked })} />
                Gần năm sinh nhất
              </label>
            </div>
          )}
          {/* Toggles */}
          <button
            onClick={() => toggleLayer('showBirthYear')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${layers.showBirthYear ? 'border-sky-400/50 bg-sky-950/40 text-sky-200' : 'border-slate-800 bg-slate-900 text-stone-500'}`}
            title="Bật/Tắt Sinh Niên Tứ Hóa, không thay đổi các cạnh Phi Hóa"
          >
            {layers.showBirthYear ? <Eye size={13} /> : <EyeOff size={13} />} Sinh Niên
          </button>
          <button
            onClick={() => toggleLayer('showAnnual')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${
              layers.showAnnual
                ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                : 'border-slate-800 bg-slate-900 text-stone-500'
            }`}
          >
            {layers.showAnnual ? <Eye size={13} /> : <EyeOff size={13} />} Sao Lưu · Tiểu Hạn
          </button>
          {school === 'nam_phai' && <button
            aria-label="Hiện cung Đại Vận / Lưu Niên"
            onClick={() => toggleLayer('showDynamicPalaces')}
            aria-pressed={layers.showDynamicPalaces !== false}
            title="Bật/Tắt nhãn cung chức năng Đại Vận (ĐV.*) và Lưu Niên (LN.*) ở chân mỗi cung"
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${
              layers.showDynamicPalaces !== false
                ? 'border-rose-400/50 bg-rose-950/40 text-rose-200'
                : 'border-slate-800 bg-slate-900 text-stone-500'
            }`}
          >
            {layers.showDynamicPalaces !== false ? <Eye size={13} /> : <EyeOff size={13} />} Cung ĐV / LN
          </button>}
          {school === 'nam_phai' && layers.showDynamicPalaces !== false && (
            <label className="chart-theme-picker chart-view-period-picker" title="Cách an cung LN.MỆNH">
              <span>An LN</span>
              <select
                aria-label="Phương pháp an cung Lưu Niên"
                value={luuNienMethod}
                onChange={(event) => changeLuuNienMethod(event.target.value as LuuNienMethod)}
              >
                <option value="tieu_han">Tiểu Hạn</option>
                <option value="thai_tue">Địa Chi năm</option>
              </select>
            </label>
          )}
          {school === 'kham_thien' && decadeStem && <button
            onClick={() => toggleLayer('showDecadePhiHoa')}
            aria-pressed={Boolean(layers.showDecadePhiHoa)}
            title={`Đánh dấu Tứ Hóa theo Can cung Đại vận ${decadeStem} (viền đôi)`}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${layers.showDecadePhiHoa ? 'border-sky-400/60 bg-sky-950/40 text-sky-200' : 'border-slate-800 bg-slate-900 text-stone-500'}`}
          >
            {layers.showDecadePhiHoa ? <Eye size={13} /> : <EyeOff size={13} />} Phi Hóa Đại vận · {decadeStem}
          </button>}
          {school === 'kham_thien' && <button
            onClick={() => toggleLayer('showAnnualPhiHoa')}
            aria-pressed={Boolean(layers.showAnnualPhiHoa)}
            title={`Đánh dấu Tứ Hóa theo Can năm xem ${activeChart.forecastCanChi.stem} ${activeChart.forecastCanChi.branch} (A Lộc · B Quyền · C Khoa · D Kỵ, viền gạch)`}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${layers.showAnnualPhiHoa ? 'border-amber-400/60 bg-amber-950/40 text-amber-200' : 'border-slate-800 bg-slate-900 text-stone-500'}`}
          >
            {layers.showAnnualPhiHoa ? <Eye size={13} /> : <EyeOff size={13} />} Phi Hóa Lưu niên · {activeChart.forecastCanChi.stem}
          </button>}
          {school === 'kham_thien' && <button
            onClick={() => toggleLayer('showMonthlyPhiHoa')}
            aria-pressed={Boolean(layers.showMonthlyPhiHoa)}
            disabled={isLeapMonth}
            title={isLeapMonth ? 'Chưa có quy tắc Can tháng nhuận' : `Đánh dấu Tứ Hóa theo Can tháng ${selectedLunarMonth} (viền chấm)`}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition disabled:opacity-40 ${layers.showMonthlyPhiHoa ? 'border-fuchsia-400/60 bg-fuchsia-950/40 text-fuchsia-200' : 'border-slate-800 bg-slate-900 text-stone-500'}`}
          >
            {layers.showMonthlyPhiHoa ? <Eye size={13} /> : <EyeOff size={13} />} Phi Hóa Nguyệt hạn · {getMonthCanChi(activeChart.forecastCanChi.stem, selectedLunarMonth).stem} (tháng {selectedLunarMonth})
          </button>}


          {/* Export PNG */}
          <button
            onClick={handleDownloadPng}
            disabled={isExporting}
            className="flex items-center gap-1 rounded-lg border border-stone-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-stone-200 hover:bg-slate-700 transition"
            title="Tải ảnh PNG độ nét cao"
          >
            <Download size={13} />
            <span>{isExporting ? 'Đang xuất...' : 'PNG'}</span>
          </button>

          {/* Print PDF */}
          <button
            onClick={handlePrint}
            className="flex items-center gap-1 rounded-lg border border-stone-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-stone-200 hover:bg-slate-700 transition"
            title="In hoặc lưu PDF"
          >
            <Printer size={13} />
            <span>PDF</span>
          </button>

          {/* Reset Focus */}
          {(focusedPalaceIndex !== null || selectedPhiPalaceIndices.length > 0) && (
            <button
              onClick={() => { setFocusedPalaceIndex(null); setSelectedPhiPalaceIndices([]); }}
              className="flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/30"
              title="Bỏ chọn cung và ẩn các đường Phi Hóa"
            >
              <RotateCcw size={13} />
              <span>Bỏ chọn cung ({selectedPhiPalaceIndices.length})</span>
            </button>
          )}
        </div>
      </div>

      <div className="chart-school-switch mb-3 print:hidden" role="group" aria-labelledby="chart-school-label">
        <span id="chart-school-label">Trường phái</span>
        <div className="chart-theme-picker chart-school-picker">
          <button type="button" onClick={() => changeSchool('kham_thien')} className={school === 'kham_thien' ? 'selected' : ''} aria-pressed={school === 'kham_thien'}>Khâm Thiên</button>
          <button type="button" onClick={() => changeSchool('nam_phai')} className={school === 'nam_phai' ? 'selected' : ''} aria-pressed={school === 'nam_phai'}>Nam Phái <small>V1</small></button>
        </div>
      </div>

      {khamThienLimits && <KhamThienLimitLookup chart={activeChart} limits={khamThienLimits}
        method={monthlyMethod} onMethodChange={setMonthlyMethod} leapMonth={leapMonth} isLeap={isLeapMonth}
        onYearChange={changeLookupYear} onMonthChange={(month, leap) => {
          setSelectedLunarMonth(month);
          setLeapMonthYear(leap ? activeChart.forecastYear : undefined);
        }} />}
      {khamThienLimits && <PalaceScoreBoard key={activeChart.id} chart={activeChart} />}
      {khamThienLimits && <BinhHoanhPanel key={'bh-' + activeChart.id} chart={activeChart} lunarYear={activeChart.forecastYear}
        lunarMonth={selectedLunarMonth} isLeap={isLeapMonth} monthlyMethod={monthlyMethod} onNhatHanOverlay={setNhatHanOverlay} />}
      {khamThienLimits && <KhiHoaNhatHanPanel key={'kh-' + activeChart.id} chart={activeChart} lunarYear={activeChart.forecastYear}
        lunarMonth={selectedLunarMonth} isLeap={isLeapMonth} monthlyMethod={monthlyMethod} onNhatHanOverlay={setNhatHanOverlay} />}

      {/* Give the birth chart the full row; palace details follow below it. */}
      <div className="chart-and-filter-layout">
        <div ref={chartContainerRef} className="w-full space-y-4">
          <NatalChart12
            chart={activeChart}
            focusedPalaceIndex={focusedPalaceIndex}
            selectedPhiPalaceIndices={selectedPhiPalaceIndices}
            palaceAgeOptions={palaceAgeOptions}
            selectedLunarMonth={selectedLunarMonth}
            khamThienLimits={khamThienLimits}
            isLeapLimitMonth={isLeapMonth}
            onSelectPalace={handleSelectPalace}
            onClearPalaceSelection={() => { setFocusedPalaceIndex(null); setSelectedPhiPalaceIndices([]); }}
            namPhaiRelationOptions={namPhaiRelationOptions}
            namPhaiLayoutMode={namPhaiLayoutMode}
            layers={layers}
            theme={chartTheme}
            school={school}
            phiHoaVisibility={phiHoaVisibility}
            showDefaultPhiHoa={showDefaultPhiHoa}
            nhatHanOverlay={khamThienLimits ? nhatHanOverlay : null}
            showNhatHan={showNhatHan}
            onToggleNhatHan={() => setShowNhatHan(!showNhatHan)}
            luuNienMethod={luuNienMethod}
          />
          {focusedPalaceIndex !== null && <PalaceInspector
            palace={activeChart.palaces[focusedPalaceIndex]}
            chart={activeChart}
            onClose={() => setFocusedPalaceIndex(null)}
            school={school}
            layers={layers}
            showLaiNhan={namPhaiRelationOptions.laiNhan}
            showDynamicPalaces={layers.showDynamicPalaces}
            luuNienMethod={luuNienMethod}
          />}
        </div>
        {school === 'nam_phai' && <PhiHoaFilterPanel
          visibility={phiHoaVisibility}
          onChange={setPhiHoaVisibility}
          school={school}
          birthStem={activeChart.birthCanChi.year.stem}
          selectedPalaceStems={[]}
          namPhaiRelationOptions={namPhaiRelationOptions}
          onNamPhaiRelationChange={setNamPhaiRelationOptions}
          namPhaiLayoutMode={namPhaiLayoutMode}
          onNamPhaiLayoutChange={setNamPhaiDensity}
        />}
        {school === 'kham_thien' && <PhiHoaFilterPanel visibility={phiHoaVisibility} onChange={setPhiHoaVisibility} showDefaultPhiHoa={showDefaultPhiHoa} onShowDefaultPhiHoaChange={setShowDefaultPhiHoa} school={school} birthStem={activeChart.birthCanChi.year.stem}
          annualStem={activeChart.forecastCanChi.stem} monthStem={isLeapMonth ? null : getMonthCanChi(activeChart.forecastCanChi.stem, selectedLunarMonth).stem}
          periodToggles={[
            ...(khamThienLimits ? [{ key: 'nhat-han', label: `Đường phi khí Nhật hạn${nhatHanOverlay ? ` · ${nhatHanOverlay.label}` : ''}`, checked: showNhatHan,
              hint: 'Kẻ từ cung Nhật hạn sang các cung nhận khí (chọn ngày ở bảng Nhật hạn di khí hoặc Khí hóa Nhật hạn)', onChange: (checked: boolean) => setShowNhatHan(checked) }] : []),
            ...(decadeStem ? [{ key: 'dv', label: `Phi Hóa Đại vận · Can ${decadeStem} (cung ${decadeName})`, checked: Boolean(layers.showDecadePhiHoa),
              hint: 'Đánh dấu A/B/C/D kèm ĐV (viền đôi) tại sao được hóa theo Can cung Đại vận', onChange: (checked: boolean) => setLayers((prev) => ({ ...prev, showDecadePhiHoa: checked })) }] : []),
            { key: 'ln', label: `Phi Hóa Lưu niên · Can ${activeChart.forecastCanChi.stem} (${activeChart.forecastYear})`, checked: Boolean(layers.showAnnualPhiHoa),
              hint: 'Đánh dấu A/B/C/D kèm LN (viền gạch) tại sao được hóa theo Can năm xem', onChange: (checked) => setLayers((prev) => ({ ...prev, showAnnualPhiHoa: checked })) },
            { key: 'nh', label: `Phi Hóa Nguyệt hạn · Can ${getMonthCanChi(activeChart.forecastCanChi.stem, selectedLunarMonth).stem} (tháng ${selectedLunarMonth})`, checked: Boolean(layers.showMonthlyPhiHoa), disabled: isLeapMonth,
              hint: isLeapMonth ? 'Chưa có quy tắc Can tháng nhuận' : 'Đánh dấu A/B/C/D kèm NH (viền chấm) tại sao được hóa theo Can tháng', onChange: (checked) => setLayers((prev) => ({ ...prev, showMonthlyPhiHoa: checked })) },
          ]}
          selectedPalaceStems={selectedPhiPalaceIndices.map((index) => ({ name: activeChart.palaces[index].name, stem: activeChart.palaces[index].stem }))} />}

        {/* One selected palace gets four focused Hóa views; multiple selections use the cycle graph. */}
        {school === 'kham_thien' && selectedPhiPalaceIndices.length === 1 && <SinglePalaceQiTabs palaceIndex={selectedPhiPalaceIndices[0]} transformations={natalFlows} visibility={phiHoaVisibility} />}
        {school === 'kham_thien' && selectedPhiPalaceIndices.length > 1 && <SelectedPalacesQiTabs transformations={natalFlows} palaceNames={activeChart.palaces.map((palace) => palace.name)} selectedPalaceIndices={selectedPhiPalaceIndices} visibility={phiHoaVisibility} />}
        {school === 'kham_thien' && <QiFlowGraph transformations={natalFlows} palaceNames={activeChart.palaces.map((palace) => palace.name)} palaces={activeChart.palaces} selectedPalaceIndices={selectedPhiPalaceIndices} visibility={phiHoaVisibility} onTogglePalace={togglePhiPalace} />}
      </div>

      <div className="mt-4"><ChartPredictionsPanel key={'lp-' + activeChart.id} chart={activeChart} school={school} /></div>

      {/* Bottom Quick Contextual Prompt Bar */}
      <div className="mt-6 rounded-2xl border border-amber-900/30 bg-slate-900/80 p-4 backdrop-blur-md">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-stone-300">
            <Sparkles size={16} className="text-amber-400" />
            <span>Đàm đạo cùng Thiên Cơ về mệnh bàn này:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                sendMessageToThienCo('Phân tích cung Mệnh và cung Thân của tôi');
                navigateTo('/thien-co');
              }}
              className="rounded-full border border-amber-900/40 bg-slate-800/80 px-3 py-1 text-xs text-amber-200 hover:border-amber-500 hover:bg-slate-700 transition"
            >
              Cung Mệnh & Thân
            </button>
            <button
              onClick={() => {
                sendMessageToThienCo('Phân tích cung Tài Bạch năm 2026');
                navigateTo('/thien-co');
              }}
              className="rounded-full border border-amber-900/40 bg-slate-800/80 px-3 py-1 text-xs text-amber-200 hover:border-amber-500 hover:bg-slate-700 transition"
            >
              Cung Tài Bạch 2026
            </button>
            <button
              onClick={() => {
                sendMessageToThienCo('Phân tích cung Quan Lộc và con đường sự nghiệp');
                navigateTo('/thien-co');
              }}
              className="rounded-full border border-amber-900/40 bg-slate-800/80 px-3 py-1 text-xs text-amber-200 hover:border-amber-500 hover:bg-slate-700 transition"
            >
              Cung Quan Lộc
            </button>
            <button
              onClick={() => navigateTo('/tu-hoa')}
              className="flex items-center gap-1 rounded-full bg-emerald-600/30 px-3 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/50 transition"
            >
              <Layers size={13} />
              <span>Chuyên sâu Tứ Hóa</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
