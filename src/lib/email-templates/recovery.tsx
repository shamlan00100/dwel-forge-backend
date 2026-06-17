import * as React from 'react'
import { Button, Text } from '@react-email/components'
import { EmailShell, button, text, type RoleKey } from './_brand'

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
  role?: RoleKey
}

export const RecoveryEmail = ({ confirmationUrl, role }: RecoveryEmailProps) => (
  <EmailShell preview="Reset your Dwel password" heading="Reset your password" role={role}>
    <Text style={text}>
      We received a request to reset your password. Click below to choose a new one. The link expires in 1 hour.
    </Text>
    <Button href={confirmationUrl} style={button}>Reset password</Button>
    <Text style={{ ...text, marginTop: '20px', fontSize: '13px' }}>
      Didn't request this? You can safely ignore this email.
    </Text>
  </EmailShell>
)

export default RecoveryEmail
