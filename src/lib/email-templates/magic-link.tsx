import * as React from "react";
import { Button, Text } from "@react-email/components";
import { EmailShell, button, text, type RoleKey } from "./_brand";

interface MagicLinkEmailProps {
  siteName: string;
  confirmationUrl: string;
  role?: RoleKey;
}

export const MagicLinkEmail = ({
  siteName,
  confirmationUrl,
  role,
}: MagicLinkEmailProps) => (
  <EmailShell preview={`Your login link for ${siteName}`} heading="Your secure login link" role={role}>
    <Text style={text}>
      Use this one-time link to sign in to {siteName}. It expires shortly for your security.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Sign in to Dwel
    </Button>
  </EmailShell>
);

export default MagicLinkEmail;
