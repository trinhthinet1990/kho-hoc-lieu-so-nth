-- ============================================================================
-- DỰ ÁN: KHO HỌC LIỆU SỐ ĐA MÔN & HƯỚNG DẪN HỌC SINH ỨNG DỤNG AI (SKKN THPT)
-- Tệp: schema-student-class.sql
-- Mục đích: Bổ sung thông tin xếp lớp học sinh (grade, class_name, student_type),
--           chỉ mục tối ưu tra cứu theo lớp và củng cố RLS/Trigger trên bảng profiles.
-- Cách chạy: Dán toàn bộ vào Supabase Dashboard -> SQL Editor -> Nhấn Run
-- ============================================================================

-- ============================================================================
-- PHẦN 1: BỔ SUNG CỘT & RÀNG BUỘC DỮ LIỆU TRÊN BẢNG public.profiles
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS grade integer,
  ADD COLUMN IF NOT EXISTS class_name text,
  ADD COLUMN IF NOT EXISTS student_type text;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_profiles_grade;

ALTER TABLE public.profiles
  ADD CONSTRAINT chk_profiles_grade
  CHECK (grade IS NULL OR grade IN (10, 11, 12));

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_profiles_student_type;

ALTER TABLE public.profiles
  ADD CONSTRAINT chk_profiles_student_type
  CHECK (student_type IS NULL OR student_type IN ('school', 'free'));

-- ============================================================================
-- PHẦN 2: CHỈ MỤC (INDEXES) LỌC DANH SÁCH HỌC SINH THEO LỚP
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_class_name
  ON public.profiles (class_name);

CREATE INDEX IF NOT EXISTS idx_profiles_grade_class_name
  ON public.profiles (grade, class_name);

-- ============================================================================
-- PHẦN 3: HÀM BẢO VỆ & TRIGGER CHẶN TỰ ĐỔI VAI TRÒ / TRẠNG THÁI
-- ============================================================================

-- Kiểm tra không thay đổi các cột nhạy cảm trong chính sách WITH CHECK (tránh đệ quy RLS)
CREATE OR REPLACE FUNCTION public.is_profile_protected_fields_unchanged(
  p_id uuid,
  p_role text,
  p_status text,
  p_email text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_id
      AND role = p_role
      AND status = p_status
      AND email = p_email
  );
$$;

REVOKE ALL ON FUNCTION public.is_profile_protected_fields_unchanged(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_profile_protected_fields_unchanged(uuid, text, text, text) TO authenticated;

-- Đảm bảo trigger bảo vệ các cột nhạy cảm luôn được gắn trên bảng profiles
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

DROP TRIGGER IF EXISTS trg_profiles_protect_fields ON public.profiles;
CREATE TRIGGER trg_profiles_protect_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_sensitive_fields();

-- ============================================================================
-- PHẦN 4: CẤU HÌNH LẠI CHÍNH SÁCH RLS CHO BẢNG public.profiles
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;

-- Xóa sạch các policy cũ (nếu có) trước khi tạo lại
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_admin" ON public.profiles;

-- 4.1. Người dùng đã đăng nhập xem hồ sơ của chính mình; Admin xem toàn bộ
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

-- 4.2. Người dùng đã đăng nhập tự cập nhật hồ sơ cá nhân (full_name, school_name, grade, class_name, student_type)
--      nhưng tuyệt đối không thể tự đổi role, status hoặc email
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND public.is_profile_protected_fields_unchanged(id, role, status, email)
  );

-- 4.3. Quản trị viên (admin đang active) được quyền cập nhật thông tin lớp và tài khoản của mọi người dùng
CREATE POLICY "profiles_update_admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
