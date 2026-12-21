-- ============================================================================
-- DỰ ÁN: KHO HỌC LIỆU SỐ ĐA MÔN & HƯỚNG DẪN HỌC SINH ỨNG DỤNG AI (SKKN THPT)
-- Tệp: schema-quiz-upgrade.sql
-- Mục đích: Nâng cấp hỗ trợ đề trắc nghiệm trực tiếp (quiz_data) và lưu kết quả
--           làm bài của học sinh (quiz_attempts).
-- Cách chạy: Dán toàn bộ vào Supabase Dashboard -> SQL Editor -> Nhấn Run
-- ============================================================================

-- ============================================================================
-- PHẦN 1: NÂNG CẤP BẢNG resources VÀ resource_submissions
-- ============================================================================

-- 1.1. Bảng resources: thêm cột quiz_data (jsonb, cho phép NULL) và cho phép url nhận NULL
ALTER TABLE public.resources
  ADD COLUMN IF NOT EXISTS quiz_data jsonb;

ALTER TABLE public.resources
  ALTER COLUMN url DROP NOT NULL;

-- 1.2. Bảng resource_submissions: thêm cột quiz_data (jsonb, cho phép NULL)
--      và cập nhật ràng buộc để chấp nhận bài gửi có quiz_data mà không cần link/tệp
ALTER TABLE public.resource_submissions
  ADD COLUMN IF NOT EXISTS quiz_data jsonb;

ALTER TABLE public.resource_submissions
  DROP CONSTRAINT IF EXISTS chk_submission_has_link_or_file;

ALTER TABLE public.resource_submissions
  ADD CONSTRAINT chk_submission_has_link_or_file CHECK (
    COALESCE(NULLIF(btrim(external_url), ''), NULLIF(btrim(storage_path), '')) IS NOT NULL
    OR quiz_data IS NOT NULL
  );

-- ============================================================================
-- PHẦN 2: TẠO BẢNG quiz_attempts LƯU KẾT QUẢ LÀM BÀI CỦA HỌC SINH
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id uuid NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score numeric(4,2) NOT NULL CHECK (score >= 0 AND score <= 10),
  correct_count integer NOT NULL CHECK (correct_count >= 0),
  total_questions integer NOT NULL CHECK (total_questions > 0),
  time_spent_seconds integer NOT NULL DEFAULT 0 CHECK (time_spent_seconds >= 0),
  user_answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  submitted_at timestamptz NOT NULL DEFAULT now()
);

-- Chỉ mục tối ưu tra cứu lịch sử làm bài của học sinh và thống kê theo đề
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_resource
  ON public.quiz_attempts (user_id, resource_id);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_resource
  ON public.quiz_attempts (resource_id);

-- ============================================================================
-- PHẦN 3: BẬT RLS & PHÂN QUYỀN BẢO MẬT CHO BẢNG quiz_attempts
-- ============================================================================

ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;

-- Cấp quyền mức bảng cho vai trò authenticated (kết hợp kiểm soát chặt qua RLS)
GRANT SELECT, INSERT ON public.quiz_attempts TO authenticated;

-- Học sinh xem kết quả của chính mình; Admin (active) xem toàn bộ để thống kê
DROP POLICY IF EXISTS "quiz_attempts_select_own_or_admin" ON public.quiz_attempts;
CREATE POLICY "quiz_attempts_select_own_or_admin"
  ON public.quiz_attempts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

-- Học sinh đã đăng nhập được phép lưu bài làm của chính mình trên đề đã xuất bản (hoặc Admin thử đề)
DROP POLICY IF EXISTS "quiz_attempts_insert_own" ON public.quiz_attempts;
CREATE POLICY "quiz_attempts_insert_own"
  ON public.quiz_attempts FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM public.resources r
      WHERE r.id = quiz_attempts.resource_id
        AND (r.is_published = true OR public.is_admin())
    )
  );
