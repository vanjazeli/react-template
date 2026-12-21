import { createFileRoute } from '@tanstack/react-router'

import { HomePage } from '@/features/protected/features/home'

export const Route = createFileRoute('/_protected/home')({
  component: HomePage,
})
