import * as React from "react";

import { Button, Text } from "@react-email/components";
import { EmailShell, button, text, type RoleKey } from "./_brand";

interface RecoveryEmailProps {
  siteName: string;
  confirmationUrl: string;
  role?: RoleKey;
}

export const RecoveryEmail = ({ confirmationUrl, role }: RecoveryEmailProps) => (
  <EmailShell preview="Reset your Dwel password" heading="Reset your password" role={role}>
    <Text style={text}>Choose a new password to restore access to your Dwel workspace.</Text>
    <Button style={button} href={confirmationUrl}>
      Reset password
    </Button>
    <Text style={{ ...text, marginTop: "20px", fontSize: "13px" }}>
      If you didn't request this, ignore this email and your password will stay unchanged.
    </Text>
  </EmailShell>
);

export default RecoveryEmail;
