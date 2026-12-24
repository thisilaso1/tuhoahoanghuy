import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { useApp, type AuthenticatedUserProfile } from '../../context/AppContext';
import { Avatar } from '../common/Avatar';
import { AVATAR_TYPES, avatarFileError, removeAvatar, shrinkAvatar, uploadAvatar } from '../../api/forum';

/** Ảnh đại diện trên trang Hồ sơ: chọn ảnh JPG / PNG / WebP, cắt vuông và thu nhỏ trên máy rồi mới tải lên. */
export function AvatarUploader({ user }: { user: AuthenticatedUserProfile }) {
  const { setAuthenticatedUser } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function run(task: () => Promise<string | null>, done: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const avatarUrl = await task();
      setAuthenticatedUser({ ...user, avatarUrl });
      setNotice(done);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const problem = avatarFileError(file);
    if (problem) {
      setNotice('');
      setError(problem);
      return;
    }
    void run(async () => (await uploadAvatar(await shrinkAvatar(file))).avatarUrl, 'Đã cập nhật ảnh đại diện.');
  }

  return <section aria-labelledby="avatar-heading" className="mb-8 flex flex-wrap items-center gap-4 rounded-2xl border border-amber-900/30 bg-slate-900/80 p-4">
    <Avatar name={user.name} url={user.avatarUrl} size={72} />
    <div className="min-w-0 flex-1">
      <h2 id="avatar-heading" className="font-serif text-lg font-bold text-amber-200">Ảnh đại diện</h2>
      <p className="text-xs text-stone-400">JPG, PNG hoặc WebP, tối đa 10 MB. Ảnh được cắt vuông, thu nhỏ còn 256×256 và hiện ở diễn đàn, bình luận, thanh tiêu đề.</p>
      {error && <p role="alert" className="mt-1 text-xs text-rose-300">{error}</p>}
      {notice && <p role="status" className="mt-1 text-xs text-emerald-300">{notice}</p>}
    </div>
    <div className="flex gap-2">
      <input ref={input} type="file" accept={AVATAR_TYPES.join(',')} onChange={choose} className="hidden" aria-label="Chọn ảnh đại diện" />
      <button type="button" disabled={busy} onClick={() => input.current?.click()}
        className="flex items-center gap-1.5 rounded-xl border border-amber-900/40 bg-slate-950 px-3 py-1.5 text-xs text-amber-200 hover:bg-slate-800 disabled:opacity-60">
        <Camera size={13} /> {busy ? 'Đang xử lý…' : user.avatarUrl ? 'Đổi ảnh' : 'Tải ảnh lên'}
      </button>
      {user.avatarUrl && <button type="button" disabled={busy}
        onClick={() => { void run(async () => (await removeAvatar()).avatarUrl, 'Đã bỏ ảnh đại diện.'); }}
        className="flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-1.5 text-xs text-stone-300 hover:bg-slate-800 disabled:opacity-60">
        <Trash2 size={13} /> Bỏ ảnh
      </button>}
    </div>
  </section>;
}
