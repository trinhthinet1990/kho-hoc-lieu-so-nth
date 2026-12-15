-- ============================================================================
-- DỰ ÁN: KHO HỌC LIỆU SỐ ĐA MÔN & HƯỚNG DẪN HỌC SINH ỨNG DỤNG AI (SKKN THPT)
-- Tệp: schema-complete.sql
-- Phiên bản: Chuẩn chốt (8 bảng cốt lõi + 2 kho Storage + RLS + Trigger)
-- Cách chạy: Dán toàn bộ vào Supabase Dashboard -> SQL Editor -> Nhấn Run
-- Lưu ý: Khuyến nghị chạy trên dự án Supabase mới. Nếu đã từng chạy bản nháp
--        cũ trước đó, hãy xóa các bảng cũ trước khi chạy tệp này.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- PHẦN 1: KHỞI TẠO 8 BẢNG DỮ LIỆU CỐT LÕI
-- ============================================================================

-- 1. Bảng môn học (4 môn trọng tâm: Vật lí, Lịch sử, Tiếng Anh, Tin học; dễ mở rộng)
CREATE TABLE IF NOT EXISTS public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  icon text,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Bảng chủ đề / chương (phân theo môn và khối lớp 10, 11, 12; trọng tâm lớp 11)
CREATE TABLE IF NOT EXISTS public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  grade smallint NOT NULL DEFAULT 11 CHECK (grade IN (10, 11, 12)),
  slug text NOT NULL,
  title text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_id, grade, slug)
);

-- 3. Bảng bài học (thuộc một chủ đề / chương)
CREATE TABLE IF NOT EXISTS public.lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  slug text NOT NULL,
  title text NOT NULL,
  summary text,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (topic_id, slug)
);

-- 4. Bảng hồ sơ người dùng (gắn 1-1 với Supabase Auth - đăng nhập Google)
-- 3 vai trò: student, reviewer (GV bộ môn), admin
-- 3 trạng thái: pending (chờ duyệt), active (đã duyệt), locked (bị khóa)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text,
  avatar_url text,
  school_name text,
  class_name text,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'reviewer', 'admin')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'locked')),
  approved_at timestamptz,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Bảng phân công môn cho Reviewer (Giáo viên bộ môn chỉ duyệt đúng môn được giao)
CREATE TABLE IF NOT EXISTS public.reviewer_subjects (
  reviewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reviewer_id, subject_id)
);

-- 6. Bảng học liệu chính thức (hiển thị công khai khi is_published = true)
-- Hỗ trợ cả học liệu gắn bài học (lesson_id NOT NULL) và đề kiểm tra cấp môn (lesson_id IS NULL)
CREATE TABLE IF NOT EXISTS public.resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  lesson_id uuid REFERENCES public.lessons(id) ON DELETE CASCADE,
  grade smallint NOT NULL DEFAULT 11 CHECK (grade IN (10, 11, 12)),
  title text NOT NULL,
  description text,
  resource_type text NOT NULL CHECK (
    resource_type IN (
      'sketchnote',      -- Ảnh Sketchnote, infographic, sơ đồ tư duy (WebP)
      'document',        -- Tài liệu PDF, tóm tắt, phiếu học tập
      'video',           -- Video bài giảng (link YouTube)
      'game',            -- Trò chơi học tập (HTML5)
      'simulation',      -- Mô phỏng thí nghiệm / thuật toán (Vật lí, Tin học)
      'interactive_app', -- Ứng dụng luyện tập tương tác (Tiếng Anh...)
      'quiz',            -- Bài tập & kiểm tra (15p, thường xuyên, giữa kì, cuối kì)
      'other'            -- Sản phẩm học tập số khác
    )
  ),
  submission_group text NOT NULL DEFAULT 'link' CHECK (
    submission_group IN ('static', 'link', 'executable')
  ),
  -- Thông tin dành cho bài kiểm tra (chỉ điền khi resource_type = 'quiz')
  assessment_type text CHECK (
    assessment_type IS NULL OR assessment_type IN (
      'practice',  -- Luyện tập củng cố theo bài
      'quiz_15m',  -- Kiểm tra 15 phút
      'regular',   -- Kiểm tra thường xuyên
      'midterm',   -- Ôn tập / Kiểm tra giữa kì
      'final'      -- Ôn tập / Kiểm tra định kì / cuối kì
    )
  ),
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes > 0),
  semester smallint CHECK (semester IS NULL OR semester IN (1, 2)),
  url text NOT NULL,
  thumbnail_url text,
  -- Khai báo nguồn gốc độc lập (không mặc định người gửi là tác giả)
  origin_type text NOT NULL DEFAULT 'teacher_authored' CHECK (
    origin_type IN (
      'student_self',       -- 1. Học sinh tự thực hiện
      'teacher_authored',   -- 2. Giáo viên tự biên soạn
      'student_guided',     -- 3. Học sinh thực hiện dưới sự hướng dẫn của giáo viên
      'co_created',         -- 4. Giáo viên và học sinh cùng thực hiện
      'external_reference'  -- 5. Học liệu tham khảo từ nguồn khác
    )
  ),
  author_name text,
  author_class text,
  mentor_name text,
  source_reference text,
  is_ai_assisted boolean NOT NULL DEFAULT false,
  ai_tools text,
  -- Lưu tách biệt người gửi, người thẩm định chuyên môn và người tạo/xuất bản
  submitted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Bảng hàng chờ đóng góp & thẩm định học liệu (tách biệt hoàn toàn với bảng resources)
