import type { ElementType } from 'react'

import { cn } from 'cn'

import type { StackPropsT } from '@/common/components/atoms/Stack/Stack.types'
import { resolveGap, resolveLayout } from '@/common/components/atoms/Stack/Stack.utils'

export const Stack = ({ layout = 'col', gap = 'md', tag = 'div', className, children, ...props }: StackPropsT) => {
  const Component = tag as ElementType

  return (
    <Component className={cn(resolveLayout(layout), resolveGap(gap), className)} {...props}>
      {children}
    </Component>
  )
}
