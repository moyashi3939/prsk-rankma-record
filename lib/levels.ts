// lib/levels.ts
// 楽曲のレベル。難易度改定で、「25+」のような「+」つきのレベルが加わった（25 < 25+ < 26）。
// DBには、文字列（"25" / "25+"）のまま保存する。大小の比較や集計のときは、「+」を 0.5 として数える（25+ → 25.5）。

// "25" → 25 / "25+" → 25.5 / 25 → 25 / 空・不正 → null
export function parseLevel(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const m = /^\s*(\d{1,2})\s*(\+?)\s*$/.exec(value.normalize('NFKC'));
  if (!m) return null;
  return parseInt(m[1], 10) + (m[2] ? 0.5 : 0);
}

// 25 → "25" / 25.5 → "25+"
export function formatLevel(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  return Number.isInteger(n) ? String(n) : `${Math.floor(n)}+`;
}

// "25＋" や " 25+ " を、"25+" にそろえる（不正なら null）
export function normalizeLevelText(value: unknown): string | null {
  const n = parseLevel(value);
  return n === null ? null : formatLevel(n);
}

// 「+」を無視した、整数のレベル（ランクごとの選曲範囲の判定などに使う）
export function baseLevel(value: unknown): number | null {
  const n = parseLevel(value);
  return n === null ? null : Math.floor(n);
}
