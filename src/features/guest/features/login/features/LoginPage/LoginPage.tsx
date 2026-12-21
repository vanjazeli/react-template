import { Link } from '@tanstack/react-router'

import { Button } from '@/common/components/atoms/Button/Button'
import { Stack } from '@/common/components/atoms/Stack/Stack'
import { Typography } from '@/common/components/atoms/Typography/Typography'

import { useLoginPage } from '@/features/guest/features/login/features/LoginPage/LoginPage.hooks'

export const LoginPage = () => {
  const { email, setEmail, password, setPassword, login, isPending } = useLoginPage()

  return (
    <Stack gap="lg" className="py-8">
      <Typography variant="h1">Log in</Typography>
      <form onSubmit={login}>
        <Stack gap="md">
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            className="border-input rounded-md border px-3 py-2"
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            className="border-input rounded-md border px-3 py-2"
            required
          />
          <Button type="submit" disabled={isPending}>
            Log in
          </Button>
        </Stack>
      </form>
      <Typography variant="small" muted>
        Don't have an account? <Link to="/register">Register</Link>
      </Typography>
    </Stack>
  )
}
