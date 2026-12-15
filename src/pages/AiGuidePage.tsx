import { useState } from 'react'
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  FileSearch,
  Gamepad2,
  Image as ImageIcon,
  Layers,
  MessageSquareText,
  MonitorPlay,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Wrench,
} from 'lucide-react'
import { useSubjects } from '../contexts/SubjectsContext'
import { SubjectIcon } from '../lib/icons'

const AI_STEPS = [
  {
    step: 1,
    title: 'Chọn bài học',
    description:
      'Xác định rõ môn học, khối lớp và tên bài học trên kho học liệu để biết trọng tâm kiến thức mình cần ôn tập hoặc thiết kế sản phẩm.',
    icon: BookOpen,
  },
  {
    step: 2,
    title: 'Thu thập tài liệu',
    description:
      'Đọc trước SGK, ghi chú trên lớp và các học liệu sẵn có trong bài học để có nguồn dữ liệu chuẩn xác trước khi nhờ AI hỗ trợ.',
    icon: FileSearch,
  },
  {
    step: 3,
    title: 'Dùng AI phân tích & tạo prompt',
    description:
      'Dùng các mẫu câu lệnh có cấu trúc (nêu rõ môn học, lớp, mục tiêu và yêu cầu trình bày) để AI phân tích dàn ý hoặc gợi ý cách làm.',
    icon: MessageSquareText,
  },
  {
    step: 4,
    title: 'Tạo sản phẩm',
    description:
      'Từ dàn ý và gợi ý của AI, tự thiết kế sketchnote, kịch bản video, trò chơi ôn tập, mô phỏng hoặc bộ flashcard hoàn chỉnh.',
    icon: Wrench,
  },
  {
    step: 5,
    title: 'Kiểm tra & kiểm chứng kiến thức',
    description:
      'Đối chiếu lại mọi công thức, mốc thời gian, thuật ngữ hoặc đoạn mã với SGK và hỏi giáo viên nếu có chi tiết chưa chắc chắn.',
    icon: CheckCircle2,
  },
  {
    step: 6,
    title: 'Sử dụng & đóng góp vào kho học liệu',
    description:
      'Lưu tiến trình tự học, gửi sản phẩm vào bài học tương ứng kèm khai báo trung thực nguồn gốc và công cụ AI đã sử dụng.',
    icon: Send,
  },
]

interface PromptTemplate {
  id: string
  title: string
  badge: string
  icon: typeof ImageIcon
  buildPrompt: (subjectLabel: string) => string
  examplesBySlug: Record<string, string>
}

const PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: 'sketchnote',
    title: '1. Sketchnote & Sơ đồ tư duy',
    badge: 'Nhóm tĩnh (WebP / PDF)',
    icon: ImageIcon,
    buildPrompt: (subjectLabel) =>
      `Hãy đóng vai giáo viên ${subjectLabel} THPT. Tôi đang học bài "[Tên bài học]" (Lớp 11). Hãy giúp tôi tóm tắt kiến thức trọng tâm thành bố cục 1 trang Sketchnote / Sơ đồ tư duy gồm: (1) 3-4 nhánh ý chính ngắn gọn, (2) công thức hoặc từ khóa cần nhớ, (3) 1 ví dụ minh họa dễ hiểu, (4) 2 lỗi sai học sinh thường gặp. Trình bày súc tích để tôi tự vẽ hoặc thiết kế lại bằng Canva.`,
    examplesBySlug: {
      'vat-li': 'Ví dụ Vật lí: Sơ đồ tư duy "Dao động điều hòa" (x, v, a, chu kì, tần số).',
      'lich-su': 'Ví dụ Lịch sử: Sketchnote "Cách mạng tháng Tám năm 1945" theo trục thời gian.',
      'tieng-anh': 'Ví dụ Tiếng Anh: Sơ đồ tổng hợp thì hiện tại hoàn thành và dấu hiệu nhận biết.',
      'tin-hoc': 'Ví dụ Tin học: Sơ đồ các thao tác cơ bản trên mảng và danh sách liên kết.',
    },
  },
  {
    id: 'html5-game',
    title: '2. Trò chơi ôn tập HTML5',
    badge: 'Nhóm mã thực thi',
    icon: Gamepad2,
    buildPrompt: (subjectLabel) =>
      `Hãy thiết kế cho tôi 1 trò chơi trắc nghiệm ôn tập môn ${subjectLabel} (Lớp 11) về chủ đề "[Tên bài học]" chạy trên 1 trang HTML5 đơn giản (HTML + CSS + JavaScript thuần, giao diện sáng sủa, nút bấm to dễ chạm trên điện thoại). Trò chơi gồm 8 câu hỏi trắc nghiệm 4 lựa chọn, có chấm điểm ngay sau mỗi câu và giải thích ngắn gọn đáp án đúng. Không dùng thư viện ngoài nặng nề.`,
    examplesBySlug: {
      'vat-li': 'Ví dụ Vật lí: Trò chơi "Đoán nhanh đại lượng sóng cơ" trong 60 giây.',
      'lich-su': 'Ví dụ Lịch sử: Trò chơi ghép cặp "Sự kiện - Năm lịch sử" giai đoạn 1919-1945.',
      'tieng-anh': 'Ví dụ Tiếng Anh: Game chọn từ đồng nghĩa / điền giới từ theo Unit trong SGK.',
      'tin-hoc': 'Ví dụ Tin học: Trò chơi đoán kết quả đầu ra của đoạn mã Python / thuật toán.',
    },
  },
  {
    id: 'video-script',
    title: '3. Kịch bản Video bài học ngắn',
    badge: 'Nhóm liên kết (YouTube)',
    icon: MonitorPlay,
    buildPrompt: (subjectLabel) =>
      `Hãy viết kịch bản cho 1 video bài học ngắn (thời lượng 3-5 phút) môn ${subjectLabel} về bài "[Tên bài học]" dành cho học sinh THPT tự học. Chia bảng 3 cột: Thời lượng | Lời thoại dễ hiểu | Hình ảnh/Minh họa gợi ý. Mở đầu bằng 1 câu hỏi gắn với đời sống và kết thúc bằng 2 câu hỏi tự kiểm tra nhanh.`,
    examplesBySlug: {
      'vat-li': 'Ví dụ Vật lí: Giải thích hiện tượng cộng hưởng cơ qua cây cầu và chiếc xích đu.',
      'lich-su': 'Ví dụ Lịch sử: Kể chuyện ngắn 3 phút về Chiến dịch Điện Biên Phủ 1954.',
      'tieng-anh': 'Ví dụ Tiếng Anh: Video hội thoại 3 phút luyện phát âm và mẫu câu giao tiếp.',
      'tin-hoc': 'Ví dụ Tin học: Giải thích trực quan thuật toán tìm kiếm nhị phân bằng ví dụ tra từ điển.',
    },
  },
  {
    id: 'simulation',
    title: '4. Mô phỏng trực quan / Hiện tượng / Quy trình',
    badge: 'Nhóm mã thực thi',
    icon: Sliders,
    buildPrompt: (subjectLabel) =>
      `Hãy xây dựng ý tưởng và mã nguồn HTML5/Canvas gọn nhẹ cho 1 mô phỏng trực quan môn ${subjectLabel} minh họa "[Tên hiện tượng / quy trình trong bài học]". Cho phép học sinh kéo 2-3 thanh trượt thông số để quan sát sự thay đổi trực tiếp trên màn hình, kèm chú thích đơn giản và thân thiện trên điện thoại.`,
    examplesBySlug: {
      'vat-li': 'Ví dụ Vật lí: Mô phỏng giao thoa sóng nước với thanh trượt chỉnh bước sóng.',
      'lich-su': 'Ví dụ Lịch sử: Bản đồ tương tác các mũi tiến công chiến lược qua từng giai đoạn.',
      'tieng-anh': 'Ví dụ Tiếng Anh: Mô phỏng thanh phát âm/ngữ điệu câu hỏi Yes/No và Wh-question.',
      'tin-hoc': 'Ví dụ Tin học: Mô phỏng từng bước chạy của thuật toán sắp xếp nổi bọt (Bubble Sort).',
    },
  },
  {
    id: 'flashcard-app',
    title: '5. Ứng dụng luyện tập tương tác / Flashcard',
    badge: 'Nhóm mã thực thi / Tương tác',
    icon: Layers,
    buildPrompt: (subjectLabel) =>
      `Hãy tạo nội dung và giao diện web HTML5 đơn giản cho bộ thẻ ghi nhớ (Flashcard) luyện tập môn ${subjectLabel} bài "[Tên bài học]" gồm 12 thẻ. Mặt trước là câu hỏi/khái niệm/từ khóa, bấm vào thẻ sẽ lật sang mặt sau là giải thích ngắn gọn + ví dụ thực tế. Có nút "Đã nhớ" / "Cần ôn lại" để học sinh tự luyện trên điện thoại.`,
    examplesBySlug: {
      'vat-li': 'Ví dụ Vật lí: Flashcard công thức, đơn vị đo và ý nghĩa các đại lượng chương Điện học.',
      'lich-su': 'Ví dụ Lịch sử: Flashcard nhân vật lịch sử, hiệp định và ý nghĩa lịch sử trọng tâm.',
      'tieng-anh': 'Ví dụ Tiếng Anh: Bộ thẻ 15 từ vựng học thuật theo chủ đề kèm phiên âm và câu ví dụ.',
      'tin-hoc': 'Ví dụ Tin học: Bộ thẻ cú pháp câu lệnh SQL / Python và lỗi biên dịch thường gặp.',
    },
  },
]

