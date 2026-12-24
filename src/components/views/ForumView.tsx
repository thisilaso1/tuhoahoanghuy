import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MessagesSquare, Pin, PinOff, Search, Pencil, Trash2, ArrowLeft, Plus, MessageCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { RichHtml, RichTextEditor, richHtmlToText } from '../common/RichText';
import { Avatar } from '../common/Avatar';
import {
  addForumComment, createForumPost, deleteForumComment, deleteForumPost, getForumThread, listForumPosts, pageCount,
  pageNumbers, timeAgo, updateForumComment, updateForumPost, type ForumAuthor, type ForumComment, type ForumPage,
  type ForumThread,
} from '../../api/forum';

const PAGE_SIZE = 20;
const postFromUrl = () => new URLSearchParams(window.location.search).get('bai');
const hasText = (html: string) => richHtmlToText(html).length > 0;

function showPost(id: string | null) {
  const url = id ? `/dien-dan?bai=${encodeURIComponent(id)}` : '/dien-dan';
  if (window.location.pathname + window.location.search !== url) window.history.pushState({}, '', url);
}

function Byline({ author, createdAt, editedAt }: { author: ForumAuthor; createdAt: string; editedAt: string | null }) {
  return <div className="flex min-w-0 items-center gap-2 text-xs text-stone-400">
    <Avatar name={author.name} url={author.avatarUrl} size={28} />
    <span className="truncate font-semibold text-amber-100">{author.name}</span>
    {author.role === 'admin' && <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">QUẢN TRỊ</span>}
    <span aria-hidden="true">·</span>
    <time dateTime={createdAt} title={new Date(createdAt).toLocaleString('vi-VN')}>{timeAgo(createdAt)}</time>
    {editedAt && <span className="italic">(đã sửa)</span>}
  </div>;
}

function PostEditor({ initialTitle = '', initialHtml = '', resetKey, submitLabel, onSubmit, onCancel }: {
  initialTitle?: string; initialHtml?: string; resetKey: string; submitLabel: string;
  onSubmit: (title: string, html: string) => Promise<void>; onCancel: () => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [html, setHtml] = useState(initialHtml);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return setError('Nhập tiêu đề.');
    if (!hasText(html)) return setError('Nhập nội dung bài viết.');
    setBusy(true);
    setError('');
    try { await onSubmit(title.trim(), html); } catch (reason) { setError((reason as Error).message); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="space-y-3 rounded-2xl border border-amber-900/40 bg-slate-900/80 p-4">
    <label className="block text-sm">
      <span className="mb-1 block text-amber-200">Tiêu đề</span>
      <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required
        className="w-full rounded border border-white/20 bg-slate-950 px-3 py-2 text-stone-100" placeholder="Bạn muốn bàn về điều gì?" />
    </label>
    <div className="text-sm">
      <span className="mb-1 block text-amber-200">Nội dung</span>
      <RichTextEditor initialHtml={initialHtml} resetKey={resetKey} onChange={setHtml} label="Nội dung bài viết"
        placeholder="Viết nội dung, có thể dán từ Word / Google Docs…" />
    </div>
    {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    <div className="flex gap-2">
      <button type="submit" disabled={busy} className="rounded-lg bg-amber-600 px-4 py-1.5 text-sm font-semibold text-slate-950 hover:bg-amber-500 disabled:opacity-60">
        {busy ? 'Đang lưu…' : submitLabel}
      </button>
      <button type="button" onClick={onCancel} className="rounded-lg border border-white/20 px-4 py-1.5 text-sm text-stone-300 hover:bg-white/5">Hủy</button>
    </div>
  </form>;
}

function CommentItem({ comment, onChanged, onDeleted }: {
  comment: ForumComment; onChanged: (comment: ForumComment) => void; onDeleted: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [html, setHtml] = useState(comment.contentHtml);
  const [error, setError] = useState('');
  async function save() {
    if (!hasText(html)) return setError('Bình luận không được trống.');
    try { onChanged(await updateForumComment(comment.id, html)); setEditing(false); setError(''); } catch (reason) { setError((reason as Error).message); }
  }
  async function remove() {
    if (!window.confirm('Xóa bình luận này?')) return;
    try { await deleteForumComment(comment.id); onDeleted(comment.id); } catch (reason) { setError((reason as Error).message); }
  }
  return <li className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
    <div className="flex items-start justify-between gap-2">
      <Byline author={comment.author} createdAt={comment.createdAt} editedAt={comment.editedAt} />
      <div className="flex shrink-0 gap-1">
        {comment.canEdit && !editing && <button type="button" onClick={() => setEditing(true)} title="Sửa bình luận" aria-label="Sửa bình luận"
          className="rounded p-1 text-stone-400 hover:bg-white/10 hover:text-amber-200"><Pencil size={14} /></button>}
        {comment.canDelete && <button type="button" onClick={remove} title="Xóa bình luận" aria-label="Xóa bình luận"
          className="rounded p-1 text-stone-400 hover:bg-white/10 hover:text-rose-300"><Trash2 size={14} /></button>}
      </div>
    </div>
    {editing ? <div className="mt-2 space-y-2 text-sm">
      <RichTextEditor initialHtml={comment.contentHtml} resetKey={'c-' + comment.id} onChange={setHtml} label="Sửa bình luận" />
      <div className="flex gap-2">
        <button type="button" onClick={save} className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-slate-950">Lưu</button>
        <button type="button" onClick={() => { setEditing(false); setHtml(comment.contentHtml); }} className="rounded border border-white/20 px-3 py-1 text-xs">Hủy</button>
      </div>
    </div> : <RichHtml html={comment.contentHtml} className="mt-2 text-sm text-stone-200" />}
    {error && <p role="alert" className="mt-1 text-xs text-rose-300">{error}</p>}
  </li>;
}

function ThreadView({ id, signedIn, onBack, onLogin }: { id: string; signedIn: boolean; onBack: () => void; onLogin: () => void }) {
  const [thread, setThread] = useState<ForumThread | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [reply, setReply] = useState('');
  const [replyKey, setReplyKey] = useState(0);
  const [replyError, setReplyError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let live = true;
    setThread(null);
    setError('');
    getForumThread(id).then((data) => { if (live) setThread(data); }).catch((reason) => { if (live) setError(reason.message); });
    return () => { live = false; };
  }, [id, signedIn]);

  if (error) return <div className="space-y-3"><BackButton onBack={onBack} /><p role="alert" className="text-rose-300">{error}</p></div>;
  if (!thread) return <p className="text-sm text-stone-400">Đang tải bài viết…</p>;

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!thread || !hasText(reply)) return setReplyError('Nhập nội dung bình luận.');
    setSending(true);
    setReplyError('');
    try {
      const comment = await addForumComment(thread.id, reply);
      setThread({ ...thread, comments: [...thread.comments, comment], commentCount: thread.commentCount + 1 });
      setReply('');
      setReplyKey((key) => key + 1);
    } catch (reason) { setReplyError((reason as Error).message); } finally { setSending(false); }
  }
  async function togglePin() {
    if (!thread) return;
    try { setThread({ ...thread, ...await updateForumPost(thread.id, { pinned: !thread.pinned }) }); } catch (reason) { setError((reason as Error).message); }
  }
  async function remove() {
    if (!thread || !window.confirm('Xóa bài viết này cùng toàn bộ bình luận?')) return;
    try { await deleteForumPost(thread.id); onBack(); } catch (reason) { setError((reason as Error).message); }
  }

  return <article className="space-y-5">
    <BackButton onBack={onBack} />
    {editing ? <PostEditor initialTitle={thread.title} initialHtml={thread.contentHtml} resetKey={'edit-' + thread.id} submitLabel="Lưu thay đổi"
      onCancel={() => setEditing(false)}
      onSubmit={async (title, html) => { setThread({ ...thread, ...await updateForumPost(thread.id, { title, contentHtml: html }) }); setEditing(false); }} />
      : <div className="rounded-2xl border border-amber-900/30 bg-slate-900/80 p-5 shadow-xl">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <h1 className="font-serif text-2xl font-bold text-amber-100">
            {thread.pinned && <Pin size={18} className="mr-2 inline text-amber-400" aria-label="Đã ghim" />}{thread.title}
          </h1>
          <div className="flex gap-1">
            {thread.canPin && <button type="button" onClick={togglePin} className="flex items-center gap-1 rounded border border-amber-900/50 px-2 py-1 text-xs text-amber-200 hover:bg-white/5">
              {thread.pinned ? <><PinOff size={13} /> Bỏ ghim</> : <><Pin size={13} /> Ghim</>}</button>}
            {thread.canEdit && <button type="button" onClick={() => setEditing(true)} className="flex items-center gap-1 rounded border border-white/20 px-2 py-1 text-xs hover:bg-white/5"><Pencil size={13} /> Sửa</button>}
            {thread.canDelete && <button type="button" onClick={remove} className="flex items-center gap-1 rounded border border-rose-900/60 px-2 py-1 text-xs text-rose-300 hover:bg-rose-950/40"><Trash2 size={13} /> Xóa</button>}
          </div>
        </div>
        <Byline author={thread.author} createdAt={thread.createdAt} editedAt={thread.editedAt} />
        <RichHtml html={thread.contentHtml} className="mt-4 text-stone-100" />
      </div>}

    <section aria-labelledby="forum-comments" className="space-y-3">
      <h2 id="forum-comments" className="font-serif text-lg font-bold text-amber-200">Bình luận ({thread.comments.length})</h2>
      {thread.comments.length === 0 && <p className="text-sm text-stone-400">Chưa có bình luận nào.</p>}
      <ul className="space-y-2">
        {thread.comments.map((comment) => <CommentItem key={comment.id} comment={comment}
          onChanged={(next) => setThread({ ...thread, comments: thread.comments.map((c) => c.id === next.id ? next : c) })}
          onDeleted={(gone) => setThread({ ...thread, comments: thread.comments.filter((c) => c.id !== gone), commentCount: thread.commentCount - 1 })} />)}
      </ul>
      {signedIn ? <form onSubmit={sendReply} className="space-y-2 text-sm">
        <RichTextEditor initialHtml="" resetKey={'reply-' + replyKey} onChange={setReply} label="Viết bình luận" placeholder="Viết bình luận…" />
        {replyError && <p role="alert" className="text-xs text-rose-300">{replyError}</p>}
        <button type="submit" disabled={sending} className="rounded-lg bg-amber-600 px-4 py-1.5 font-semibold text-slate-950 hover:bg-amber-500 disabled:opacity-60">
          {sending ? 'Đang gửi…' : 'Gửi bình luận'}</button>
      </form> : <p className="text-sm text-stone-400">
        <button type="button" onClick={onLogin} className="font-semibold text-amber-300 underline">Đăng nhập</button> để bình luận.
      </p>}
    </section>
  </article>;
}

const BackButton = ({ onBack }: { onBack: () => void }) =>
  <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm text-amber-300 hover:text-amber-200"><ArrowLeft size={15} /> Danh sách bài</button>;

export function ForumView() {
  const { authenticatedUser, navigateTo } = useApp();
  const signedIn = Boolean(authenticatedUser);
  const [openId, setOpenId] = useState<string | null>(postFromUrl);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ForumPage | null>(null);
  const [error, setError] = useState('');
  const [composing, setComposing] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const onPop = () => setOpenId(postFromUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (openId) return;
    let live = true;
    setError('');
    listForumPosts({ q: search, page, pageSize: PAGE_SIZE })
      .then((result) => { if (live) setData(result); })
      .catch((reason) => { if (live) setError(reason.message); });
    return () => { live = false; };
  }, [search, page, openId, reload, signedIn]);

  const open = useCallback((id: string | null) => { showPost(id); setOpenId(id); window.scrollTo({ top: 0 }); }, []);
  const pages = data ? pageCount(data.total, data.pageSize) : 1;

  return <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
    <header className="mb-6 flex flex-col gap-3 border-b border-amber-900/30 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400"><MessagesSquare size={18} /></span>
          <h1 className="font-serif text-2xl font-bold text-amber-100 sm:text-3xl">Diễn Đàn</h1>
        </div>
        <p className="mt-1 text-xs text-stone-400 sm:text-sm">Trao đổi, hỏi đáp về Tử Vi, Tứ Hóa, Kinh Dịch cùng cộng đồng Hoài Nguyệt Các.</p>
      </div>
      {!openId && !composing && <button type="button"
        onClick={() => (signedIn ? setComposing(true) : navigateTo('/dang-nhap'))}
        className="flex items-center gap-1 self-start rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-semibold text-slate-950 hover:bg-amber-500 sm:self-auto">
        <Plus size={15} /> {signedIn ? 'Viết bài mới' : 'Đăng nhập để viết bài'}
      </button>}
    </header>

    {openId ? <ThreadView id={openId} signedIn={signedIn} onBack={() => { open(null); setReload((n) => n + 1); }} onLogin={() => navigateTo('/dang-nhap')} />
      : <div className="space-y-4">
        {composing && <PostEditor resetKey="new" submitLabel="Đăng bài" onCancel={() => setComposing(false)}
          onSubmit={async (title, html) => { const post = await createForumPost(title, html); setComposing(false); open(post.id); }} />}

        <form role="search" className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(query.trim()); }}>
          <label className="relative flex-1">
            <span className="sr-only">Tìm bài viết</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100}
              placeholder="Tìm theo tiêu đề hoặc nội dung (gõ không dấu cũng được)"
              className="w-full rounded-lg border border-white/15 bg-slate-950 py-2 pl-9 pr-3 text-sm text-stone-100" />
          </label>
          <button type="submit" className="rounded-lg border border-amber-900/50 px-4 text-sm text-amber-200 hover:bg-white/5">Tìm</button>
        </form>
        {search && <p className="text-xs text-stone-400">
          {data ? `${data.total} bài khớp “${search}”.` : 'Đang tìm…'}{' '}
          <button type="button" className="text-amber-300 underline" onClick={() => { setQuery(''); setSearch(''); setPage(1); }}>Bỏ lọc</button>
        </p>}

        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        {!data && !error && <p className="text-sm text-stone-400">Đang tải…</p>}
        {data && data.items.length === 0 && <p className="rounded-xl border border-slate-800 p-6 text-center text-sm text-stone-400">
          {search ? 'Không tìm thấy bài nào.' : 'Chưa có bài viết nào. Hãy mở đầu cuộc trò chuyện!'}</p>}

        <ul className="space-y-2">
          {data?.items.map((post) => <li key={post.id}>
            <button type="button" onClick={() => open(post.id)}
              className={`block w-full rounded-xl border p-4 text-left transition hover:border-amber-600/60 ${post.pinned ? 'border-amber-700/60 bg-amber-950/20' : 'border-slate-800 bg-slate-900/70'}`}>
              <div className="mb-1 flex items-start justify-between gap-3">
                <h2 className="font-serif text-lg font-semibold text-amber-100">
                  {post.pinned && <Pin size={14} className="mr-1.5 inline text-amber-400" aria-label="Đã ghim" />}{post.title}
                </h2>
                <span className="flex shrink-0 items-center gap-1 text-xs text-stone-400" title="Số bình luận">
                  <MessageCircle size={13} /> {post.commentCount}
                </span>
              </div>
              <p className="mb-2 line-clamp-2 text-sm text-stone-300">{post.excerpt}</p>
              <Byline author={post.author} createdAt={post.createdAt} editedAt={post.editedAt} />
            </button>
          </li>)}
        </ul>

        {pages > 1 && <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-center gap-1 pt-2">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded px-2 py-1 text-sm text-amber-200 disabled:opacity-40">‹ Trước</button>
          {pageNumbers(page, pages).map((n, index) => n === 0
            ? <span key={'gap' + index} className="px-1 text-stone-500">…</span>
            : <button key={n} type="button" onClick={() => setPage(n)} aria-current={n === page ? 'page' : undefined}
              className={`min-w-8 rounded px-2 py-1 text-sm ${n === page ? 'bg-amber-600 font-semibold text-slate-950' : 'text-amber-200 hover:bg-white/10'}`}>{n}</button>)}
          <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded px-2 py-1 text-sm text-amber-200 disabled:opacity-40">Sau ›</button>
        </nav>}
      </div>}
  </div>;
}
