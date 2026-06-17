import * as React from "react";

import { Button, Text } from "@react-email/components";
import { EmailShell, button, text, type RoleKey } from "./_brand";

interface InviteEmailProps {
  siteName: string;
  siteUrl: string;
  confirmationUrl: string;
  role?: RoleKey;
}

export const InviteEmail = ({ confirmationUrl, role }: InviteEmailProps) => (
  <EmailShell preview="You've been invited to Dwel" heading="You're invited to Dwel" role={role}>
    <Text style={text}>
      Your Dwel workspace is ready. Accept the invite below to set up your access and get started.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Accept invite
    </Button>
    <Text style={{ ...text, marginTop: "20px", fontSize: "13px" }}>
      This invite expires in 7 days.
    </Text>
  </EmailShell>
);

export default InviteEmail;
