/** Finance helpers — service charges, quarters, expense categories. */

export type Quarter = 1 | 2 | 3 | 4;

export function quarterOf(date: Date): { year: number; quarter: Quarter } {
  return { year: date.getFullYear(), quarter: (Math.floor(date.getMonth() / 3) + 1) as Quarter };
}

export function quarterStart(year: number, quarter: Quarter): string {
  const month = (quarter - 1) * 3 + 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export function quarterEnd(year: number, quarter: Quarter): string {
  const month = quarter * 3;
  const last = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, "0")}-${last}`;
}

export function quarterLabel(year: number, quarter: Quarter): string {
  return `Q${quarter} ${year}`;
}

export function currentQuarter(): { year: number; quarter: Quarter; start: string; end: string; label: string } {
  const { year, quarter } = quarterOf(new Date());
  return {
    year,
    quarter,
    start: quarterStart(year, quarter),
    end: quarterEnd(year, quarter),
    label: quarterLabel(year, quarter),
  };
}

export function listRecentQuarters(count = 6): Array<{ year: number; quarter: Quarter; start: string; label: string }> {
  const out: Array<{ year: number; quarter: Quarter; start: string; label: string }> = [];
  const now = new Date();
  let { year, quarter } = quarterOf(now);
  for (let i = 0; i < count; i++) {
    out.push({ year, quarter, start: quarterStart(year, quarter), label: quarterLabel(year, quarter) });
    quarter = (quarter === 1 ? 4 : ((quarter - 1) as Quarter));
    if (quarter === 4) year--;
  }
  return out;
}

export const EXPENSE_CATEGORIES = [
  "security",
  "elevator",
  "ac_hvac",
  "cleaning",
  "utilities",
  "insurance",
  "landscaping",
  "pest_control",
  "fire_safety",
  "other",
] as const;
export type ExpenseCategory = typeof EXPENSE_CATEGORIES[number];

export const CAPEX_STATUSES = ["proposed", "approved", "in_progress", "completed", "cancelled"] as const;
