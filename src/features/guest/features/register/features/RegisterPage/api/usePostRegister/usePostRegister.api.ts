import { useMutation } from '@tanstack/react-query'

import { createRequestClient } from '@/common/utils/createRequestClient/createRequestClient.utils'

import { POST_REGISTER_URL } from '@/features/guest/features/register/features/RegisterPage/api/usePostRegister/usePostRegister.consts'
import type {
  PostRegisterBodyT,
  PostRegisterDtoT,
} from '@/features/guest/features/register/features/RegisterPage/api/usePostRegister/usePostRegister.types'

export const usePostRegister = () => {
  const { requestClient } = createRequestClient()

  return useMutation({
    mutationFn: async (body: PostRegisterBodyT) => {
      const { data } = await requestClient.post<PostRegisterDtoT>(POST_REGISTER_URL, body)

      return data
    },
  })
}
