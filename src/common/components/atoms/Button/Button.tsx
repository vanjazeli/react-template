import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cn } from 'cn'

import { BUTTON_VARIANTS } from '@/common/components/atoms/Button/Button.consts'
import type { ButtonPropsT } from '@/common/components/atoms/Button/Button.types'

export const Button = ({ className, variant = 'default', size = 'default', ...props }: ButtonPropsT) => {
  return <ButtonPrimitive data-slot="button" className={cn(BUTTON_VARIANTS({ variant, size, className }))} {...props} />
}
