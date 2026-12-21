import { ACCESS_TOKEN_KEY } from '@/common/consts/accessTokenKey.consts'

export const setAccessToken = (accessToken: string) => localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
