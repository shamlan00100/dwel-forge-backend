import * as React from 'react'
import { Text } from '@react-email/components'
import { EmailShell, codeBox, text, type RoleKey } from './_brand'

interface ReauthenticationEmailProps {
  siteName: string
  token?: string
  userRole?: RoleKey
}

export const ReauthenticationEmail = ({ token, userRole }: ReauthenticationEmailProps) => (
  <EmailShell
    preview="Your Dwel verification code"
    heading="Verify it's you"
    role={userRole}
  >
    <Text style={text}>Enter this code to confirm your identity. It expires in 10 minutes.</Text>
    <div style={codeBox}>{token ?? '------'}</div>
    <Text style={{ ...text, fontSize: '12px', color: '#64748b', marginBottom: 0 }}>
      Didn't ask for this? You can ignore this email.
    </Text>
  </EmailShell>
)

export default ReauthenticationEmail
