import * as React from 'react'
import { Text } from '@react-email/components'
import { EmailShell, button, text, type RoleKey } from './_brand'

interface EmailChangeEmailProps {
  siteName: string
  confirmationUrl: string
  oldEmail?: string
  newEmail?: string
  userRole?: RoleKey
}

export const EmailChangeEmail = ({ confirmationUrl, oldEmail, newEmail, userRole }: EmailChangeEmailProps) => (
  <EmailShell
    preview="Confirm your new Dwel email"
    heading="Confirm your new email"
    role={userRole}
  >
    <Text style={text}>
      You're changing the email on your Dwel account
      {oldEmail ? <> from <strong style={{ color: '#0f172a' }}>{oldEmail}</strong></> : null}
      {newEmail ? <> to <strong style={{ color: '#0f172a' }}>{newEmail}</strong></> : null}.
    </Text>
    <a href={confirmationUrl} style={button}>Confirm change</a>
  </EmailShell>
)

export default EmailChangeEmail
