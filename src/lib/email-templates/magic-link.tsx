import * as React from 'react'
import { Text } from '@react-email/components'
import { EmailShell, button, text, type RoleKey } from './_brand'

interface MagicLinkEmailProps {
  siteName: string
  confirmationUrl: string
  userRole?: RoleKey
}

export const MagicLinkEmail = ({ confirmationUrl, userRole }: MagicLinkEmailProps) => (
  <EmailShell
    preview="Your one-time sign-in link for Dwel"
    heading="Your one-time sign-in link"
    role={userRole}
  >
    <Text style={text}>
      Tap the button below to sign in securely. The link is single-use and expires in 60 minutes.
    </Text>
    <a href={confirmationUrl} style={button}>Sign in to Dwel</a>
    <Text style={{ ...text, fontSize: '13px', marginTop: '24px' }}>
      If the button doesn't work, copy and paste this URL into your browser:
      <br />
      <span style={{ wordBreak: 'break-all', color: '#0f172a' }}>{confirmationUrl}</span>
    </Text>
    <Text style={{ ...text, fontSize: '12px', color: '#64748b', marginTop: '20px', marginBottom: 0 }}>
      Didn't request this? You can safely ignore the email — your account stays secure.
    </Text>
  </EmailShell>
)

export default MagicLinkEmail
