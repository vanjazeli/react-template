import { useState, type FormEvent } from 'react'

import { useNavigate } from '@tanstack/react-router'

import { setAccessToken } from '@/common/utils/setAccessToken/setAccessToken.utils'

import { usePostRegister } from '@/features/guest/features/register/features/RegisterPage/api/usePostRegister/usePostRegister.api'

export const useRegisterPage = () => {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const navigate = useNavigate()
  const { mutate, isPending } = usePostRegister()

  const register = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    mutate(
      { name, email, password },
      {
        onSuccess: ({ accessToken }) => {
          setAccessToken(accessToken)
          navigate({ to: '/home' })
        },
      }
    )
  }

  return { name, setName, email, setEmail, password, setPassword, register, isPending }
}
