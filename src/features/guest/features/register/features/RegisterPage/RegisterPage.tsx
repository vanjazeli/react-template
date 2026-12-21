import { Link } from '@tanstack/react-router'

import { Button } from '@/common/components/atoms/Button/Button'
import { Stack } from '@/common/components/atoms/Stack/Stack'
import { Typography } from '@/common/components/atoms/Typography/Typography'

import { useRegisterPage } from '@/features/guest/features/register/features/RegisterPage/RegisterPage.hooks'

export const RegisterPage = () => {
  const { name, setName, email, setEmail, password, setPassword, register, isPending } = useRegisterPage()

  return (
    <Stack gap="lg" className="py-8">
      <Typography variant="h1">Register</Typography>
      <form onSubmit={register}>
        <Stack gap="md">
          <input
            placeholder="Name"
            value={name}
            onChange={event => setName(event.target.value)}
            className="border-input rounded-md border px-3 py-2"
            required
          />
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
            Register
          </Button>
        </Stack>
      </form>
      <Typography variant="small" muted>
        Already have an account? <Link to="/login">Log in</Link>
      </Typography>
    </Stack>
  )
}
