import { createFileRoute } from '@tanstack/react-router'

import { LoginPage } from '@/features/guest/features/login'

export const Route = createFileRoute('/_guest/login')({
  component: LoginPage,
})
