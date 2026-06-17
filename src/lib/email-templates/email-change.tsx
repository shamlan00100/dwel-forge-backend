import * as React from 'react'
import { Button, Text } from '@react-email/components'
import { EmailShell, button, text, type RoleKey } from './_brand'

interface EmailChangeProps {
  siteName: string
  oldEmail?: string
  newEmail?: string
  email?: string
  confirmationUrl: string
  role?: RoleKey
}

export const EmailChangeEmail = ({ oldEmail, newEmail, confirmationUrl, role }: EmailChangeProps) => (
  <EmailShell preview="Confirm your new email" heading="Confirm your new email" role={role}>
    <Text style={text}>
      Confirm the change from <strong>{oldEmail || 'your previous email'}</strong> to <strong>{newEmail || 'your new email'}</strong>.
    </Text>
    <Button href={confirmationUrl} style={button}>Confirm new email</Button>
    <Text style={{ ...text, marginTop: '20px', fontSize: '13px' }}>
      If you didn't request this, please contact support immediately.
    </Text>
  </EmailShell>
)

export default EmailChangeEmail
