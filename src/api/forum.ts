// Diễn đàn Hoài Nguyệt Các and the account avatar. Reading the forum needs no account; writing does. Every call goes
// under /api/auth so the session cookie (Path=/api/auth) is sent and the server knows who may edit what.

export interface ForumAuthor {
  name: string;
  avatarUrl: string | null;
  role: 'admin' | 'user';
}

export interface ForumPost {
  id: string;
  title: string;
  excerpt: string;
  pinned: boolean;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  editedAt: string | null;
  author: ForumAuthor;
  canEdit: boolean;
  canDelete: boolean;
  canPin: boolean;
  /** Only when the post is opened. */
  contentHtml?: string;
}

export interface ForumComment {
  id: string;
  postId: string;
  contentHtml: string;
  createdAt: string;
  editedAt: string | null;
  author: ForumAuthor;
  canEdit: boolean;
  canDelete: boolean;
}

export interface ForumPage {
  items: ForumPost[];
  total: number;
  page: number;
  pageSize: number;
}

export type ForumThread = ForumPost & { contentHtml: string; comments: ForumComment[] };

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: init.body ? { 'Content-Type': 'application/json', ...(init.headers ?? {}) } : init.headers,
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(response.status === 401 ? 'Vui lòng đăng nhập.'
      : response.status === 404 ? 'Bài viết không còn tồn tại.'
      : response.status === 413 ? 'Ảnh quá lớn.'
      : data?.message ?? 'Không thực hiện được. Vui lòng thử lại.');
  }
  return data as T;
}

const BASE = '/api/auth/forum';

export function forumListUrl(query: { q?: string; page?: number; pageSize?: number } = {}) {
  const params = new URLSearchParams();
  const q = query.q?.trim();
  if (q) params.set('q', q);
  if (query.page && query.page > 1) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  const text = params.toString();
  return `${BASE}/posts${text ? '?' + text : ''}`;
}

export const listForumPosts = (query: { q?: string; page?: number; pageSize?: number } = {}) => call<ForumPage>(forumListUrl(query));
export const getForumThread = (id: string) => call<ForumThread>(`${BASE}/posts/${id}`);
export const createForumPost = (title: string, contentHtml: string) =>
  call<ForumThread>(`${BASE}/posts`, { method: 'POST', body: JSON.stringify({ title, contentHtml }) });
export const updateForumPost = (id: string, change: { title?: string; contentHtml?: string; pinned?: boolean }) =>
  call<ForumPost & { contentHtml: string }>(`${BASE}/posts/${id}`, { method: 'PATCH', body: JSON.stringify(change) });
export const deleteForumPost = (id: string) => call<{ deleted: string }>(`${BASE}/posts/${id}`, { method: 'DELETE' });
export const addForumComment = (postId: string, contentHtml: string) =>
  call<ForumComment>(`${BASE}/posts/${postId}/comments`, { method: 'POST', body: JSON.stringify({ contentHtml }) });
export const updateForumComment = (id: string, contentHtml: string) =>
  call<ForumComment>(`${BASE}/comments/${id}`, { method: 'PATCH', body: JSON.stringify({ contentHtml }) });
export const deleteForumComment = (id: string) => call<{ deleted: string }>(`${BASE}/comments/${id}`, { method: 'DELETE' });

export const pageCount = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / Math.max(1, pageSize)));

/** Page numbers to show around the current one: 1 … 4 5 [6] 7 8 … 20 (0 marks a gap). */
export function pageNumbers(current: number, pages: number, around = 2): number[] {
  const list: number[] = [];
  for (let page = 1; page <= pages; page += 1) {
    if (page === 1 || page === pages || Math.abs(page - current) <= around) list.push(page);
    else if (list.at(-1) !== 0) list.push(0);
  }
  return list;
}

/** "vừa xong", "5 phút trước", "3 giờ trước", "2 ngày trước", then the date. */
export function timeAgo(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const seconds = Math.max(0, Math.round((now.getTime() - then.getTime()) / 1000));
  if (seconds < 60) return 'vừa xong';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} phút trước`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} giờ trước`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)} ngày trước`;
  return then.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Up to two initials for an author without an avatar: "Nguyễn Văn An" → "NA". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const letters = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]];
  return letters.map((word) => Array.from(word)[0]).join('').toLocaleUpperCase('vi-VN');
}

// ── Avatar ────────────────────────────────────────────────────────────────────

export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
/** Largest file the browser will read; it is shrunk before upload and the server re-checks and re-encodes. */
export const AVATAR_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const AVATAR_UPLOAD_SIDE = 512;

/** Error message for a file that cannot be an avatar, or '' when it may be used. */
export function avatarFileError(file: { type: string; size: number; name?: string }): string {
  if (!(AVATAR_TYPES as readonly string[]).includes(file.type) || /\.svgz?$/i.test(file.name ?? '')) {
    return 'Chỉ nhận ảnh JPG, PNG hoặc WebP.';
  }
  if (file.size > AVATAR_MAX_FILE_BYTES) return 'Ảnh tối đa 10 MB.';
  if (file.size === 0) return 'Tệp ảnh trống.';
  return '';
}

/** Centered square crop of an image of this size, scaled to at most `side` pixels. */
export function squareCrop(width: number, height: number, side = AVATAR_UPLOAD_SIDE) {
  const crop = Math.min(width, height);
  return { sx: Math.floor((width - crop) / 2), sy: Math.floor((height - crop) / 2), crop, size: Math.min(side, crop) };
}

/** Crops the photo to a square and shrinks it to 512 px as WebP (or JPEG) before upload. */
export async function shrinkAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const { sx, sy, crop, size } = squareCrop(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Trình duyệt không xử lý được ảnh.');
    context.drawImage(bitmap, sx, sy, crop, crop, 0, 0, size, size);
    const webp = canvas.toDataURL('image/webp', 0.85);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    bitmap.close();
  }
}

export const uploadAvatar = (image: string) =>
  call<{ avatarUrl: string }>('/api/auth/me/avatar', { method: 'PUT', body: JSON.stringify({ image }) });
export const removeAvatar = () => call<{ avatarUrl: null }>('/api/auth/me/avatar', { method: 'DELETE' });
