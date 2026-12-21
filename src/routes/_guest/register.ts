import { createFileRoute } from '@tanstack/react-router'

import { RegisterPage } from '@/features/guest/features/register'

export const Route = createFileRoute('/_guest/register')({
  component: RegisterPage,
})
