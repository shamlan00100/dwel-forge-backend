import * as React from "react";
import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

export const BRAND = {
  name: "Dwel",
  ink: "#0f172a",
  inkSoft: "#334155",
  muted: "#64748b",
  emerald: "#10b981",
  emeraldDeep: "#047857",
  surface: "#ffffff",
  cardBg: "#f8fafc",
  border: "#e2e8f0",
};

export type RoleKey =
  | "super_admin"
  | "building_manager"
  | "landlord"
  | "tenant"
  | "vendor"
  | "oa_board"
  | null
  | undefined;

export function roleCopy(role: RoleKey): { label: string; intro: string } {
  switch (role) {
    case "super_admin":
      return { label: "Super admin", intro: "Sign in to manage the Dwel platform." };
    case "building_manager":
      return {
        label: "Property manager",
        intro: "Sign in to manage your buildings, units and tenants.",
      };
    case "landlord":
      return { label: "Owner", intro: "Sign in to review your properties, leases and yield." };
    case "oa_board":
      return {
        label: "OA board member",
        intro: "Sign in to oversee your association, AGMs and reserve fund.",
      };
    case "tenant":
      return {
        label: "Tenant",
        intro: "Sign in to view your lease, pay rent and request maintenance.",
      };
    case "vendor":
      return { label: "Vendor", intro: "Sign in to view your jobs, quotes and payouts." };
    default:
      return { label: "Welcome", intro: "Sign in to your Dwel workspace." };
  }
}

export function EmailShell({
  preview,
  heading,
  role,
  children,
}: {
  preview: string;
  heading: string;
  role?: RoleKey;
  children: React.ReactNode;
}) {
  const r = roleCopy(role);
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={styles.body}>
        <Container style={styles.outer}>
          {/* Brand bar */}
          <Section style={styles.brandBar}>
            <Text style={styles.brandMark}>
              <span style={styles.brandDot}>●</span> {BRAND.name}
            </Text>
            {role ? <Text style={styles.roleChip}>{r.label}</Text> : null}
          </Section>

          {/* Card */}
          <Section style={styles.card}>
            <Heading as="h1" style={styles.h1}>
              {heading}
            </Heading>
            {role ? <Text style={styles.roleIntro}>{r.intro}</Text> : null}
            {children}
          </Section>

          <Hr style={styles.hr} />
          <Text style={styles.footer}>
            {BRAND.name} · Property operations for Bahrain.
            <br />
            You're receiving this because someone requested access for{" "}
            {role ? r.label.toLowerCase() : "your account"}.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export const button = {
  display: "inline-block",
  backgroundColor: BRAND.ink,
  color: "#ffffff",
  fontSize: "15px",
  fontWeight: 600 as const,
  borderRadius: "10px",
  padding: "14px 24px",
  textDecoration: "none",
  letterSpacing: "0.2px",
};

export const text = {
  fontSize: "15px",
  color: BRAND.inkSoft,
  lineHeight: "1.6",
  margin: "0 0 18px",
};

export const codeBox = {
  display: "inline-block",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: "22px",
  letterSpacing: "6px",
  color: BRAND.ink,
  backgroundColor: BRAND.cardBg,
  border: `1px solid ${BRAND.border}`,
  borderRadius: "10px",
  padding: "12px 18px",
  margin: "4px 0 22px",
};

const styles = {
  body: {
    backgroundColor: "#ffffff",
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
    margin: 0,
    padding: "24px 0",
  },
  outer: { maxWidth: "560px", margin: "0 auto", padding: "0 16px" },
  brandBar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "4px 4px 16px",
  },
  brandMark: { fontSize: "16px", fontWeight: 700 as const, color: BRAND.ink, margin: 0 },
  brandDot: { color: BRAND.emerald, marginRight: "6px" },
  roleChip: {
    fontSize: "11px",
    fontWeight: 600 as const,
    textTransform: "uppercase" as const,
    color: BRAND.emeraldDeep,
    backgroundColor: "#ecfdf5",
    border: `1px solid #a7f3d0`,
    borderRadius: "999px",
    padding: "4px 10px",
    margin: 0,
    letterSpacing: "0.6px",
  },
  card: {
    backgroundColor: BRAND.cardBg,
    border: `1px solid ${BRAND.border}`,
    borderRadius: "16px",
    padding: "28px",
  },
  h1: {
    fontSize: "22px",
    fontWeight: 700 as const,
    color: BRAND.ink,
    margin: "0 0 6px",
    lineHeight: "1.25",
  },
  roleIntro: { fontSize: "14px", color: BRAND.muted, margin: "0 0 20px" },
  hr: { borderColor: BRAND.border, margin: "24px 0 12px" },
  footer: {
    fontSize: "12px",
    color: BRAND.muted,
    lineHeight: "1.55",
    textAlign: "center" as const,
    margin: 0,
  },
};
