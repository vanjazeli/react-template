import type { Button as ButtonPrimitive } from '@base-ui/react/button'
import type { VariantProps } from 'class-variance-authority'

import type { BUTTON_VARIANTS } from '@/common/components/atoms/Button/Button.consts'

export type ButtonPropsT = ButtonPrimitive.Props & VariantProps<typeof BUTTON_VARIANTS>
