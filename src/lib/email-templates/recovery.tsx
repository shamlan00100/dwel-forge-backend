import * as React from 'react'
import { Text } from '@react-email/components'
import { EmailShell, button, text, type RoleKey } from './_brand'

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
  userRole?: RoleKey
}

export const RecoveryEmail = ({ confirmationUrl, userRole }: RecoveryEmailProps) => (
  <EmailShell
    preview="Reset your Dwel password"
    heading="Reset your password"
    role={userRole}
  >
    <Text style={text}>Click the button below to choose a new password. The link expires in 60 minutes.</Text>
    <a href={confirmationUrl} style={button}>Reset password</a>
    <Text style={{ ...text, fontSize: '12px', color: '#64748b', marginTop: '20px', marginBottom: 0 }}>
      If you didn't request a reset, you can ignore this email.
    </Text>
  </EmailShell>
)

export default RecoveryEmail
