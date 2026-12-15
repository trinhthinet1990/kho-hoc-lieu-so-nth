# AGENTS.md — Quy tắc phát triển dự án Kho Học Liệu Số Đa Môn (SKKN THPT)

## 1. Bản chất và mục tiêu giáo dục
- Đây là sản phẩm phục vụ Sáng kiến kinh nghiệm giáo dục phổ thông: xây dựng kho học liệu số đa môn kết hợp hướng dẫn học sinh ứng dụng AI nhằm phát triển năng lực tự học.
- KHÔNG xây dựng hệ thống LMS thương mại. Mọi tính năng phải trả lời được câu hỏi: "Nó giúp ích gì cho việc học của học sinh và việc thu thập minh chứng giáo dục?".
- Ưu tiên tuyệt đối: giao diện rõ ràng, dễ dùng trên điện thoại, ổn định, ít thao tác và dễ vận hành bởi một giáo viên phổ thông.

## 2. Phạm vi nội dung và cấu trúc
- 4 môn trọng tâm: Vật lí, Lịch sử, Tiếng Anh, Tin học (trọng tâm lớp 11, sẵn sàng mở rộng lớp 10, 12 và môn khác).
- Cấu trúc phân cấp: Môn học -> Khối lớp -> Chủ đề/Chương -> Bài học -> Học liệu.
- Chuyên mục riêng: "Hướng dẫn học sinh ứng dụng AI" theo quy trình 6 bước.
- Hệ thống bài kiểm tra (chỉ Admin tạo/xuất bản):
  - Luyện tập & Kiểm tra 15 phút: hiển thị trong bài học và tổng hợp môn.
  - Kiểm tra thường xuyên, Giữa kì, Định kì / Cuối kì: tập trung trong tab "Ôn tập & Kiểm tra" của từng môn (lọc theo khối, học kì 1/2, loại đề, hiển thị thời lượng).
  - Tận dụng Google Forms (chế độ Quiz) để chấm điểm tự động và xuất Google Sheets làm minh chứng.

## 3. Phân loại học liệu theo 3 nhóm rủi ro
- Nhóm tĩnh (`static`): Sketchnote (tự nén WebP tối đa ~1600px trước khi tải lên), infographic, ảnh, sơ đồ tư duy, PDF, phiếu học tập. (Ưu tiên GĐ 1).
- Nhóm liên kết (`link`): YouTube, Google Drive, Canva, link mô phỏng sẵn có. (Ưu tiên GĐ 1).
- Nhóm mã thực thi (`executable`): Game HTML5, mô phỏng lập trình/thí nghiệm, ứng dụng tương tác Tiếng Anh, tệp ZIP/HTML/JS.
  - TUYỆT ĐỐI không cho tự động thực thi tệp HTML/JS/SVG do người dùng tải lên.
  - GĐ 1 chỉ nhận qua đường dẫn chạy thử/link nguồn để kiểm tra; GĐ 2 mới mở nhận tệp ZIP vào kho riêng tư.
  - Khi xuất bản bắt buộc nhúng trong iframe có thuộc tính `sandbox` an toàn.

## 4. Khai báo nguồn gốc độc lập & hiển thị công khai
- Không mặc định người gửi là tác giả. Lưu tách biệt: `submitted_by` (người gửi), `origin_type` (nguồn gốc), `author_name` (tác giả/nhóm), `author_class`, `mentor_name`, `source_reference`.
- 5 lựa chọn nguồn gốc bắt buộc chọn độc lập:
  1. `student_self` — Học sinh tự thực hiện
  2. `teacher_authored` — Giáo viên tự biên soạn
  3. `student_guided` — Học sinh thực hiện dưới sự hướng dẫn của giáo viên
  4. `co_created` — Giáo viên và học sinh cùng thực hiện
  5. `external_reference` — Học liệu tham khảo từ nguồn khác
- Trên trang bài học công khai: KHÔNG chia cứng thành 2 khu vực giáo viên/học sinh; hiển thị mạch lạc theo bài học kèm dòng ghi chú nguồn gốc – tác giả gọn nhẹ, không lộ email cá nhân học sinh.

## 5. Phân quyền 3 vai trò và quy trình duyệt 2 luồng
- Khách chưa đăng nhập: chỉ xem học liệu đã xuất bản (`is_published = true`).
- Học sinh (`student`): đăng nhập Google (mọi trường), mặc định trạng thái `pending`. Chỉ tài khoản `active` mới được lưu tiến trình cá nhân (`accessed` / `completed`) và gửi đóng góp học liệu. Không xem/sửa dữ liệu người khác, không tự công khai.
- Reviewer — Giáo viên bộ môn (`reviewer`): chỉ thẩm định chuyên môn các bài thuộc ĐÚNG môn được phân công (chọn: Đạt yêu cầu, Yêu cầu chỉnh sửa, Không đạt + nhận xét). Không quản lý tài khoản HS, không xem tiến trình HS, không tự xuất bản.
- Admin (`admin`): quản lý cấu trúc môn/chương/bài, duyệt/khóa tài khoản HS, gán môn cho Reviewer, kiểm tra kỹ thuật và xuất bản/ẩn học liệu.
- Quy trình duyệt 2 luồng:
  - Luồng A (Xuất bản thẳng / Bảo trì nhanh): Học liệu thuộc chuyên môn Admin (Tin học) hoặc các chỉnh sửa kỹ thuật không đổi kiến thức (mô tả, ảnh thu nhỏ, sửa link hỏng, thứ tự) -> Admin thao tác trực tiếp trên `resources`, KHÔNG bắt Reviewer duyệt lại.
  - Luồng B (Qua thẩm định): Học liệu do HS gửi, học liệu Vật lí/Tiếng Anh/Lịch sử do Admin đăng mới, và sản phẩm AI có kiến thức chuyên môn -> qua `resource_submissions` (Reviewer duyệt chuyên môn -> Admin kiểm tra kỹ thuật & xuất bản). Riêng nhóm `executable` bắt buộc xác nhận `technical_checked = true` trước khi xuất bản.

## 6. Công nghệ, bảo mật và phạm vi loại trừ
- Công nghệ: React + Vite + TypeScript + Tailwind CSS, Supabase (PostgreSQL + Auth Google + Storage 2 bucket `submissions-private` và `materials-public`), triển khai trên Vercel.
- Bảo mật bắt buộc:
  - Chỉ dùng `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` ở frontend. TUYỆT ĐỐI không đưa `service_role` key vào mã nguồn trình duyệt.
  - Tin cậy phân quyền bằng RLS và Trigger trong PostgreSQL; không chỉ ẩn nút trên giao diện.
  - Sản phẩm chưa duyệt chỉ nằm ở `resource_submissions` và bucket `submissions-private`, xem qua Signed URL.
- Chức năng KHÔNG làm: quản lý lớp học, điểm danh, thời khóa biểu, học phí, sổ điểm điện tử, chat/mạng xã hội, bình luận/thích/bảng xếp hạng/huy hiệu, phân quyền nhiều cấp, bảng thống kê phân tích phức tạp.

## 7. Cách phối hợp với người dùng
- Triển khai tuần tự từng bước nhỏ, hoàn thành và kiểm thử xong bước hiện tại mới sang bước sau.
- Giải thích ngắn gọn, rõ ràng, dễ làm theo cho giáo viên phổ thông; không tự ý thêm bảng, thêm thư viện phức tạp hoặc mở rộng phạm vi ngoài tệp này.