-- Quy trình 5 trạng thái: pending_review -> content_approved / needs_revision / rejected -> published
CREATE TABLE IF NOT EXISTS public.resource_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submitted_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  lesson_id uuid REFERENCES public.lessons(id) ON DELETE CASCADE,
  grade smallint NOT NULL DEFAULT 11 CHECK (grade IN (10, 11, 12)),
  title text NOT NULL,
  description text NOT NULL,
  resource_type text NOT NULL CHECK (
    resource_type IN (
      'sketchnote',
      'document',
      'video',
      'game',
      'simulation',
      'interactive_app',
      'quiz',
      'other'
    )
  ),
  submission_group text NOT NULL CHECK (
    submission_group IN ('static', 'link', 'executable')
  ),
  assessment_type text CHECK (
    assessment_type IS NULL OR assessment_type IN (
      'practice', 'quiz_15m', 'regular', 'midterm', 'final'
    )
  ),
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes > 0),
  semester smallint CHECK (semester IS NULL OR semester IN (1, 2)),
  -- Đường dẫn liên kết hoặc đường dẫn tệp trong kho riêng tư (phải có ít nhất 1 trong 2)
  external_url text,
  storage_path text,
  file_name text,
  file_mime_type text,
  -- Khai báo nguồn gốc độc lập
  origin_type text NOT NULL CHECK (
    origin_type IN (
      'student_self',
      'teacher_authored',
      'student_guided',
      'co_created',
      'external_reference'
    )
  ),
  author_name text NOT NULL,
  author_class text,
  allow_show_class boolean NOT NULL DEFAULT true,
  mentor_name text,
  source_reference text,
  is_ai_assisted boolean NOT NULL DEFAULT false,
  ai_tools text,
  ai_process_note text,
  pledge_confirmed boolean NOT NULL DEFAULT false CHECK (pledge_confirmed = true),
  -- Trạng thái thẩm định 2 bước
  status text NOT NULL DEFAULT 'pending_review' CHECK (
    status IN (
      'pending_review',    -- Chờ Reviewer bộ môn kiểm tra chuyên môn
      'content_approved',  -- Đạt chuyên môn, chờ Admin kiểm tra kỹ thuật & xuất bản
      'needs_revision',    -- Yêu cầu chỉnh sửa kèm nhận xét
      'rejected',          -- Không đạt, không công khai
      'published'          -- Đã xuất bản vào bảng resources
    )
  ),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  reviewer_note text,
  -- Khóa kỹ thuật bắt buộc cho nhóm sản phẩm mã thực thi (HTML5)
  technical_checked boolean NOT NULL DEFAULT false,
  published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at timestamptz,
  admin_note text,
  published_resource_id uuid REFERENCES public.resources(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_submission_has_link_or_file CHECK (
    COALESCE(NULLIF(btrim(external_url), ''), NULLIF(btrim(storage_path), '')) IS NOT NULL
  ),
  CONSTRAINT chk_executable_requires_tech_check CHECK (
    status <> 'published' OR submission_group <> 'executable' OR technical_checked = true
  )
);

