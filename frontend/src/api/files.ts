import type { FilePurpose } from './types';

// Ограничения из api-contract.md, раздел 5.
export const FILE_RULES: Record<FilePurpose, { ext: string[]; maxMb: number }> = {
  image: { ext: ['jpg', 'jpeg', 'png'], maxMb: 10 },
  table: { ext: ['csv', 'xlsx'], maxMb: 10 },
  document: { ext: ['pdf', 'docx', 'txt'], maxMb: 20 },
};

export const ext = (name: string) => name.split('.').pop()?.toLowerCase() ?? '';

export function purposeFor(file: File, allowed: FilePurpose[]): FilePurpose | null {
  return allowed.find((p) => FILE_RULES[p].ext.includes(ext(file.name))) ?? null;
}

/** Проверка до отправки: возвращает текст ошибки или null. */
export function checkFile(file: File, purpose: FilePurpose): string | null {
  const r = FILE_RULES[purpose];
  if (!r.ext.includes(ext(file.name))) return `«${file.name}»: допустимы ${r.ext.map((e) => '.' + e).join(', ')}`;
  if (file.size > r.maxMb * 1024 * 1024) return `«${file.name}» больше ${r.maxMb} МБ`;
  return null;
}

export const acceptFor = (ps: FilePurpose[]) => ps.flatMap((p) => FILE_RULES[p].ext.map((e) => '.' + e)).join(',');

export function formatSize(b: number) {
  if (b < 1024) return `${b} Б`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} КБ`;
  return `${(b / 1024 / 1024).toFixed(1)} МБ`;
}
