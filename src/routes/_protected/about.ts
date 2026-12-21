import { createFileRoute } from '@tanstack/react-router'

import { AboutPage } from '@/features/protected/features/about'

export const Route = createFileRoute('/_protected/about')({
  component: AboutPage,
})
