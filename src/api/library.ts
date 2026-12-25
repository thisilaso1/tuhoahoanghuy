export interface LibraryOptions {
  sourcePalaces: string[];
  transformations: string[];
  targetPalaces: string[];
  sources: { id: string; title: string }[];
  books: { id: string; title: string }[];
  canReadBooks: boolean;
}
export interface LibraryItem {
  id: string;
  text: string;
  sourceTitle: string;
  sourceUrl?: string;
  sourcePalace?: string;
  targetPalace?: string;
  transformation?: string;
  conditions?: string | null;
  contentType?: string;
  headingContext?: string[];
  sourceId?: string;
  pdfPage?: number;
  printedPage?: number | null;
}
export interface LibraryPage { items: LibraryItem[]; total: number; page: number; pageSize: number }
export async function libraryGet<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api/auth/library/${path}`, { signal, credentials: 'same-origin' });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message ?? 'Chưa tải được thư liệu. Vui lòng thử lại.');
  return data as T;
}

export interface BookSource { id: string; title: string; pageCount: number | null }
export interface BookPage { source: BookSource; pdfPage: number; printedPage: number | null;
  items: { id: string; kind: 'heading' | 'paragraph' | 'bullet' | string; text: string; bulletMarker: string | null }[] }
export interface BookToc { source: BookSource; items: { text: string; pdfPage: number; printedPage: number | null }[] }
export const bookUrl = (id: string, page?: number) => `/doc-sach?${new URLSearchParams({ id, ...(page ? { trang: String(page) } : {}) })}`;
