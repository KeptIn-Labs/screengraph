/** Position of a field in a file: map keys and list indexes from the root. */
export type FieldPath = (string | number)[];

export interface Finding {
  /** Path relative to the root of the graph. */
  file: string;
  line?: number | undefined;
  level: 'error' | 'warning';
  code: string;
  /** Path of the field, or `-` when the finding is about the whole file. */
  field: string;
  problem: string;
  fix: string;
}

export function fieldName(path: FieldPath): string {
  if (path.length === 0) return '-';
  return path
    .map((key, index) => {
      if (typeof key === 'number') return `[${key}]`;
      if (!/^[\w-]+$/.test(key)) return `[${JSON.stringify(key)}]`;
      return index === 0 ? key : `.${key}`;
    })
    .join('');
}

export function formatFinding({ file, line, level, code, field, problem, fix }: Finding): string {
  const place = line === undefined ? file : `${file}:${line}`;
  const end = fix.endsWith('?') ? '' : '.';
  return `${place} ${level} ${code} ${field}: ${problem}. Fix: ${fix}${end}`;
}

export function sortFindings(findings: Finding[]): Finding[] {
  return findings.toSorted((a, b) => {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    return (a.line ?? 0) - (b.line ?? 0);
  });
}

export function count(amount: number, noun: string): string {
  return `${amount} ${noun}${amount === 1 ? '' : 's'}`;
}

/** `2 errors in 1 file`, `1 error, 2 warnings in 2 files`. */
export function summarize(findings: Finding[]): string {
  const levels = (['error', 'warning'] as const)
    .map((level) => ({ level, amount: findings.filter((finding) => finding.level === level).length }))
    .filter(({ amount }) => amount > 0)
    .map(({ level, amount }) => count(amount, level));
  return `${levels.join(', ')} in ${count(new Set(findings.map(({ file }) => file)).size, 'file')}`;
}

/** The candidate with the smallest edit distance to `word`. */
export function closest(word: string, candidates: string[]): string | undefined {
  return candidates
    .map((candidate) => ({ candidate, distance: editDistance(word, candidate) }))
    .sort((a, b) => a.distance - b.distance)[0]?.candidate;
}

export function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const substitution = previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1);
      row.push(Math.min(substitution, previous[j]! + 1, row[j - 1]! + 1));
    }
    previous = row;
  }
  return previous[b.length]!;
}
