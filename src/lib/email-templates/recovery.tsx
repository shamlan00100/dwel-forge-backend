import * as React from "react";
import { Button, Text } from "@react-email/components";
import { EmailShell, button, text, type RoleKey } from "./_brand";

interface RecoveryEmailProps {
  siteName: string;
  confirmationUrl: string;
  role?: RoleKey;
}

export const RecoveryEmail = ({
  siteName,
  confirmationUrl,
  role,
}: RecoveryEmailProps) => (
  <EmailShell preview={`Reset your password for ${siteName}`} heading="Reset your password" role={role}>
    <Text style={text}>
      We received a request to reset your password for {siteName}. Choose a new password using the secure link below.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Reset password
    </Button>
  </EmailShell>
);

export default RecoveryEmail;
