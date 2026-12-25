import React, { useState } from 'react';
import { ScrollText, Search } from 'lucide-react';

// Nguyên lý Tứ Hóa tóm lược từ "Giáo trình Khâm Thiên Tứ Hóa – Đại Hoa" (bản dịch Khosachquy).
// Diễn đạt lại ngắn gọn, không chép nguyên văn; số trang là trang in của bản dịch.
interface Principle { title: string; page: string; points: string[] }

export const TU_HOA_PRINCIPLES: Principle[] = [
  { title: 'Ba loại Tứ Hóa', page: 'tr.58–61', points: [
    'Tứ Hóa sinh niên là "thể", tĩnh, là định số mang theo từ trước: cung nào có Hóa sinh niên thì chắc có người/việc/vật tương ứng ("có tượng ắt có vật").',
    'Phi cung Tứ Hóa là "dụng", động, là biến số; dùng khi mệnh không có Tự Hóa và Hóa sinh niên ở chỗ đang xét.',
    'Tự Hóa là "dụng", động, gắn với thời gian, là cơ hội để đoán sự kiện; có Tự Hóa thì có thay đổi, cũ kết thúc mới bắt đầu.',
    'Động gặp tĩnh thì dễ sinh hiện tượng. Có Tự Hóa mà không có Hóa sinh niên thì hiện tượng chưa chắc xảy ra.',
  ] },
  { title: 'Sinh niên không bị Tự Hóa xóa', page: 'tr.60', points: [
    'Hóa sinh niên có "chất bất diệt": cung tọa và hóa khí không đổi.',
    'Ví dụ sinh niên Lộc lại tự hóa Lộc ở Tử Tức: dù là phá tượng, Lộc sinh niên vẫn còn — vẫn đoán được đào hoa, di chuyển hoặc hợp tác.',
  ] },
  { title: 'Hướng tâm và ly tâm', page: 'tr.61, 75', points: [
    'Hướng tâm (phi sang cung đối) mang tính tụ: duyên tiếp tục khởi sinh, nhất định làm việc gì đó.',
    'Ly tâm (sao tại cung phi ra ngoài) mang tính tán: chia ly, phân tán.',
    'Xâu chuỗi (xuyến liên) chỉ nối các Tự Hóa cùng chiều — cùng hướng tâm hoặc cùng ly tâm.',
    'Kính Tâm Quyết = xuyến liên + pháp tượng; sau khi xâu chuỗi, pháp tượng phải quay về Hóa sinh niên cùng loại.',
  ] },
  { title: 'Ý nghĩa Lộc, Quyền, Khoa, Kỵ', page: 'tr.62–63', points: [
    'Lộc (A, kim, số 4·9): duyên khởi, bắt đầu; tiền bạc, tài sản, đầu tư; người khéo, nhiều ý tưởng, phản ứng nhanh.',
    'Quyền (B, hỏa, số 2·7): duyên biến, quá trình thay đổi; chuyên môn, kỹ thuật, quản lý; người cầu tiến, mạnh mẽ, dễ bị đố kỵ.',
    'Khoa (C, mộc, số 3·8): duyên kéo dài, giữ nguyên; học thuật, nghệ thuật; quý nhân, nhân duyên, hoài cổ.',
    'Kỵ (D, thủy, số 1·6): duyên diệt, kết thúc; tiền mặt, lương; người cố chấp nhưng trách nhiệm, tiết kiệm, coi trọng gia đình.',
  ] },
  { title: 'Hai nhóm và lộ trình Tứ Hóa', page: 'tr.63, 75', points: [
    'Lộc – Kỵ cùng nhóm (4 + 1 = 5): thiên về vật chất, phú cách.',
    'Quyền – Khoa cùng nhóm (2 + 3 = 5): thiên về tinh thần, chuyên môn, quý cách.',
    'Lộc chảy về phía Kỵ, Khoa chảy về phía Quyền; trục Quyền – Kỵ là trung tâm lực hút ("Lộc nhân Kỵ quả").',
    'Quyền và Kỵ dùng xem cát hung (khởi và kết); Lộc và Khoa là quá trình.',
  ] },
  { title: 'Song tượng trong một cung', page: 'tr.64–65', points: [
    'Lộc + Quyền: kinh doanh, lợi lớn hơn danh.',
    'Lộc + Khoa: danh lợi song toàn, danh vượt lợi.',
    'Lộc + Kỵ: hao tài, tình cảm đến nhanh đi nhanh; xung cung đối thì hung.',
    'Quyền + Khoa: công việc kỹ thuật, chuyên môn.',
    'Quyền + Kỵ: việc đến nhanh, tranh đấu vất vả, thất thường, khó đoán tốt xấu.',
    'Khoa + Kỵ: sống bằng học thuật, tay nghề; việc chậm, kéo dài, phải rèn giũa mới thành.',
  ] },
  { title: 'Tam tượng nhất vật', page: 'tr.71–73', points: [
    'Đơn tượng không thành vật: một tượng hay một sao đơn lẻ không luận được cát hung (18 sao tự thân không có cát hung).',
    'Song tượng thành vật đối: hai tượng tạo thành cặp, bắt đầu có cát hung — như hai điểm xác định một đường thẳng.',
    'Đơn tượng đồng tổ bất đồng cung cũng là song tượng: ví dụ Lộc ở Tài Bạch, Kỵ ở Quan Lộc → Lộc theo Kỵ đi, Tài và Quan có cát hung.',
    'Sinh niên Kỵ lại tự hóa Kỵ ở một cung, cung khác có sinh niên Lộc (cùng nhóm) cũng sinh cát hung.',
    'Tam tượng (ba điểm xác định một mặt phẳng): đủ ba tượng, ví dụ sinh niên Lộc + tự hóa Khoa + cung vị, mới định được cát hung.',
  ] },
  { title: 'Tam tài: bản mệnh, đại hạn, lưu niên', page: 'tr.69–70', points: [
    'Bản mệnh là thiên, đại hạn là địa, lưu niên là nhân; đại hạn là trung gian, trên ứng bản mệnh, dưới ứng lưu niên.',
    'Xem lưu nguyệt: đại hạn là thiên, lưu niên là địa, lưu nguyệt là nhân — đủ ba tầng thì không cần xét bản mệnh.',
    'Xem lưu nhật: lưu niên là thiên, lưu nguyệt là địa, lưu nhật là nhân.',
    'Tầng thiên cho tượng (không gian), tầng địa là trọng tâm giải tượng, tầng nhân cho ứng số — thời điểm xảy ra.',
  ] },
  { title: 'Cung vị xem sức khỏe và tai họa', page: 'tr.178–179', points: [
    'Ba cung quan trọng nhất để xem sức khỏe: Huynh Đệ (khí số thân thể hậu thiên), Nô Bộc (nơi bệnh tật tiềm phục, khí số tiên thiên), Phúc Đức (tinh thần).',
    'Mệnh, Tật Ách, Phúc Đức hóa Kỵ nhập các trục Phụ – Tật, Phu – Quan, Tử – Điền dễ có việc bất ngờ; luôn phải tham khảo đại vận.',
    'Đại vận vào Phụ Mẫu hoặc Tật Ách mà Nô Bộc đại vận hóa Kỵ xung hai cung này là hiểm tượng lớn.',
    'Ẩn họa nằm ở bản mệnh, ứng vào lúc đại vận và lưu niên chạm tới.',
  ] },
  { title: 'Cung vị xem hôn nhân, đào hoa', page: 'tr.159–160, 172', points: [
    'Tử Tức là nguyên thần của đào hoa, Phu Thê là nguyên thần của hôn nhân.',
    'Xem đào hoa: lấy Tử Tức làm trung tâm, xét thêm trục Tử – Điền, nhất lục cộng tông của Tử Tức, Quan Lộc và trục Phu – Quan.',
    'Hôn nhân tiên thiên chủ yếu xem Mệnh, Phu Thê, Phúc Đức; Tài Bạch là vị trí đối đãi, Điền Trạch là cung thành gia.',
    'Tử Tức của lưu niên hoặc đại hạn xung Mệnh dễ thành đào hoa sát (thị phi, kiện tụng vì tình cảm).',
  ] },
];

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();

