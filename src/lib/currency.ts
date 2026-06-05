/** BHD — Bahraini Dinar — always rendered with exactly 3 decimal places. */
export function formatBHD(amount: number | string | null | undefined, locale = "en-BH"): string {
  const n = typeof amount === "string" ? Number(amount) : (amount ?? 0);
  if (!Number.isFinite(n)) return locale.startsWith("ar") ? "٠٫٠٠٠ د.ب" : "BHD 0.000";
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(n);
  return locale.startsWith("ar") ? `${formatted} د.ب` : `BHD ${formatted}`;
}

/** 10% Bahraini municipal tax — applied on annual rental value for expatriate tenants. */
export function municipalTax(annualRent: number, isExpat: boolean): number {
  return isExpat ? Math.round(annualRent * 0.1 * 1000) / 1000 : 0;
}

/** Round to BHD's 3-decimal precision. */
export function bhd(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Vendor commission rates may be stored either as a decimal (0.15) or percentage (15). Normalize to decimal. */
export function normalizeCommissionRate(raw: number | string | null | undefined): number {
  const n = typeof raw === "string" ? Number(raw) : (raw ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n > 1 ? n / 100 : n;
}

/** Standard VAT rate in Bahrain. */
export const VAT_RATE = 0.1;
