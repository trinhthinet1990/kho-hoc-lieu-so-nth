export interface FullNameValidationResult {
  valid: boolean
  normalized: string
  error: string | null
}

/**
 * Bỏ khoảng trắng thừa ở đầu, cuối và giữa các từ trong họ tên.
 */
export function normalizeFullName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

/**
 * Kiểm tra họ tên thật: không trống, không chứa ký tự '@', có tối thiểu 2 từ.
 */
export function validateRealFullName(raw: string): FullNameValidationResult {
  const normalized = normalizeFullName(raw)

  if (!normalized) {
    return {
      valid: false,
      normalized,
      error: 'Vui lòng nhập đầy đủ họ và tên thật.',
    }
  }

  if (normalized.includes('@')) {
    return {
      valid: false,
      normalized,
      error: 'Họ và tên không được chứa ký tự @ hoặc địa chỉ email.',
    }
  }

  const words = normalized.split(' ').filter(Boolean)
  if (words.length < 2) {
    return {
      valid: false,
      normalized,
      error: 'Vui lòng nhập đầy đủ họ và tên (tối thiểu 2 từ, có dấu cách ngăn cách).',
    }
  }

  return {
    valid: true,
    normalized,
    error: null,
  }
}
