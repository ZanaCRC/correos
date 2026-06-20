function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[\p{L}\p{N}]/u.test(ch);
}

const KEYWORDS = [
  'codigo', 'código', 'code', 'verificacion', 'verificación',
  'verification', 'verify', 'otp', 'one-time', 'one time',
  'contraseña', 'password', 'passcode', 'security', 'seguridad',
  'pin', 'access code',
];

export function extractCode(subject: string, text: string): string | null {
  const haystack = `${subject ?? ''}\n${text ?? ''}`;
  const lower = haystack.toLowerCase();

  const kwPositions: { start: number; end: number }[] = [];
  for (const kw of KEYWORDS) {
    const L = kw.length;
    let idx = lower.indexOf(kw);
    while (idx !== -1) {
      if (!isWordChar(lower[idx - 1]) && !isWordChar(lower[idx + L])) {
        kwPositions.push({ start: idx, end: idx + L });
      }
      idx = lower.indexOf(kw, idx + L);
    }
  }

  // Tokens: 4-8 dígitos, o 6-8 alfanuméricos en mayúscula.
  const TOKEN_RE = /\b([0-9]{4,8}|[A-Z0-9]{6,8})\b/g;
  const candidates: { value: string; index: number; score: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(haystack)) !== null) {
    const value = m[1];
    const index = m.index;
    const isDigits = /^[0-9]+$/.test(value);
    if (!isDigits && !/[0-9]/.test(value)) continue; // alfanum sin dígitos: descartar

    let nearest = Infinity;
    for (const k of kwPositions) {
      nearest = Math.min(nearest, Math.abs(k.start - index), Math.abs(k.end - index));
    }

    let score = 0;
    if (nearest <= 50) score += 100;
    else if (nearest <= 120) score += 50;
    if (isDigits && value.length >= 6 && value.length <= 8) score += 30;
    else if (isDigits && value.length >= 4) score += 10;
    else score += 5;
    if (value.length === 4 && /^(19|20)\d{2}$/.test(value)) score -= 20; // posible año

    candidates.push({ value, index, score });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score || a.index - b.index);
  const best = candidates[0];
  if (best.score <= 0) return null;
  // sin contexto de palabra clave, solo aceptar un token "fuerte" de 6-8 dígitos
  if (kwPositions.length === 0 && !/^[0-9]{6,8}$/.test(best.value)) return null;
  return best.value;
}
