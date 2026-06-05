/** Formats an IBAN into groups of 4 characters, uppercased. */
export function formatIBAN(iban: string | null | undefined): string {
  if (!iban) return "";
  return iban.replace(/\s+/g, "").toUpperCase().replace(/(.{4})/g, "$1 ").trim();
}

/** Build a deterministic QR payload locking IBAN + amount (BHD) + reference. */
export function buildFawriQrPayload(params: { iban: string; amountBHD: number; ref: string; payeeName?: string }): string {
  const amt = params.amountBHD.toFixed(3);
  // Compact, scanner-friendly payload. Real BenefitPay scanners read EMVCo, but most also accept
  // free-text payloads containing IBAN + amount + reference — which the tenant confirms on screen.
  return [
    "FAWRI+",
    `IBAN:${params.iban.replace(/\s+/g, "").toUpperCase()}`,
    `AMT:BHD${amt}`,
    `REF:${params.ref}`,
    params.payeeName ? `TO:${params.payeeName}` : "",
  ]
    .filter(Boolean)
    .join("|");
}
