import { faker } from '@faker-js/faker'
import { HttpResponse } from 'msw'

import { createMswHandler } from '@/common/utils/createMswHandler/createMswHandler.utils'

import { POST_REGISTER_URL } from '@/features/guest/features/register/features/RegisterPage/api/usePostRegister/usePostRegister.consts'
import type {
  PostRegisterBodyT,
  PostRegisterDtoT,
} from '@/features/guest/features/register/features/RegisterPage/api/usePostRegister/usePostRegister.types'

export const handler = createMswHandler<PostRegisterDtoT, PostRegisterBodyT>({
  url: POST_REGISTER_URL,
  method: 'post',
  handler: () => HttpResponse.json({ accessToken: faker.string.alphanumeric(32) }),
})
