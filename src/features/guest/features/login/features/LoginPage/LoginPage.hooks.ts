import { useState, type FormEvent } from 'react'

import { useNavigate } from '@tanstack/react-router'

import { setAccessToken } from '@/common/utils/setAccessToken/setAccessToken.utils'

import { usePostLogin } from '@/features/guest/features/login/features/LoginPage/api/usePostLogin/usePostLogin.api'

export const useLoginPage = () => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const navigate = useNavigate()
  const { mutate, isPending } = usePostLogin()

  const login = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    mutate(
      { email, password },
      {
        onSuccess: ({ accessToken }) => {
          setAccessToken(accessToken)
          navigate({ to: '/home' })
        },
      }
    )
  }

  return { email, setEmail, password, setPassword, login, isPending }
}
