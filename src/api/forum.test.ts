import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addForumComment, avatarFileError, createForumPost, deleteForumPost, forumListUrl, initials, listForumPosts, pageCount,
  pageNumbers, squareCrop, timeAgo, updateForumPost, uploadAvatar,
} from './forum';

function mockFetch(responses: Array<{ status?: number; body: unknown }>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift()!;
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  }));
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('Diễn đàn: gọi API', () => {
  it('danh sách bài có tìm kiếm và phân trang, đều nằm dưới /api/auth để gửi kèm cookie phiên', async () => {
    expect(forumListUrl()).toBe('/api/auth/forum/posts');
    expect(forumListUrl({ q: '  Thái Dương ', page: 3, pageSize: 20 })).toBe('/api/auth/forum/posts?q=Th%C3%A1i+D%C6%B0%C6%A1ng&page=3&pageSize=20');
    expect(forumListUrl({ q: ' ', page: 1 })).toBe('/api/auth/forum/posts');
    const calls = mockFetch([{ body: { items: [], total: 0, page: 2, pageSize: 20 } }]);
    expect((await listForumPosts({ page: 2 })).page).toBe(2);
    expect(calls[0].url).toBe('/api/auth/forum/posts?page=2');
  });

  it('đăng bài, bình luận, sửa, ghim và xóa với đúng phương thức', async () => {
    const calls = mockFetch([{ status: 201, body: { id: 'p1' } }, { status: 201, body: { id: 'c1' } }, { body: { id: 'p1' } }, { body: { deleted: 'p1' } }]);
    await createForumPost('Hỏi', '<p>Nội dung</p>');
    await addForumComment('p1', '<p>Trả lời</p>');
    await updateForumPost('p1', { pinned: true });
    await deleteForumPost('p1');
    expect(calls.map((c) => [c.init?.method, c.url])).toEqual([
      ['POST', '/api/auth/forum/posts'], ['POST', '/api/auth/forum/posts/p1/comments'],
      ['PATCH', '/api/auth/forum/posts/p1'], ['DELETE', '/api/auth/forum/posts/p1'],
    ]);
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ title: 'Hỏi', contentHtml: '<p>Nội dung</p>' });
    expect(JSON.parse(String(calls[2].init?.body))).toEqual({ pinned: true });
  });

  it('báo lỗi dễ hiểu: chưa đăng nhập, bài đã xóa, lời nhắn của máy chủ', async () => {
    mockFetch([{ status: 401, body: { error: 'unauthenticated' } }, { status: 404, body: {} }, { status: 429, body: { message: 'Mỗi ngày đăng tối đa 20 bài.' } }]);
    await expect(createForumPost('a', 'b')).rejects.toThrow('Vui lòng đăng nhập.');
    await expect(deleteForumPost('x')).rejects.toThrow('Bài viết không còn tồn tại.');
    await expect(createForumPost('a', 'b')).rejects.toThrow('Mỗi ngày đăng tối đa 20 bài.');
  });
});

describe('Diễn đàn: hiển thị', () => {
  it('đếm trang và rút gọn dãy số trang', () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(41, 20)).toBe(3);
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(6, 20)).toEqual([1, 0, 4, 5, 6, 7, 8, 0, 20]);
    expect(pageNumbers(1, 10)).toEqual([1, 2, 3, 0, 10]);
  });

  it('thời gian tương đối và chữ cái đầu khi chưa có avatar', () => {
    const now = new Date('2026-12-24T12:00:00Z');
    expect(timeAgo('2026-12-24T11:59:30Z', now)).toBe('vừa xong');
    expect(timeAgo('2026-12-24T11:55:00Z', now)).toBe('5 phút trước');
    expect(timeAgo('2026-12-24T09:00:00Z', now)).toBe('3 giờ trước');
    expect(timeAgo('2026-12-22T12:00:00Z', now)).toBe('2 ngày trước');
    expect(timeAgo('2026-11-01T12:00:00Z', now)).toMatch(/2026/);
    expect(initials('Nguyễn Văn An')).toBe('NA');
    expect(initials('đức')).toBe('Đ');
    expect(initials('  ')).toBe('?');
  });
});

describe('Avatar', () => {
  it('chỉ nhận JPG, PNG, WebP và không nhận SVG hay tệp quá lớn', () => {
    expect(avatarFileError({ type: 'image/jpeg', size: 1000, name: 'a.jpg' })).toBe('');
    expect(avatarFileError({ type: 'image/png', size: 1000 })).toBe('');
    expect(avatarFileError({ type: 'image/webp', size: 1000 })).toBe('');
    expect(avatarFileError({ type: 'image/svg+xml', size: 1000, name: 'a.svg' })).toMatch(/JPG, PNG hoặc WebP/);
    expect(avatarFileError({ type: 'image/png', size: 1000, name: 'trick.svg' })).toMatch(/JPG, PNG hoặc WebP/);
    expect(avatarFileError({ type: 'image/gif', size: 1000 })).toMatch(/JPG, PNG hoặc WebP/);
    expect(avatarFileError({ type: 'image/jpeg', size: 11 * 1024 * 1024 })).toBe('Ảnh tối đa 10 MB.');
    expect(avatarFileError({ type: 'image/jpeg', size: 0 })).toBe('Tệp ảnh trống.');
  });

  it('cắt vuông giữa ảnh và thu nhỏ tối đa 512 px', () => {
    expect(squareCrop(4000, 3000)).toEqual({ sx: 500, sy: 0, crop: 3000, size: 512 });
    expect(squareCrop(300, 400)).toEqual({ sx: 0, sy: 50, crop: 300, size: 300 });
  });

  it('tải ảnh lên bằng PUT /api/auth/me/avatar', async () => {
    const calls = mockFetch([{ body: { avatarUrl: '/api/avatars/abc' } }]);
    expect((await uploadAvatar('data:image/webp;base64,AAAA')).avatarUrl).toBe('/api/avatars/abc');
    expect(calls[0].url).toBe('/api/auth/me/avatar');
    expect(calls[0].init?.method).toBe('PUT');
  });
});