-- 8. Bảng tiến trình học tập cơ bản của học sinh (chỉ gồm 2 trạng thái: accessed và completed)
CREATE TABLE IF NOT EXISTS public.progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'accessed' CHECK (status IN ('accessed', 'completed')),
  first_accessed_at timestamptz NOT NULL DEFAULT now(),
  last_accessed_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, resource_id)
);

-- ============================================================================
-- PHẦN 2: CHỈ MỤC (INDEXES) TỐI ƯU TRUY VẤN
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_topics_subject_grade_order
  ON public.topics (subject_id, grade, sort_order);

CREATE INDEX IF NOT EXISTS idx_lessons_topic_order
  ON public.lessons (topic_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_profiles_role_status
  ON public.profiles (role, status);

CREATE INDEX IF NOT EXISTS idx_reviewer_subjects_subject
  ON public.reviewer_subjects (subject_id);

CREATE INDEX IF NOT EXISTS idx_resources_subject_grade_type
  ON public.resources (subject_id, grade, resource_type);

CREATE INDEX IF NOT EXISTS idx_resources_lesson_order
  ON public.resources (lesson_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_resources_published
  ON public.resources (is_published);

CREATE INDEX IF NOT EXISTS idx_submissions_subject_status
  ON public.resource_submissions (subject_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_submissions_submitter
  ON public.resource_submissions (submitted_by, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_submissions_storage_path
  ON public.resource_submissions (storage_path)
  WHERE storage_path IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_progress_user_status
  ON public.progress (user_id, status);

CREATE INDEX IF NOT EXISTS idx_progress_resource
  ON public.progress (resource_id);

-- ============================================================================
-- PHẦN 3: HÀM KIỂM TRA QUYỀN & TRIGGER BẢO VỆ DỮ LIỆU
-- ============================================================================

-- 3.1. Tự động cập nhật cột updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 3.2. Kiểm tra Admin đang hoạt động (dùng SECURITY DEFINER để tránh đệ quy RLS)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND status = 'active'
  );
$$;

-- 3.3. Kiểm tra tài khoản đã được phê duyệt (active)
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND status = 'active'
  );
$$;

-- 3.4. Kiểm tra Reviewer đang hoạt động VÀ đúng môn được phân công
CREATE OR REPLACE FUNCTION public.is_reviewer_for_subject(p_subject_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.reviewer_subjects rs ON rs.reviewer_id = p.id
    WHERE p.id = auth.uid()
      AND p.role = 'reviewer'
      AND p.status = 'active'
      AND rs.subject_id = p_subject_id
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.is_active_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.is_reviewer_for_subject(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_reviewer_for_subject(uuid) TO anon, authenticated;

-- 3.5. Tự động tạo hồ sơ khi tài khoản Google đăng nhập lần đầu (ép cứng student + pending)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, role, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      split_part(COALESCE(NEW.email, ''), '@', 1)
    ),
    COALESCE(
      NEW.raw_user_meta_data ->> 'avatar_url',
      NEW.raw_user_meta_data ->> 'picture'
    ),
    'student',
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 3.6. Chặn người dùng tự nâng quyền (role) hoặc tự duyệt tài khoản (status)
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin')
     OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
     OR public.is_admin() THEN
    IF NEW.status = 'active' AND OLD.status IS DISTINCT FROM 'active' THEN
      NEW.approved_at = COALESCE(NEW.approved_at, now());
      NEW.approved_by = COALESCE(NEW.approved_by, auth.uid());
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
     OR NEW.approved_by IS DISTINCT FROM OLD.approved_by THEN
    RAISE EXCEPTION 'Bạn không có quyền thay đổi vai trò, email hoặc trạng thái tài khoản.';
  END IF;

  RETURN NEW;
END;
$$;

-- 3.7. Bảo vệ luồng xét duyệt 2 bước trên bảng resource_submissions
CREATE OR REPLACE FUNCTION public.enforce_submission_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Admin hoặc thao tác trực tiếp từ SQL Editor có toàn quyền điều phối
  IF current_user IN ('postgres', 'supabase_admin')
     OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
     OR public.is_admin() THEN
    IF TG_OP = 'UPDATE' THEN
      IF NEW.status IN ('content_approved', 'needs_revision', 'rejected')
         AND NEW.status IS DISTINCT FROM OLD.status
         AND NEW.reviewed_by IS NULL THEN
        NEW.reviewed_by = auth.uid();
        NEW.reviewed_at = now();
      END IF;
      IF NEW.status = 'published' AND OLD.status IS DISTINCT FROM 'published' THEN
        NEW.published_by = COALESCE(NEW.published_by, auth.uid());
        NEW.published_at = COALESCE(NEW.published_at, now());
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- Khi người gửi tạo mới: luôn ép trạng thái chờ duyệt và xóa sạch các trường quản trị
  IF TG_OP = 'INSERT' THEN
    NEW.submitted_by = auth.uid();
    NEW.status = 'pending_review';
    NEW.reviewed_by = NULL;
    NEW.reviewed_at = NULL;
    NEW.reviewer_note = NULL;
    NEW.technical_checked = false;
    NEW.published_by = NULL;
    NEW.published_at = NULL;
    NEW.admin_note = NULL;
    NEW.published_resource_id = NULL;
    RETURN NEW;
  END IF;

  -- Khi cập nhật (UPDATE): tách bạch tuyệt đối quyền Reviewer và quyền Người gửi
  IF TG_OP = 'UPDATE' THEN
    -- Nhánh 1: Reviewer duyệt bài thuộc môn được phân công (không tự duyệt bài của mình)
    IF public.is_reviewer_for_subject(OLD.subject_id) AND OLD.submitted_by <> auth.uid() THEN
      IF OLD.status = 'published' THEN
        RAISE EXCEPTION 'Không thể chỉnh sửa bài đã được xuất bản.';
      END IF;
      IF NEW.status NOT IN ('content_approved', 'needs_revision', 'rejected') THEN
        RAISE EXCEPTION 'Reviewer chỉ được chọn: Đạt yêu cầu, Yêu cầu chỉnh sửa hoặc Không đạt.';
      END IF;
      -- Khóa không cho Reviewer sửa nội dung, tệp đính kèm hay thông tin xuất bản
      IF NEW.submitted_by IS DISTINCT FROM OLD.submitted_by
         OR NEW.subject_id IS DISTINCT FROM OLD.subject_id
         OR NEW.lesson_id IS DISTINCT FROM OLD.lesson_id
         OR NEW.grade IS DISTINCT FROM OLD.grade
         OR NEW.title IS DISTINCT FROM OLD.title
         OR NEW.description IS DISTINCT FROM OLD.description
         OR NEW.resource_type IS DISTINCT FROM OLD.resource_type
         OR NEW.submission_group IS DISTINCT FROM OLD.submission_group
         OR NEW.external_url IS DISTINCT FROM OLD.external_url
         OR NEW.storage_path IS DISTINCT FROM OLD.storage_path
         OR NEW.origin_type IS DISTINCT FROM OLD.origin_type
         OR NEW.author_name IS DISTINCT FROM OLD.author_name
         OR NEW.technical_checked IS DISTINCT FROM OLD.technical_checked
         OR NEW.published_by IS DISTINCT FROM OLD.published_by
         OR NEW.published_at IS DISTINCT FROM OLD.published_at
         OR NEW.admin_note IS DISTINCT FROM OLD.admin_note
         OR NEW.published_resource_id IS DISTINCT FROM OLD.published_resource_id THEN
        RAISE EXCEPTION 'Reviewer chỉ được cập nhật trạng thái thẩm định và nhận xét chuyên môn.';
      END IF;

      NEW.reviewed_by = auth.uid();
      NEW.reviewed_at = now();
      RETURN NEW;
    END IF;

    -- Nhánh 2: Người gửi sửa lại bài của chính mình khi đang chờ duyệt hoặc cần chỉnh sửa
    IF OLD.submitted_by = auth.uid() THEN
      IF OLD.status NOT IN ('pending_review', 'needs_revision') THEN
        RAISE EXCEPTION 'Chỉ có thể chỉnh sửa sản phẩm khi đang Chờ duyệt hoặc Cần chỉnh sửa.';
      END IF;
      -- Khi gửi lại sau chỉnh sửa, luôn đưa về trạng thái chờ duyệt
      NEW.submitted_by = OLD.submitted_by;
      NEW.status = 'pending_review';
      NEW.reviewed_by = OLD.reviewed_by;
      NEW.reviewed_at = OLD.reviewed_at;
      NEW.reviewer_note = OLD.reviewer_note;
      NEW.technical_checked = false;
      NEW.published_by = NULL;
      NEW.published_at = NULL;
      NEW.admin_note = OLD.admin_note;
      NEW.published_resource_id = NULL;
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Bạn không có quyền cập nhật sản phẩm này.';
  END IF;

  RETURN NEW;
END;
$$;

-- 3.8. Đồng bộ mốc thời gian cho bảng tiến trình
CREATE OR REPLACE FUNCTION public.sync_progress_timestamps()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.last_accessed_at = now();
  NEW.updated_at = now();

  IF NEW.status = 'completed' THEN
    NEW.completed_at = COALESCE(NEW.completed_at, now());
  ELSE
    NEW.completed_at = NULL;
  END IF;

  RETURN NEW;
END;
$$;

-- Gắn Trigger vào các bảng
DROP TRIGGER IF EXISTS trg_subjects_updated_at ON public.subjects;
CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_topics_updated_at ON public.topics;
CREATE TRIGGER trg_topics_updated_at
  BEFORE UPDATE ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_lessons_updated_at ON public.lessons;
CREATE TRIGGER trg_lessons_updated_at
  BEFORE UPDATE ON public.lessons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_protect_fields ON public.profiles;
CREATE TRIGGER trg_profiles_protect_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_sensitive_fields();

DROP TRIGGER IF EXISTS trg_resources_updated_at ON public.resources;
CREATE TRIGGER trg_resources_updated_at
  BEFORE UPDATE ON public.resources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_submissions_updated_at ON public.resource_submissions;
CREATE TRIGGER trg_submissions_updated_at
  BEFORE UPDATE ON public.resource_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_submissions_enforce_rules ON public.resource_submissions;
CREATE TRIGGER trg_submissions_enforce_rules
  BEFORE INSERT OR UPDATE ON public.resource_submissions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_submission_rules();

DROP TRIGGER IF EXISTS trg_progress_sync_timestamps ON public.progress;
CREATE TRIGGER trg_progress_sync_timestamps
  BEFORE INSERT OR UPDATE ON public.progress
  FOR EACH ROW EXECUTE FUNCTION public.sync_progress_timestamps();

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- PHẦN 4: BẬT ROW LEVEL SECURITY (RLS) & CHÍNH SÁCH PHÂN QUYỀN
-- ============================================================================

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviewer_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.progress ENABLE ROW LEVEL SECURITY;

-- 4.1. subjects
DROP POLICY IF EXISTS "subjects_select_public" ON public.subjects;
CREATE POLICY "subjects_select_public"
  ON public.subjects FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "subjects_admin_all" ON public.subjects;
CREATE POLICY "subjects_admin_all"
  ON public.subjects FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4.2. topics
DROP POLICY IF EXISTS "topics_select_public" ON public.topics;
CREATE POLICY "topics_select_public"
  ON public.topics FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      is_published = true
      AND EXISTS (
        SELECT 1 FROM public.subjects s
        WHERE s.id = topics.subject_id AND s.is_published = true
      )
    )
  );

DROP POLICY IF EXISTS "topics_admin_all" ON public.topics;
CREATE POLICY "topics_admin_all"
  ON public.topics FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4.3. lessons
DROP POLICY IF EXISTS "lessons_select_public" ON public.lessons;
CREATE POLICY "lessons_select_public"
  ON public.lessons FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      is_published = true
      AND EXISTS (
        SELECT 1
        FROM public.topics t
        JOIN public.subjects s ON s.id = t.subject_id
        WHERE t.id = lessons.topic_id
          AND t.is_published = true
          AND s.is_published = true
      )
    )
  );

