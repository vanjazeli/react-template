import type { ElementType } from 'react'

import { cn } from 'cn'

import { TYPOGRAPHY_VARIANTS } from '@/common/components/atoms/Typography/Typography.consts'
import type { TypographyPropsT } from '@/common/components/atoms/Typography/Typography.types'

export const Typography = ({ variant = 'span', tag, className, muted, italic, children, ...props }: TypographyPropsT) => {
  const elementType = tag ?? variant

  const Component = elementType as ElementType

  return (
    <Component className={cn(TYPOGRAPHY_VARIANTS({ variant, muted, italic }), className)} {...props}>
      {children}
    </Component>
  )
}
