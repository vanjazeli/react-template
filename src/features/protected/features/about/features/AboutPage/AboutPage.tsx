import { Link } from '@tanstack/react-router'

import { Stack } from '@/common/components/atoms/Stack/Stack'
import { Typography } from '@/common/components/atoms/Typography/Typography'

export const AboutPage = () => {
  return (
    <Stack gap="lg" className="py-8">
      <Typography variant="h1">Welcome to about page</Typography>
      <Link to="/home">Home</Link>
    </Stack>
  )
}
