import { ACCESS_TOKEN_KEY } from '@/common/consts/accessTokenKey.consts'

export const removeAccessToken = () => localStorage.removeItem(ACCESS_TOKEN_KEY)
