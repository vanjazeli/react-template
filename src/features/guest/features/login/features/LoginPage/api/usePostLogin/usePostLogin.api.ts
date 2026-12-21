import { useMutation } from '@tanstack/react-query'

import { createRequestClient } from '@/common/utils/createRequestClient/createRequestClient.utils'

import { POST_LOGIN_URL } from '@/features/guest/features/login/features/LoginPage/api/usePostLogin/usePostLogin.consts'
import type { PostLoginBodyT, PostLoginDtoT } from '@/features/guest/features/login/features/LoginPage/api/usePostLogin/usePostLogin.types'

export const usePostLogin = () => {
  const { requestClient } = createRequestClient()

  return useMutation({
    mutationFn: async (body: PostLoginBodyT) => {
      const { data } = await requestClient.post<PostLoginDtoT>(POST_LOGIN_URL, body)

      return data
    },
  })
}