export const TuHoaPrinciples: React.FC = () => {
  const [q, setQ] = useState('');
  const words = plain(q).split(/\s+/).filter(Boolean);
  const items = TU_HOA_PRINCIPLES.map((p) => ({ ...p, points: words.length ? p.points.filter((pt) => words.every((w) => plain(p.title + ' ' + pt).includes(w))) : p.points }))
    .filter((p) => p.points.length);
  return (
    <section className="mb-10 rounded-2xl border border-amber-900/40 bg-slate-900/80 p-4 sm:p-6" aria-labelledby="tu-hoa-principles-title">
      <h2 id="tu-hoa-principles-title" className="flex items-center gap-2 font-serif text-xl font-bold text-amber-200"><ScrollText size={20} />Nguyên lý Tứ Hóa</h2>
      <p className="mt-2 max-w-2xl text-xs leading-relaxed text-stone-400">Tóm lược theo Giáo trình Khâm Thiên Tứ Hóa – Đại Hoa (bản dịch Khosachquy, tài liệu miễn phí), diễn đạt lại ngắn gọn; số trang là trang in để đối chiếu. Bản dịch hiện có thiếu các chương từ trang 76 đến 156.</p>
      <label className="relative my-4 block">
        <span className="sr-only">Tìm trong nguyên lý</span>
        <Search size={16} className="absolute left-3 top-3 text-stone-500" />
        <input className="w-full rounded-xl border border-amber-900/40 bg-slate-950 px-3 py-2.5 pl-10 text-sm text-stone-200 focus:border-amber-500 focus:outline-none"
          value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} placeholder="Ví dụ: tự hóa, song tượng, đào hoa, lưu nhật…" />
      </label>
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((p) => (
          <details key={p.title} open={words.length > 0} className="rounded-xl border border-slate-700/70 bg-slate-950/60 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-amber-100">{p.title} <span className="ml-1 text-[11px] font-normal text-stone-500">{p.page}</span></summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-stone-300">{p.points.map((pt) => <li key={pt}>{pt}</li>)}</ul>
          </details>
        ))}
        {!items.length && <p className="text-xs text-stone-500">Không có nguyên lý nào khớp từ khóa.</p>}
      </div>
    </section>
  );
};