DROP POLICY IF EXISTS "lessons_admin_all" ON public.lessons;
CREATE POLICY "lessons_admin_all"
  ON public.lessons FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4.4. profiles (Reviewer không xem được danh sách tài khoản học sinh)
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_admin" ON public.profiles;
CREATE POLICY "profiles_update_admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4.5. reviewer_subjects
DROP POLICY IF EXISTS "reviewer_subjects_select_own_or_admin" ON public.reviewer_subjects;
CREATE POLICY "reviewer_subjects_select_own_or_admin"
  ON public.reviewer_subjects FOR SELECT
  TO authenticated
  USING (reviewer_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "reviewer_subjects_admin_all" ON public.reviewer_subjects;
CREATE POLICY "reviewer_subjects_admin_all"
  ON public.reviewer_subjects FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4.6. resources (chỉ Admin được thêm/sửa/xóa/xuất bản)
DROP POLICY IF EXISTS "resources_select_public" ON public.resources;
CREATE POLICY "resources_select_public"
  ON public.resources FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      is_published = true
      AND EXISTS (
        SELECT 1 FROM public.subjects s
        WHERE s.id = resources.subject_id AND s.is_published = true
      )
      AND (
        resources.lesson_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.lessons l
          JOIN public.topics t ON t.id = l.topic_id
          WHERE l.id = resources.lesson_id
            AND l.is_published = true
            AND t.is_published = true
        )
      )
    )
  );

