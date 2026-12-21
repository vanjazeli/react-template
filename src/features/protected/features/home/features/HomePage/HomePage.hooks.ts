import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import { removeAccessToken } from '@/common/utils/removeAccessToken/removeAccessToken.utils'

export const useHomePage = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const logout = () => {
    removeAccessToken()
    queryClient.clear()
    navigate({ to: '/login' })
  }

  return { logout }
}
