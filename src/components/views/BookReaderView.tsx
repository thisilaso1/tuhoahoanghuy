import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, List, Minus, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { bookUrl, libraryGet, type BookPage, type BookToc } from '../../api/library';

const lastPageKey = (id: string) => `hoai_nguyet_book_page:${id}`;
const FONT_KEY = 'hoai_nguyet_book_font';
const readParams = () => {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id') ?? '';
  const page = Number(params.get('trang') ?? localStorage.getItem(lastPageKey(id)) ?? 1);
  return { id, page: Number.isInteger(page) && page > 0 ? page : 1 };
};

/** Đọc giáo trình cá nhân như một cuốn sách: từng trang, mục lục, nhớ trang đang đọc (chỉ quản trị viên). */
export const BookReaderView: React.FC = () => {
  const { navigateTo, authenticatedUser } = useApp();
  const [{ id, page }, setLocation] = useState(readParams);
  const [data, setData] = useState<BookPage | null>(null);
  const [toc, setToc] = useState<BookToc | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [showToc, setShowToc] = useState(false);
  const [fontSize, setFontSize] = useState(() => Number(localStorage.getItem(FONT_KEY)) || 18);
  const [jump, setJump] = useState('');
  const pageCount = data?.source.pageCount ?? toc?.source.pageCount ?? null;

  const go = (next: number) => {
    if (next < 1 || (pageCount && next > pageCount)) return;
    window.history.replaceState({}, '', bookUrl(id, next));
    setLocation({ id, page: next });
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const onPop = () => setLocation(readParams());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    libraryGet<BookToc>(`book/toc?${new URLSearchParams({ sourceId: id })}`, controller.signal).then(setToc).catch(() => {});
    return () => controller.abort();
  }, [id, authenticatedUser?.id]);
  useEffect(() => {
    if (!id) { setLoading(false); setError('Chưa chọn giáo trình.'); return; }
    const controller = new AbortController();
    setLoading(true); setError('');
    libraryGet<BookPage>(`book?${new URLSearchParams({ sourceId: id, pdfPage: String(page) })}`, controller.signal)
      .then((d) => { setData(d); localStorage.setItem(lastPageKey(id), String(page)); })
      .catch((e) => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, page, authenticatedUser?.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') go(page + 1);
      if (e.key === 'ArrowLeft') go(page - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => { localStorage.setItem(FONT_KEY, String(fontSize)); }, [fontSize]);

  // Chương hiện tại: tiêu đề gần nhất từ trang này trở về trước.
  const chapter = useMemo(() => [...(toc?.items ?? [])].reverse().find((h) => h.pdfPage <= page)?.text ?? '', [toc, page]);
  const nav = (
    <div className="flex items-center justify-between gap-2 text-xs">
      <button onClick={() => go(page - 1)} disabled={page <= 1 || loading} className="book-btn inline-flex items-center gap-1 disabled:opacity-30"><ChevronLeft size={14} />Trang trước</button>
      <form onSubmit={(e) => { e.preventDefault(); go(Number(jump)); setJump(''); }} className="flex items-center gap-1">
        <span className="book-muted">Trang</span>
        <input aria-label="Đến trang" inputMode="numeric" value={jump} onChange={(e) => setJump(e.target.value.replace(/\D/g, ''))} placeholder={String(page)}
          className="book-input w-14 text-center" />
        <span className="book-muted">/ {pageCount ?? '…'}</span>
      </form>
      <button onClick={() => go(page + 1)} disabled={(pageCount != null && page >= pageCount) || loading} className="book-btn inline-flex items-center gap-1 disabled:opacity-30">Trang sau<ChevronRight size={14} /></button>
    </div>
  );

  return (
    <div className="book-reader mx-auto max-w-6xl px-3 py-6 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <button onClick={() => navigateTo('/thu-cac')} className="book-btn inline-flex items-center gap-1 text-xs"><ArrowLeft size={14} />Thư Các</button>
        <h1 className="book-title flex-1 text-center font-serif text-lg font-bold sm:text-2xl">{data?.source.title ?? toc?.source.title ?? 'Giáo trình cá nhân'}</h1>
        <div className="flex items-center gap-1">
          <button onClick={() => setFontSize((f) => Math.max(14, f - 1))} className="book-btn" aria-label="Chữ nhỏ hơn"><Minus size={14} /></button>
          <span className="book-muted w-8 text-center text-xs">{fontSize}</span>
          <button onClick={() => setFontSize((f) => Math.min(26, f + 1))} className="book-btn" aria-label="Chữ lớn hơn"><Plus size={14} /></button>
          <button onClick={() => setShowToc((v) => !v)} className="book-btn inline-flex items-center gap-1 text-xs lg:hidden" aria-expanded={showToc}><List size={14} />Mục lục</button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className={`${showToc ? 'block' : 'hidden'} lg:block`} aria-label="Mục lục">
          <div className="book-toc max-h-[75vh] overflow-y-auto rounded-xl p-3 lg:sticky lg:top-20">
            <h2 className="book-title mb-2 text-sm font-semibold">Mục lục</h2>
            {!toc && <p className="book-muted text-xs">Đang tải…</p>}
            <ol className="space-y-0.5 text-xs">{toc?.items.map((h, i) => (
              <li key={i}><button onClick={() => { go(h.pdfPage); setShowToc(false); }}
                className={`w-full rounded px-2 py-1 text-left ${h.text === chapter ? 'book-toc-active' : 'book-toc-item'}`}>
                <span>{h.text}</span><span className="book-muted ml-1">· {h.printedPage ?? h.pdfPage}</span></button></li>))}</ol>
          </div>
        </aside>
        <main>
          <div className="mb-3">{nav}</div>
          <article className="book-page min-h-[60vh] rounded-xl px-5 py-6 sm:px-10 sm:py-10" style={{ fontSize }} aria-busy={loading}>
            {chapter && <div className="book-muted mb-4 text-[0.65em] uppercase tracking-widest">{chapter}</div>}
            {error ? <p role="alert" className="text-[0.8em]">{error}</p>
              : loading && !data ? <p className="book-muted text-[0.8em]">Đang mở trang…</p>
              : data && !data.items.length ? <p className="book-muted text-[0.8em] italic">Trang này không có chữ (có thể là hình hoặc trang trống).</p>
              : data?.items.map((item) => item.kind === 'heading'
                ? <h2 key={item.id} className="book-heading mb-3 mt-6 font-serif text-[1.25em] font-bold first:mt-0">{item.text}</h2>
                : item.bulletMarker
                  ? <p key={item.id} className="mb-2 flex gap-2 pl-4 font-serif leading-[1.75]"><span className="book-muted">{item.bulletMarker}</span><span>{item.text}</span></p>
                  : <p key={item.id} className="mb-3 font-serif leading-[1.8] [text-align:justify]">{item.text}</p>)}
            {data && <div className="book-muted mt-8 text-center text-[0.65em]">— Trang PDF {data.pdfPage}{data.printedPage != null ? ` · trang in ${data.printedPage}` : ''} —</div>}
          </article>
          <div className="mt-3">{nav}</div>
          <p className="book-muted mt-2 text-center text-[11px]">Dùng phím ← → để lật trang. Trang đang đọc được nhớ trên máy này.</p>
        </main>
      </div>
    </div>
  );
};