DROP POLICY IF EXISTS "resources_admin_all" ON public.resources;
CREATE POLICY "resources_admin_all"
  ON public.resources FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4.7. resource_submissions (tuyệt đối ẩn với khách chưa đăng nhập)
DROP POLICY IF EXISTS "submissions_select_scoped" ON public.resource_submissions;
CREATE POLICY "submissions_select_scoped"
  ON public.resource_submissions FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR submitted_by = auth.uid()
    OR public.is_reviewer_for_subject(subject_id)
  );

DROP POLICY IF EXISTS "submissions_insert_active" ON public.resource_submissions;
CREATE POLICY "submissions_insert_active"
  ON public.resource_submissions FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (submitted_by = auth.uid() AND public.is_active_user())
  );

DROP POLICY IF EXISTS "submissions_update_admin" ON public.resource_submissions;
CREATE POLICY "submissions_update_admin"
  ON public.resource_submissions FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "submissions_update_owner" ON public.resource_submissions;
CREATE POLICY "submissions_update_owner"
  ON public.resource_submissions FOR UPDATE
  TO authenticated
  USING (
    submitted_by = auth.uid()
    AND public.is_active_user()
    AND status IN ('pending_review', 'needs_revision')
  )
  WITH CHECK (
    submitted_by = auth.uid()
    AND public.is_active_user()
    AND status = 'pending_review'
  );

