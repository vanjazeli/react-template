import axios from 'axios'

import { BACKEND_URL } from '@/common/consts/backendUrl.consts'
import { getAccessToken } from '@/common/utils/getAccessToken/getAccessToken.utils'

export const createRequestClient = () => {
  const accessToken = getAccessToken()

  const requestClient = axios.create({
    baseURL: BACKEND_URL,
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  })

  return { requestClient }
}
