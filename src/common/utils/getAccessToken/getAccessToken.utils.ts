import { ACCESS_TOKEN_KEY } from '@/common/consts/accessTokenKey.consts'

export const getAccessToken = () => localStorage.getItem(ACCESS_TOKEN_KEY)
