import * as React from "react";

import { Button, Link, Text } from "@react-email/components";
import { EmailShell, button, text, type RoleKey } from "./_brand";

interface SignupEmailProps {
  siteName: string;
  siteUrl: string;
  recipient: string;
  confirmationUrl: string;
  role?: RoleKey;
}

export const SignupEmail = ({
  siteName,
  siteUrl,
  recipient,
  confirmationUrl,
  role,
}: SignupEmailProps) => (
  <EmailShell
    preview={`Confirm your email for ${siteName}`}
    heading="Confirm your email"
    role={role}
  >
    <Text style={text}>
      Thanks for signing up for{" "}
      <Link href={siteUrl} style={{ color: "inherit", textDecoration: "underline" }}>
        <strong>{siteName}</strong>
      </Link>
      .
    </Text>
    <Text style={text}>Confirm {recipient} to activate your workspace access.</Text>
    <Button style={button} href={confirmationUrl}>
      Verify email
    </Button>
  </EmailShell>
);

export default SignupEmail;
