import * as React from "react";

import { Button, Text } from "@react-email/components";
import { EmailShell, button, text, type RoleKey } from "./_brand";

interface MagicLinkEmailProps {
  siteName: string;
  confirmationUrl: string;
  role?: RoleKey;
}

export const MagicLinkEmail = ({ confirmationUrl, role }: MagicLinkEmailProps) => (
  <EmailShell preview="Your sign-in link for Dwel" heading="Sign in to Dwel" role={role}>
    <Text style={text}>Click below to sign in. This single-use link expires shortly.</Text>
    <Button style={button} href={confirmationUrl}>
      Sign in
    </Button>
    <Text style={{ ...text, marginTop: "20px", fontSize: "13px" }}>
      Didn't request this? Ignore this email — no account changes will be made.
    </Text>
  </EmailShell>
);

export default MagicLinkEmail;
