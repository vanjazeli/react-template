import { createFileRoute, redirect } from '@tanstack/react-router'

import { getAccessToken } from '@/common/utils/getAccessToken/getAccessToken.utils'

export const Route = createFileRoute('/_protected')({
  beforeLoad: () => {
    if (!getAccessToken()) throw redirect({ to: '/login' })
  },
})
