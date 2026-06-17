import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'

const INVITE_ROLES = ['building_manager', 'landlord'] as const

export const inviteWaitlistUser = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        email: z.string().email(),
        fullName: z.string().optional(),
        role: z.enum(INVITE_ROLES),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    // Must be super_admin
    const { data: isAdmin, error: roleErr } = await context.supabase.rpc('has_role', {
      _user_id: context.userId,
      _role: 'super_admin',
    })
    if (roleErr) throw new Error(roleErr.message)
    if (!isAdmin) throw new Error('Only super admins can invite users.')

    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')

    // 1) Check if a user already exists with this email
    const emailLower = data.email.trim().toLowerCase()
    const { data: existing } = await supabaseAdmin
      .schema('auth' as never)
      .from('users' as never)
      .select('id,email')
      .ilike('email' as never, emailLower)
      .maybeSingle()

    let userId = (existing as { id?: string } | null)?.id ?? null

    if (userId) {
      // Find current role(s)
      const { data: currentRoles } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
      const roles = (currentRoles ?? []).map((r) => r.role as string)
      if (roles.length > 0 && !roles.includes(data.role)) {
        return {
          ok: false as const,
          conflict: true as const,
          message: `This email is already registered as ${roles.join(', ')}. Use a different email or remove the existing role first.`,
          existingRoles: roles,
        }
      }
      // already has the requested role — proceed to magic link
    } else {
      // 2) Create the user (admin bypasses signup-disabled)
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: emailLower,
        email_confirm: true,
        user_metadata: { full_name: data.fullName ?? null, invited_role: data.role },
      })
      if (createErr || !created.user) throw new Error(createErr?.message ?? 'Failed to create user')
      userId = created.user.id

      // 3) Assign role
      const { error: roleInsertErr } = await supabaseAdmin
        .from('user_roles')
        .insert({ user_id: userId, role: data.role as never })
      if (roleInsertErr) throw new Error(roleInsertErr.message)
    }

    // 4) Generate magic link
    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: emailLower,
      options: { redirectTo: `${process.env.SITE_URL ?? 'https://dwelbh.com'}/post-auth` },
    })
    if (linkErr) throw new Error(linkErr.message)

    return {
      ok: true as const,
      conflict: false as const,
      userId,
      actionLink: linkData.properties?.action_link ?? null,
    }
  })
