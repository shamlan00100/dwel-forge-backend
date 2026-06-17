import * as React from 'react'
import { Text } from '@react-email/components'
import { EmailShell, button, text, type RoleKey } from './_brand'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
  userRole?: RoleKey
}

export const SignupEmail = ({ recipient, confirmationUrl, userRole }: SignupEmailProps) => (
  <EmailShell
    preview="Confirm your email for Dwel"
    heading="Confirm your email"
    role={userRole}
  >
    <Text style={text}>
      Welcome to Dwel. Confirm <strong style={{ color: '#0f172a' }}>{recipient}</strong> to finish setting up your account.
    </Text>
    <a href={confirmationUrl} style={button}>Verify email</a>
    <Text style={{ ...text, fontSize: '12px', color: '#64748b', marginTop: '20px', marginBottom: 0 }}>
      If you didn't create an account, ignore this email.
    </Text>
  </EmailShell>
)

export default SignupEmail
