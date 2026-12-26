import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  ChevronDown,
  ClipboardCheck,
  GraduationCap,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react'
import { getShortClassBadge } from '../constants/classes'
import { useAuth } from '../contexts/AuthContext'
import { useSubjects } from '../contexts/SubjectsContext'
import { SubjectIcon } from '../lib/icons'
import { isSupabaseConfigured } from '../lib/supabase'
import { ClassOnboardingModal } from './ClassOnboardingModal'

export function Layout({ children }: { children: ReactNode }) {
  const {
    user,
    profile,
    loading: authLoading,
    isAdminActive,
    isReviewerOrAdminActive,
    signInWithGoogle,
    signOut,
  } = useAuth()
  const { subjects, loading: subjectsLoading } = useSubjects()
  const location = useLocation()

  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [mobileSubjectsOpen, setMobileSubjectsOpen] = useState(true)
  const [authBusy, setAuthBusy] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  async function handleLogin() {
    setAuthBusy(true)
    await signInWithGoogle()
    setAuthBusy(false)
  }

  async function handleLogout() {
    setAuthBusy(true)
    await signOut()
    setAuthBusy(false)
  }

  const displayName =
    profile?.full_name?.trim() ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Tài khoản'
  const avatarUrl =
    profile?.avatar_url || (user?.user_metadata?.avatar_url as string | undefined) || null
  const studentClassBadge =
    profile?.role === 'student' ? getShortClassBadge(profile.class_name) : null
  const isProfileRoute = location.pathname === '/ho-so' || location.pathname === '/ca-nhan'

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#F4F7FC] text-slate-900">
      {/* Ánh sáng pastel mờ ở 2 góc nền trang */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 -left-32 z-0 h-96 w-96 rounded-full bg-blue-200/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -right-32 -bottom-32 z-0 h-96 w-96 rounded-full bg-indigo-200/35 blur-3xl"
      />

      <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          {/* Logo & Brand */}
          <Link to="/" className="flex items-center gap-2.5 text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight sm:text-base">
                Kho Học Liệu Số THPT
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Đa môn &amp; Ứng dụng AI tự học
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1.5 md:flex">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `rounded-full px-4 py-2 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              Trang chủ
            </NavLink>

            {/* Dynamic Subjects Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((prev) => !prev)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium transition ${
                  location.pathname.startsWith('/mon/')
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                Môn học
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {dropdownOpen && (
                <div className="absolute left-0 mt-2 w-64 rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl">
                  {subjectsLoading ? (
                    <p className="px-3 py-2 text-xs text-slate-500">Đang tải môn học...</p>
                  ) : subjects.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-slate-500">Chưa có môn học nào.</p>
                  ) : (
                    subjects.map((subject) => (
                      <Link
                        key={subject.id}
                        to={`/mon/${subject.slug}`}
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-blue-700"
                      >
                        <SubjectIcon icon={subject.icon} className="h-4 w-4 shrink-0" />
                        <span className="truncate">{subject.name}</span>
                      </Link>
                    ))
                  )}
                </div>
              )}
            </div>

            <NavLink
              to="/huong-dan-ai"
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Sparkles className="h-4 w-4 text-amber-500" />
              Hướng dẫn dùng AI
            </NavLink>

            {isReviewerOrAdminActive && (
              <NavLink
                to="/duyet-bai"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <ClipboardCheck
                      className={`h-4 w-4 ${isActive ? 'text-white' : 'text-violet-600'}`}
                    />
                    Duyệt bài
                  </>
                )}
              </NavLink>
            )}
          </nav>

          {/* Right Auth & Admin Actions (Desktop) */}
          <div className="hidden items-center gap-2 md:flex">
            {!user ? (
              <button
                type="button"
                onClick={() => void handleLogin()}
                disabled={!isSupabaseConfigured || authLoading || authBusy}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                Đăng nhập bằng Google
              </button>
            ) : (
              <div className="flex items-center gap-2">
                {isAdminActive && (
                  <Link
                    to="/admin"
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                      location.pathname.startsWith('/admin')
                        ? 'bg-slate-900 text-white'
                        : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Quản trị
                  </Link>
                )}

                <Link
                  to="/ho-so"
                  title="Hồ sơ & Lớp học"
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition ${
                    isProfileRoute
                      ? 'border-blue-300 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="h-6 w-6 rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                      <UserIcon className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <span className="max-w-[140px] truncate text-sm font-medium">{displayName}</span>
                  {studentClassBadge && (
                    <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                      {studentClassBadge}
                    </span>
                  )}
                </Link>

                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={authBusy}
                  title="Đăng xuất"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  <LogOut className="h-4 w-4" />
                  Đăng xuất
                </button>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Mở menu điều hướng"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <nav className="space-y-1">
              <NavLink
                to="/"
                end
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `block rounded-xl px-3 py-2.5 text-sm font-medium ${
                    isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                  }`
                }
              >
                Trang chủ
              </NavLink>

              <div>
                <button
                  type="button"
                  onClick={() => setMobileSubjectsOpen((prev) => !prev)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span>Môn học</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      mobileSubjectsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {mobileSubjectsOpen && (
                  <div className="mt-1 space-y-1 pl-3">
                    {subjects.map((subject) => (
                      <Link
                        key={subject.id}
                        to={`/mon/${subject.slug}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                      >
                        <SubjectIcon icon={subject.icon} className="h-4 w-4" />
                        <span>{subject.name}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <NavLink
                to="/huong-dan-ai"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ${
                    isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                  }`
                }
              >
                <Sparkles className="h-4 w-4 text-amber-500" />
                Hướng dẫn dùng AI
              </NavLink>

              {isReviewerOrAdminActive && (
                <NavLink
                  to="/duyet-bai"
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ${
                      isActive
                        ? 'bg-violet-50 text-violet-700'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`
                  }
                >
                  <ClipboardCheck className="h-4 w-4 text-violet-600" />
                  Duyệt bài
                </NavLink>
              )}
            </nav>

            <div className="mt-4 border-t border-slate-200 pt-4">
              {!user ? (
                <button
                  type="button"
                  onClick={() => void handleLogin()}
                  disabled={!isSupabaseConfigured || authLoading || authBusy}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white"
                >
                  <LogIn className="h-4 w-4" />
                  Đăng nhập bằng Google
                </button>
              ) : (
                <div className="space-y-2">
                  <Link
                    to="/ho-so"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl bg-slate-50 p-2.5 hover:bg-slate-100"
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={displayName}
                        className="h-8 w-8 rounded-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                        <UserIcon className="h-4 w-4" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
                        {studentClassBadge && (
                          <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                            {studentClassBadge}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-500">{user.email}</p>
                    </div>
                    <span className="rounded-lg bg-white px-2 py-1 text-xs font-medium text-blue-700 ring-1 ring-slate-200">
                      Hồ sơ
                    </span>
                  </Link>

                  <div className="flex gap-2">
                    {isAdminActive && (
                      <Link
                        to="/admin"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-700 ring-1 ring-emerald-200"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Quản trị
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      disabled={authBusy}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700"
                    >
                      <LogOut className="h-4 w-4" />
                      Đăng xuất
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="relative z-10 flex-1">{children}</main>

      <ClassOnboardingModal />

      <footer className="relative z-10 border-t border-slate-200/80 bg-white/90 py-6 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="font-medium text-slate-700">
            Kho Học Liệu Số Đa Môn THPT — Phục vụ tự học &amp; ứng dụng AI có định hướng
          </p>
          <p>Thiết kế gọn nhẹ, ưu tiên trải nghiệm học tập trên điện thoại và máy tính.</p>
        </div>
      </footer>
    </div>
  )
}
