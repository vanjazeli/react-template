import type { GapT, LayoutT } from '@/common/components/atoms/Stack/Stack.types'

export const LAYOUT_BASE: Record<LayoutT, string> = {
  col: 'flex flex-col',
  row: 'flex flex-row',
  'grid-2': 'grid grid-cols-2',
  'grid-3': 'grid grid-cols-3',
  'grid-4': 'grid grid-cols-4',
}

export const LAYOUT_MD: Record<LayoutT, string> = {
  col: 'md:flex md:flex-col',
  row: 'md:flex md:flex-row',
  'grid-2': 'md:grid md:grid-cols-2',
  'grid-3': 'md:grid md:grid-cols-3',
  'grid-4': 'md:grid md:grid-cols-4',
}

export const LAYOUT_LG: Record<LayoutT, string> = {
  col: 'lg:flex lg:flex-col',
  row: 'lg:flex lg:flex-row',
  'grid-2': 'lg:grid lg:grid-cols-2',
  'grid-3': 'lg:grid lg:grid-cols-3',
  'grid-4': 'lg:grid lg:grid-cols-4',
}

export const GAP_BASE: Record<GapT, string> = {
  none: 'gap-0',
  sm: 'gap-1',
  md: 'gap-2',
  lg: 'gap-4',
  xl: 'gap-8',
}

export const GAP_MD: Record<GapT, string> = {
  none: 'md:gap-0',
  sm: 'md:gap-1',
  md: 'md:gap-2',
  lg: 'md:gap-4',
  xl: 'md:gap-8',
}

export const GAP_LG: Record<GapT, string> = {
  none: 'lg:gap-0',
  sm: 'lg:gap-1',
  md: 'lg:gap-2',
  lg: 'lg:gap-4',
  xl: 'lg:gap-8',
}