export function AiGuidePage() {
  const { subjects, loading: subjectsLoading } = useSubjects()
  const [selectedSlug, setSelectedSlug] = useState<string>('all')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const selectedSubject =
    selectedSlug === 'all' ? null : subjects.find((s) => s.slug === selectedSlug) ?? null
  const subjectPlaceholder = selectedSubject ? selectedSubject.name : '[Tên môn học]'

  async function handleCopyPrompt(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev))
      }, 2000)
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard ở môi trường không HTTPS
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-10">
      {/* Banner đầu trang */}
      <section className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-blue-50 p-6 shadow-xs sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
          <Sparkles className="h-3.5 w-3.5" />
          Chuyên mục Hướng dẫn học sinh ứng dụng AI
        </div>
        <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">
          Quy trình 6 bước tự học &amp; tạo sản phẩm học tập cùng AI
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
          AI đóng vai trò trợ lý gợi mở giúp học sinh THPT hiểu sâu kiến thức và thiết kế học liệu
          số sinh động. Hãy làm theo đủ 6 bước dưới đây để đảm bảo chính xác kiến thức và trung thực
          học thuật.
        </p>
      </section>

      {/* Quy trình 6 bước */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Compass className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
            Quy trình 6 bước thực hiện
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {AI_STEPS.map((item) => {
            const Icon = item.icon
            return (
              <article
                key={item.step}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-xs font-bold text-white">
                    B{item.step}
                  </span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900">
                  {item.step}. {item.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.description}</p>
              </article>
            )
          })}
        </div>
      </section>

      {/* Bộ mẫu câu lệnh (Prompt) theo môn học */}
      <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
        <div>
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
            Bộ mẫu câu lệnh (Prompt) theo môn học
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Chọn môn học bạn đang học để tự động điền tên môn vào 5 mẫu câu lệnh chuẩn, sau đó bấm{' '}
            <strong>Sao chép lệnh</strong> và thay <code>[Tên bài học]</code>.
          </p>
        </div>

        {/* Thanh chọn môn học đọc ĐỘNG từ bảng subjects */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedSlug('all')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              selectedSlug === 'all'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Tất cả môn học (Mẫu chung)
          </button>

          {!subjectsLoading &&
            subjects.map((subject) => {
              const active = selectedSlug === subject.slug
              return (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => setSelectedSlug(subject.slug)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <SubjectIcon
                    icon={subject.icon}
                    className={`h-4 w-4 ${active ? '!text-white' : ''}`}
                  />
                  {subject.name}
                </button>
              )
            })}
        </div>

        {/* Danh sách 5 mẫu lệnh */}
        <div className="space-y-4">
          {PROMPT_TEMPLATES.map((tpl) => {
            const Icon = tpl.icon
            const promptText = tpl.buildPrompt(subjectPlaceholder)
            const exampleNote = selectedSubject ? tpl.examplesBySlug[selectedSubject.slug] : null
            const isCopied = copiedId === tpl.id

            return (
              <article
                key={tpl.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-blue-600 ring-1 ring-slate-200">
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 sm:text-base">{tpl.title}</h3>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                      {tpl.badge}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt(tpl.id, promptText)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      isCopied
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Đã sao chép
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Sao chép lệnh
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-800 sm:text-sm">
                  {promptText}
                </div>

                {exampleNote && (
                  <p className="mt-2 text-xs font-medium text-blue-700">{exampleNote}</p>
                )}
              </article>
            )
          })}
        </div>
      </section>

      {/* Khung lưu ý kiểm chứng kiến thức & dùng AI có trách nhiệm */}
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950 sm:p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div className="space-y-1.5 text-sm leading-relaxed">
            <h2 className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4 text-amber-700" />
              Nguyên tắc kiểm chứng kiến thức &amp; sử dụng AI có trách nhiệm
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-amber-900">
              <li>
                AI có thể tạo thông tin chưa chính xác hoặc sai số liệu: luôn đối chiếu lại với SGK
                và tài liệu của giáo viên trước khi sử dụng.
              </li>
              <li>
                Không dùng AI để sao chép nguyên văn bài làm hay nộp bài kiểm tra thay cho bản thân.
              </li>
              <li>
                Khi đóng góp học liệu lên kho chung, hãy khai báo trung thực nguồn gốc, công cụ AI
                và cách bạn đã kiểm chứng lại kiến thức.
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}
