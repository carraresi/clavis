// Accept common mail formatting without truncating longer or ambiguous codes.
export function emailCode (input: string): string | undefined {
  const digits = input.replace(/[\s-]/g, '')
  return /^\d{0,6}$/.test(digits) ? digits : undefined
}

export function validEmail (input: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim())
}
