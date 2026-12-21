import { Link } from '@tanstack/react-router'
import { LogOutIcon } from 'lucide-react'

import { Button } from '@/common/components/atoms/Button/Button'
import { Stack } from '@/common/components/atoms/Stack/Stack'
import { Typography } from '@/common/components/atoms/Typography/Typography'

import { useHomePage } from '@/features/protected/features/home/features/HomePage/HomePage.hooks'

export const HomePage = () => {
  const { logout } = useHomePage()

  return (
    <Stack gap="lg" className="py-8">
      <Typography variant="h1">Welcome to homepage</Typography>
      <Link to="/about">About</Link>
      <Button variant="outline" onClick={logout} className="self-start">
        <LogOutIcon />
        Log out
      </Button>
    </Stack>
  )
}
