import { faker } from '@faker-js/faker'
import { HttpResponse } from 'msw'

import { createMswHandler } from '@/common/utils/createMswHandler/createMswHandler.utils'

import { POST_LOGIN_URL } from '@/features/guest/features/login/features/LoginPage/api/usePostLogin/usePostLogin.consts'
import type { PostLoginBodyT, PostLoginDtoT } from '@/features/guest/features/login/features/LoginPage/api/usePostLogin/usePostLogin.types'

export const handler = createMswHandler<PostLoginDtoT, PostLoginBodyT>({
  url: POST_LOGIN_URL,
  method: 'post',
  handler: () => HttpResponse.json({ accessToken: faker.string.alphanumeric(32) }),
})
