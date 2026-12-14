'use client'

// The register's only header control: clears the cookie (the action redirects).
import { useTransition } from 'react'
import { logout } from '@/app/actions/auth'
import { IconButton } from '@/components/ui/icon-button'

export function LogoutButton() {
  const [pending, start] = useTransition()

  return (
    <IconButton
      icon="log-out"
      label="Keluar"
      size={28}
      disabled={pending}
      onClick={() => start(() => void logout())}
    />
  )
}
