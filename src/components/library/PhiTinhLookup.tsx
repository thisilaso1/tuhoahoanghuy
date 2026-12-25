import React, { useEffect, useState } from 'react';
import { Search, ArrowRight, BookOpen, RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { bookUrl, libraryGet, LibraryOptions, LibraryPage } from '../../api/library';

const emptyOptions: LibraryOptions = { sourcePalaces: [], transformations: [], targetPalaces: [], sources: [], books: [], canReadBooks: false };
const fieldClass = 'w-full rounded-xl border border-amber-900/40 bg-slate-950 px-3 py-2.5 text-sm text-stone-200 focus:border-amber-500 focus:outline-none';

export const PhiTinhLookup: React.FC = () => {
  const { authenticatedUser, navigateTo } = useApp();
  const openBook = (id: string, page?: number) => { navigateTo('/doc-sach'); window.history.replaceState({}, '', bookUrl(id, page)); };
  const [options, setOptions] = useState(emptyOptions);
  const [mode, setMode] = useState<'meanings' | 'passages'>('meanings');
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<LibraryPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    libraryGet<LibraryOptions>('options', controller.signal).then((data) => {
      setOptions(data);
      if (!data.canReadBooks) setMode('meanings');
    }).catch((e) => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [authenticatedUser?.id, authenticatedUser?.role, revision]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setResult(null);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: q.trim(), page: String(page), ...filters });
      libraryGet<LibraryPage>(`${mode}?${params}`, controller.signal)
        .then(setResult)
        .catch((e) => { if (!controller.signal.aborted) setError(e.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [q, filters, page, mode, authenticatedUser?.id, authenticatedUser?.role, revision]);
  const filter = (key: string, value: string) => { setFilters((old) => ({ ...old, [key]: value })); setPage(1); };
  const select = (label: string, key: string, values: { value: string; label: string }[]) => (
    <label className="space-y-1.5 text-xs text-stone-400">
      <span>{label}</span>
      <select aria-label={label} className={fieldClass} value={filters[key] ?? ''} onChange={(e) => filter(key, e.target.value)}>
        <option value="">Tất cả</option>
        {values.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
      </select>
    </label>
  );
  const labels = (values: string[]) => values.map((value) => ({ value, label: value }));
  return (
    <section className="mb-10 rounded-2xl border border-amber-900/40 bg-slate-900/80 p-4 sm:p-6" aria-labelledby="phi-tinh-title">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="phi-tinh-title" className="flex items-center gap-2 font-serif text-xl font-bold text-amber-200"><BookOpen size={20} />Tra cứu phi tinh</h2>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-stone-400">Tìm từng tượng ý theo cung phát hóa, loại hóa và cung nhận. Đọc kèm điều kiện và nguồn để đối chiếu khi luận giải.</p>
        </div>
        {options.canReadBooks && <div className="flex flex-wrap gap-1 rounded-xl border border-slate-700 p-1" aria-label="Loại tư liệu">
          {([['meanings', 'Tượng ý phi hóa'], ['passages', 'Giáo trình cá nhân']] as const).map(([value, label]) => (
            <button key={value} onClick={() => { setMode(value); setFilters({}); setPage(1); }} aria-pressed={mode === value}
              className={`rounded-lg px-3 py-2 text-xs ${mode === value ? 'bg-amber-500/20 text-amber-200' : 'text-stone-400 hover:text-amber-100'}`}>{label}</button>
          ))}
        </div>}
      </div>
      <label className="relative mb-4 block">
        <span className="sr-only">Tìm trong thư liệu</span>
        <Search size={16} className="absolute left-3 top-3 text-stone-500" />
        <input className={`${fieldClass} pl-10`} value={q} maxLength={200} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Nhập từ khóa, có dấu hoặc không dấu…" />
      </label>
      <div className={`grid gap-3 ${mode === 'meanings' ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2'}`}>
        {mode === 'meanings' ? <>
          {select('Cung phát hóa', 'sourcePalace', labels(options.sourcePalaces))}
          {select('Loại hóa', 'transformation', labels(options.transformations))}
          {select('Cung nhận', 'targetPalace', labels(options.targetPalaces))}
          {select('Nguồn tham khảo', 'sourceUrl', options.sources.map((s) => ({ value: s.id, label: s.title })))}
        </> : select('Giáo trình', 'sourceId', options.books.map((s) => ({ value: s.id, label: s.title })))}
      </div>
      {mode === 'passages' && options.books.length > 0 && <div className="mt-3 flex flex-wrap gap-2">
        {options.books.map((b) => <button key={b.id} onClick={() => openBook(b.id)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/50 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 hover:bg-amber-500/20">
          <BookOpen size={14} />Đọc thành sách: {b.title}</button>)}
      </div>}
      <div className="my-4 flex items-center justify-between gap-2 text-xs text-stone-400">
        <span role="status" aria-live="polite">{loading ? 'Đang tìm thư liệu…' : result ? `${result.total} kết quả` : ''}</span>
        <button onClick={() => { setQ(''); setFilters({}); setPage(1); }} className="px-2 py-1 text-amber-300 hover:text-amber-100">Xóa bộ lọc</button>
      </div>
      {error && <div role="alert" className="rounded-xl border border-red-900/40 p-4 text-sm text-red-200">{error}<button onClick={() => setRevision((r) => r + 1)} className="ml-3 inline-flex items-center gap-1 text-amber-200"><RefreshCw size={12} />Thử lại</button></div>}
      {!loading && !error && result?.total === 0 && <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-stone-400">Chưa có tư liệu phù hợp. Thử đổi từ khóa hoặc bớt bộ lọc.</p>}
      <div className="space-y-3" aria-busy={loading}>
        {result?.items.map((item) => <article key={item.id} className="rounded-xl border border-slate-700/70 bg-slate-950/50 p-4">
          {mode === 'meanings' ? <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-amber-200">
            <span>{item.sourcePalace}</span><span className="rounded bg-amber-500/10 px-2 py-0.5">Hóa {item.transformation}</span><ArrowRight size={13} /><span>{item.sourcePalace === item.targetPalace ? `Tự hóa tại ${item.targetPalace}` : item.targetPalace}</span>
          </h3> : <div className="mb-2 text-xs text-amber-300">{item.headingContext?.join(' › ') || 'Trích giáo trình'}</div>}
          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-stone-200">{item.text}</p>
          {item.conditions && <p className="mt-2 text-xs leading-relaxed text-amber-200/80">Điều kiện: {item.conditions}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-800 pt-2 text-[11px] text-stone-500">
            {item.sourceUrl?.startsWith('http') ? <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-amber-300/80 underline underline-offset-2">{item.sourceTitle}</a> : <span>{item.sourceTitle}</span>}
            {item.pdfPage != null && <span>Trang PDF {item.pdfPage}{item.printedPage != null ? ` · Trang in ${item.printedPage}` : ''}</span>}
            {mode === 'passages' && item.pdfPage != null && item.sourceId && <button onClick={() => openBook(item.sourceId!, item.pdfPage)} className="text-amber-300 underline underline-offset-2">Mở trang này trong sách</button>}
            {item.contentType === 'paraphrased_summary' && <span>Tóm tắt chọn lọc</span>}
          </div>
        </article>)}
      </div>
      {result && result.total > result.pageSize && <nav className="mt-5 flex items-center justify-between text-xs" aria-label="Phân trang thư liệu">
        <button disabled={loading || page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-700 px-3 py-2 text-amber-200 disabled:opacity-30">Trang trước</button>
        <span className="text-stone-400">{page} / {Math.ceil(result.total / result.pageSize)}</span>
        <button disabled={loading || page * result.pageSize >= result.total} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-700 px-3 py-2 text-amber-200 disabled:opacity-30">Trang sau</button>
      </nav>}
      <p className="mt-4 text-[11px] leading-relaxed text-stone-500">Thư liệu đang được bổ sung. Một số nguồn mới có phần tóm tắt; mỗi kết quả là một ý riêng, cần đọc trong ngữ cảnh nguồn.</p>
    </section>
  );
};
