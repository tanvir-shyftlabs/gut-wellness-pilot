// AI-Pilot [AAP-829]: BMI and basics validation; bounds provisional until clinical review
export const BOUNDS = { age: [18, 100], heightCm: [100, 250], weightKg: [25, 300] } as const;

export type BasicsField = keyof typeof BOUNDS;

export function bmi(heightCm: number, weightKg: number) {
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

// AI-Pilot [AAP-829]: a field is valid only if non-empty, finite and in bounds; age must be whole
export function validateBasics(raw: Record<BasicsField, string>): Record<BasicsField, boolean> {
  const check = (field: BasicsField, int = false) => {
    const s = raw[field].trim();
    if (s === '') return false;
    const n = Number(s);
    const [lo, hi] = BOUNDS[field];
    return Number.isFinite(n) && n >= lo && n <= hi && (!int || Number.isInteger(n));
  };
  return { age: check('age', true), heightCm: check('heightCm'), weightKg: check('weightKg') };
}
