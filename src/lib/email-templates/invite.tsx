import * as React from 'react'
import { Text } from '@react-email/components'
import { EmailShell, button, text, type RoleKey } from './_brand'

interface InviteEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
  userRole?: RoleKey
}

export const InviteEmail = ({ confirmationUrl, userRole }: InviteEmailProps) => (
  <EmailShell
    preview="You've been invited to Dwel"
    heading="You've been invited to Dwel"
    role={userRole}
  >
    <Text style={text}>
      Your workspace is ready. Accept the invite to set your password and get started.
    </Text>
    <a href={confirmationUrl} style={button}>Accept invite</a>
  </EmailShell>
)

export default InviteEmail