DROP POLICY IF EXISTS "submissions_update_reviewer" ON public.resource_submissions;
CREATE POLICY "submissions_update_reviewer"
  ON public.resource_submissions FOR UPDATE
  TO authenticated
  USING (
    public.is_reviewer_for_subject(subject_id)
    AND submitted_by <> auth.uid()
    AND status <> 'published'
  )
  WITH CHECK (
    public.is_reviewer_for_subject(subject_id)
    AND submitted_by <> auth.uid()
    AND status IN ('content_approved', 'needs_revision', 'rejected')
  );

DROP POLICY IF EXISTS "submissions_delete_owner_or_admin" ON public.resource_submissions;
CREATE POLICY "submissions_delete_owner_or_admin"
  ON public.resource_submissions FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    OR (
      submitted_by = auth.uid()
      AND public.is_active_user()
      AND status IN ('pending_review', 'needs_revision')
    )
  );

-- 4.8. progress (chỉ học sinh active xem/sửa tiến trình của chính mình; Admin xem thống kê)
DROP POLICY IF EXISTS "progress_select_own_or_admin" ON public.progress;
CREATE POLICY "progress_select_own_or_admin"
  ON public.progress FOR SELECT
  TO authenticated
  USING (
    (auth.uid() = user_id AND public.is_active_user())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "progress_insert_own_active" ON public.progress;
CREATE POLICY "progress_insert_own_active"
  ON public.progress FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_active_user()
    AND EXISTS (
      SELECT 1 FROM public.resources r
      WHERE r.id = progress.resource_id AND r.is_published = true
    )
  );

