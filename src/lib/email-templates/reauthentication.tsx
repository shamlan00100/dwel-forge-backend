import * as React from "react";

import { Text } from "@react-email/components";
import { EmailShell, codeBox, text, type RoleKey } from "./_brand";

interface ReauthenticationEmailProps {
  token: string;
  role?: RoleKey;
}

export const ReauthenticationEmail = ({ token, role }: ReauthenticationEmailProps) => (
  <EmailShell preview="Your Dwel verification code" heading="Confirm your identity" role={role}>
    <Text style={text}>Use this code to continue:</Text>
    <Text style={codeBox}>{token}</Text>
    <Text style={{ ...text, marginTop: "20px", fontSize: "13px" }}>
      This code expires shortly. If you didn't request it, you can ignore this email.
    </Text>
  </EmailShell>
);

export default ReauthenticationEmail;
