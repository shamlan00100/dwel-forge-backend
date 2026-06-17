import * as React from "react";

import { Button, Link, Text } from "@react-email/components";
import { EmailShell, button, text, type RoleKey } from "./_brand";

interface EmailChangeEmailProps {
  siteName: string;
  // oldEmail is the user's current address (HookData.OldEmail). For the
  // NEW-recipient half of a secure email_change fanout, `email` equals the
  // recipient (NEW), so the "from" line must render oldEmail to read
  // "from OLD to NEW" instead of "from NEW to NEW".
  oldEmail: string;
  email: string;
  newEmail: string;
  confirmationUrl: string;
  role?: RoleKey;
}

export const EmailChangeEmail = ({
  siteName,
  oldEmail,
  newEmail,
  confirmationUrl,
  role,
}: EmailChangeEmailProps) => (
  <EmailShell
    preview={`Confirm your email change for ${siteName}`}
    heading="Confirm your email change"
    role={role}
  >
    <Text style={text}>
      Confirm changing your Dwel email from{" "}
      <Link href={`mailto:${oldEmail}`} style={{ color: "inherit", textDecoration: "underline" }}>
        {oldEmail}
      </Link>{" "}
      to{" "}
      <Link href={`mailto:${newEmail}`} style={{ color: "inherit", textDecoration: "underline" }}>
        {newEmail}
      </Link>
      .
    </Text>
    <Button style={button} href={confirmationUrl}>
      Confirm email change
    </Button>
  </EmailShell>
);

export default EmailChangeEmail;