DROP POLICY IF EXISTS "progress_update_own_active" ON public.progress;
CREATE POLICY "progress_update_own_active"
  ON public.progress FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND public.is_active_user())
  WITH CHECK (auth.uid() = user_id AND public.is_active_user());

-- ============================================================================
-- PHẦN 5: KHỞI TẠO 2 KHO LƯU TRỮ TỆP (SUPABASE STORAGE) & PHÂN QUYỀN
-- Chặn hoàn toàn .html, .js, .svg ngay ở tầng lưu trữ (chỉ cho ảnh & PDF ở GĐ 1)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'submissions-private',
    'submissions-private',
    false,
    10485760,
    ARRAY['image/webp', 'image/jpeg', 'image/png', 'application/pdf']
  ),
  (
    'materials-public',
    'materials-public',
    true,
    10485760,
    ARRAY['image/webp', 'image/jpeg', 'image/png', 'application/pdf']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Quyền trên kho riêng tư submissions-private (tệp lưu theo đường dẫn: {user_id}/{ten-tep})
DROP POLICY IF EXISTS "kho_private_upload_active" ON storage.objects;
CREATE POLICY "kho_private_upload_active"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'submissions-private'
    AND public.is_active_user()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "kho_private_read_scoped" ON storage.objects;
CREATE POLICY "kho_private_read_scoped"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'submissions-private'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
      OR EXISTS (
        SELECT 1
        FROM public.resource_submissions rs
        WHERE rs.storage_path = name
          AND public.is_reviewer_for_subject(rs.subject_id)
      )
    )
  );

DROP POLICY IF EXISTS "kho_private_delete_owner_or_admin" ON storage.objects;
CREATE POLICY "kho_private_delete_owner_or_admin"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'submissions-private'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- Quyền trên kho công khai materials-public (ai cũng xem được; chỉ Admin ghi/sửa/xóa)
DROP POLICY IF EXISTS "kho_public_read_all" ON storage.objects;
CREATE POLICY "kho_public_read_all"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'materials-public');

DROP POLICY IF EXISTS "kho_public_admin_insert" ON storage.objects;
CREATE POLICY "kho_public_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'materials-public' AND public.is_admin());

DROP POLICY IF EXISTS "kho_public_admin_update" ON storage.objects;
CREATE POLICY "kho_public_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'materials-public' AND public.is_admin())
  WITH CHECK (bucket_id = 'materials-public' AND public.is_admin());

DROP POLICY IF EXISTS "kho_public_admin_delete" ON storage.objects;
CREATE POLICY "kho_public_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'materials-public' AND public.is_admin());

-- ============================================================================
-- PHẦN 6: DỮ LIỆU KHỞI TẠO BAN ĐẦU (4 MÔN HỌC TRỌNG TÂM)
-- ============================================================================

INSERT INTO public.subjects (slug, name, description, icon, sort_order, is_published)
VALUES
  ('vat-li', 'Vật lí', 'Học liệu số, sketchnote, video, mô phỏng thí nghiệm và bài kiểm tra môn Vật lí THPT.', 'atom', 1, true),
  ('lich-su', 'Lịch sử', 'Học liệu số, sketchnote, video tư liệu, trò chơi ôn tập và bài kiểm tra môn Lịch sử THPT.', 'landmark', 2, true),
  ('tieng-anh', 'Tiếng Anh', 'Học liệu số, sketchnote, ứng dụng luyện tập tương tác, game từ vựng và bài kiểm tra môn Tiếng Anh THPT.', 'languages', 3, true),
  ('tin-hoc', 'Tin học', 'Học liệu số, sketchnote, video bài giảng, mô phỏng thuật toán và bài kiểm tra môn Tin học THPT.', 'code', 4, true)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- PHẦN 7: CẤP QUYỀN ADMIN BAN ĐẦU (CHẠY RIÊNG SAU KHI ĐĂNG NHẬP GOOGLE LẦN ĐẦU)
-- ============================================================================
-- Sau khi đăng nhập Google lần đầu trên web bằng email giáo viên phụ trách,
-- mở lại SQL Editor, chạy 3 dòng lệnh dưới đây (nhớ thay đúng email của bạn):
--
-- UPDATE public.profiles
-- SET role = 'admin', status = 'active', approved_at = now()
-- WHERE email = 'nhap-email-cua-ban@gmail.com';
