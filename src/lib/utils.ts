import type { Resource } from '../types/database'
import { ORIGIN_TYPE_LABELS } from '../types/database'

/**
 * Chuyển chuỗi tiếng Việt có dấu thành slug không dấu (vd: "Vật lí 11" -> "vat-li-11")
 */
export function slugifyVietnamese(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Trích xuất URL nhúng youtube-nocookie.com từ các định dạng link YouTube phổ biến
 */
export function toYoutubeEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim())
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    let videoId = ''

    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] ?? ''
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') ?? ''
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/')[2] ?? ''
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] ?? ''
      } else if (parsed.pathname.startsWith('/live/')) {
        videoId = parsed.pathname.split('/')[2] ?? ''
      }
    }

    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return null
    }

    return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`
  } catch {
    return null
  }
}

/**
 * Chuyển đổi link Google Drive / PDF sang URL xem trước an toàn trong iframe (nếu hỗ trợ)
 */
export function toDocumentPreviewUrl(rawUrl: string): string | null {
  try {
    const trimmed = rawUrl.trim()
    const parsed = new URL(trimmed)
    const host = parsed.hostname.toLowerCase()

    // Google Drive file: /file/d/<id>/view -> /file/d/<id>/preview
    if (host === 'drive.google.com') {
      const match = parsed.pathname.match(/\/file\/d\/([^/]+)/)
      if (match?.[1]) {
        return `https://drive.google.com/file/d/${match[1]}/preview`
      }
      const idParam = parsed.searchParams.get('id')
      if (idParam) {
        return `https://drive.google.com/file/d/${idParam}/preview`
      }
    }

    // Google Docs / Slides / Sheets
    if (host === 'docs.google.com' && !parsed.pathname.includes('/forms/')) {
      if (parsed.pathname.includes('/edit')) {
        return trimmed.replace(/\/edit.*$/, '/preview')
      }
      return trimmed
    }

    // Tệp PDF trực tiếp (bao gồm Supabase Storage public URL)
    if (parsed.pathname.toLowerCase().endsWith('.pdf')) {
      return trimmed
    }

    return null
  } catch {
    return null
  }
}

/**
 * Chuyển đổi link Google Forms sang URL nhúng nếu có thể
 */
export function toGoogleFormEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim())
    const host = parsed.hostname.toLowerCase()

    if (host === 'docs.google.com' && parsed.pathname.includes('/forms/')) {
      if (!parsed.searchParams.has('embedded')) {
        parsed.searchParams.set('embedded', 'true')
      }
      return parsed.toString()
    }
    return null
  } catch {
    return null
  }
}

/**
 * Định dạng 1 dòng ghi chú nguồn gốc tinh tế dưới mỗi học liệu (không lộ email)
 */
export function formatOriginLine(resource: Pick<
  Resource,
  'origin_type' | 'author_name' | 'author_class' | 'mentor_name' | 'source_reference'
>): string {
  const parts: string[] = [ORIGIN_TYPE_LABELS[resource.origin_type]]

  if (resource.author_name?.trim()) {
    const authorLabel = resource.author_class?.trim()
      ? `${resource.author_name.trim()} (${resource.author_class.trim()})`
      : resource.author_name.trim()
    parts.push(`Thực hiện: ${authorLabel}`)
  }

  if (resource.mentor_name?.trim()) {
    parts.push(`GV hướng dẫn: ${resource.mentor_name.trim()}`)
  }

  if (resource.source_reference?.trim()) {
    parts.push(`Nguồn: ${resource.source_reference.trim()}`)
  }

  return parts.join(' • ')
}

const BLOCKED_EXTENSIONS = ['.html', '.htm', '.js', '.mjs', '.cjs', '.svg']
const ALLOWED_IMAGE_MIME_TYPES = ['image/webp', 'image/jpeg', 'image/png']

export function validateSafeUploadFile(file: File): {
  valid: boolean
  kind?: 'image' | 'pdf'
  error?: string
} {
  const lowerName = file.name.toLowerCase()
  if (BLOCKED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
    return {
      valid: false,
      error: 'Không cho phép tải lên tệp mã thực thi hoặc SVG (.html, .js, .svg).',
    }
  }

  if (file.type === 'application/pdf' || lowerName.endsWith('.pdf')) {
    if (file.size > 10 * 1024 * 1024) {
      return { valid: false, error: 'Tệp PDF vượt quá giới hạn 10 MB.' }
    }
    return { valid: true, kind: 'pdf' }
  }

  if (
    ALLOWED_IMAGE_MIME_TYPES.includes(file.type) ||
    /\.(webp|jpe?g|png)$/i.test(lowerName)
  ) {
    if (file.size > 20 * 1024 * 1024) {
      return { valid: false, error: 'Ảnh gốc quá lớn (tối đa 20 MB trước khi nén).' }
    }
    return { valid: true, kind: 'image' }
  }

  return {
    valid: false,
    error: 'Chỉ hỗ trợ tải lên ảnh (WebP, PNG, JPG) hoặc tài liệu PDF.',
  }
}

/**
 * Nén ảnh sang định dạng WebP (chiều ngang tối đa 1600px, chất lượng 0.82) bằng Canvas trên trình duyệt
 */
export async function compressImageToWebP(
  file: File,
  maxWidth = 1600,
  quality = 0.82,
): Promise<File> {
  const imageUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error('Không thể đọc tệp ảnh để nén.'))
      element.src = imageUrl
    })

    const targetWidth = img.naturalWidth > maxWidth ? maxWidth : img.naturalWidth
    const scale = targetWidth / img.naturalWidth
    const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ Canvas 2D để nén ảnh.')
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight)

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result)
          } else {
            reject(new Error('Không thể chuyển đổi ảnh sang định dạng WebP.'))
          }
        },
        'image/webp',
        quality,
      )
    })

    const baseName = slugifyVietnamese(file.name.replace(/\.[^.]+$/, '')) || 'image'
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
  } finally {
    URL.revokeObjectURL(imageUrl)
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}
