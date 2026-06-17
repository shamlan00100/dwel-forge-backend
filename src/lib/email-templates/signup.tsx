import * as React from 'react'
import { Button, Text } from '@react-email/components'
import { EmailShell, button, text, type RoleKey } from './_brand'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
  role?: RoleKey
}

export const SignupEmail = ({ confirmationUrl, role }: SignupEmailProps) => (
  <EmailShell preview="Confirm your email for Dwel" heading="Confirm your email" role={role}>
    <Text style={text}>
      Tap the button below to confirm your email and activate your Dwel account. This link expires in 24 hours.
    </Text>
    <Button href={confirmationUrl} style={button}>Confirm email</Button>
    <Text style={{ ...text, marginTop: '20px', fontSize: '13px' }}>
      If you didn't request this, you can safely ignore this email.
    </Text>
  </EmailShell>
)

export default SignupEmail
