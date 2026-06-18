import * as React from "react";
import { Text } from "@react-email/components";
import { EmailShell, codeBox, text } from "./_brand";

interface ReauthenticationEmailProps {
  token: string;
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <EmailShell preview="Your verification code" heading="Confirm your identity">
    <Text style={text}>Use this code to confirm your identity:</Text>
    <Text style={codeBox}>{token}</Text>
  </EmailShell>
);

export default ReauthenticationEmail;
