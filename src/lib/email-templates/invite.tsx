import * as React from "react";
import { Button, Link, Text } from "@react-email/components";
import { EmailShell, button, text, type RoleKey } from "./_brand";

interface InviteEmailProps {
  siteName: string;
  siteUrl: string;
  confirmationUrl: string;
  role?: RoleKey;
}

export const InviteEmail = ({
  siteName,
  siteUrl,
  confirmationUrl,
  role,
}: InviteEmailProps) => (
  <EmailShell preview={`You've been invited to join ${siteName}`} heading="You've been invited" role={role}>
    <Text style={text}>
      You've been invited to join{" "}
      <Link href={siteUrl} style={link}>
        <strong>{siteName}</strong>
      </Link>
      . Accept the invitation to open your Dwel workspace.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Accept invitation
    </Button>
  </EmailShell>
);

export default InviteEmail;

const link = { color: "inherit", textDecoration: "underline" };
