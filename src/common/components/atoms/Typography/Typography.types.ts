import type { HTMLAttributes } from 'react'

import type { VariantProps } from 'class-variance-authority'

import type { TYPOGRAPHY_VARIANTS } from '@/common/components/atoms/Typography/Typography.consts'

export type TypographyVariantT = 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'span' | 'small' | 'blockquote' | 'code'

export type TypographyPropsT = HTMLAttributes<HTMLElement> &
  VariantProps<typeof TYPOGRAPHY_VARIANTS> & {
    tag?: TypographyVariantT
  }
