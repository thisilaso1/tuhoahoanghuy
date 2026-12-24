import { useEffect, useRef } from 'react';
import DOMPurify from 'dompurify';

// Formatting kept from the editor and from text pasted out of Word / Google Docs / web pages (the server cleans it again).
const ALLOWED_TAGS = ['p', 'br', 'div', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'h2', 'h3', 'h4', 'blockquote',
  'ul', 'ol', 'li', 'hr', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'sub', 'sup'];
const ALLOWED_ATTR = ['href', 'target', 'rel', 'colspan', 'rowspan'];
export const cleanRichHtml = (html: string) => DOMPurify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR });
export const richHtmlToText = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = cleanRichHtml(html);
  return (box.innerText || box.textContent || '').trim();
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\n/g, '<br>');

const TOOLS: { label: string; title: string; run: () => void }[] = [
  { label: 'B', title: 'In đậm (Ctrl+B)', run: () => document.execCommand('bold') },
  { label: 'I', title: 'In nghiêng (Ctrl+I)', run: () => document.execCommand('italic') },
  { label: 'U', title: 'Gạch chân (Ctrl+U)', run: () => document.execCommand('underline') },
  { label: 'H2', title: 'Tiêu đề lớn', run: () => document.execCommand('formatBlock', false, 'h2') },
  { label: 'H3', title: 'Tiêu đề nhỏ', run: () => document.execCommand('formatBlock', false, 'h3') },
  { label: '¶', title: 'Đoạn văn thường', run: () => document.execCommand('formatBlock', false, 'p') },
  { label: '• Danh sách', title: 'Danh sách chấm', run: () => document.execCommand('insertUnorderedList') },
  { label: '1. Danh sách', title: 'Danh sách số', run: () => document.execCommand('insertOrderedList') },
  { label: '❝', title: 'Trích dẫn', run: () => document.execCommand('formatBlock', false, 'blockquote') },
  { label: 'Tô', title: 'Tô nổi bật đoạn đã chọn', run: () => {
    const selected = window.getSelection()?.toString() ?? '';
    if (selected) document.execCommand('insertHTML', false, `<mark>${escapeHtml(selected)}</mark>`);
  } },
  { label: '—', title: 'Đường kẻ ngang', run: () => document.execCommand('insertHorizontalRule') },
  { label: 'Xóa định dạng', title: 'Bỏ định dạng đoạn đã chọn', run: () => { document.execCommand('removeFormat'); document.execCommand('formatBlock', false, 'p'); } },
];

/** Soạn luận đoán có định dạng: thanh công cụ + dán từ Word/Google Docs giữ tiêu đề, đậm, nghiêng, danh sách. */
export function RichTextEditor({ initialHtml, resetKey, onChange, label, placeholder }: {
  initialHtml: string; resetKey: string; onChange: (html: string) => void; label: string; placeholder?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Load content only when the edited item changes, so typing never resets the caret.
  useEffect(() => { if (ref.current) ref.current.innerHTML = cleanRichHtml(initialHtml); }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const emit = () => onChange(ref.current?.innerHTML ?? '');
  return <div className="rich-editor rounded border border-white/20">
    <div className="rich-editor-toolbar flex flex-wrap gap-1 border-b border-white/15 p-1" role="toolbar" aria-label="Định dạng">
      {TOOLS.map((tool) => <button key={tool.label} type="button" title={tool.title} aria-label={tool.title}
        className="rounded px-2 py-0.5 text-xs hover:bg-white/10"
        onMouseDown={(event) => { event.preventDefault(); tool.run(); emit(); }}>{tool.label}</button>)}
    </div>
    <div ref={ref} className="rich-content rich-editor-area min-h-40 p-2 outline-none" contentEditable suppressContentEditableWarning
      role="textbox" aria-multiline="true" aria-label={label} data-placeholder={placeholder}
      onInput={emit} onBlur={emit}
      onPaste={(event) => {
        const html = event.clipboardData.getData('text/html');
        if (!html) return;
        event.preventDefault();
        document.execCommand('insertHTML', false, cleanRichHtml(html));
        emit();
      }} />
  </div>;
}

/** Hiển thị luận đoán có định dạng (đã làm sạch). */
export function RichHtml({ html, className = '' }: { html: string; className?: string }) {
  return <div className={`rich-content ${className}`} dangerouslySetInnerHTML={{ __html: cleanRichHtml(html) }} />;
}
