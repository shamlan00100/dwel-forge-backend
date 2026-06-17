import * as React from 'react'
import { Text } from '@react-email/components'
import { EmailShell, codeBox, text, type RoleKey } from './_brand'

interface ReauthProps {
  token: string
  role?: RoleKey
}

export const ReauthenticationEmail = ({ token, role }: ReauthProps) => (
  <EmailShell preview="Your Dwel verification code" heading="Your verification code" role={role}>
    <Text style={text}>Use this code to confirm it's you. It expires in 10 minutes.</Text>
    <Text style={codeBox}>{token}</Text>
    <Text style={{ ...text, marginTop: '6px', fontSize: '13px' }}>
      Never share this code. Dwel staff will never ask for it.
    </Text>
  </EmailShell>
)

export default ReauthenticationEmail
