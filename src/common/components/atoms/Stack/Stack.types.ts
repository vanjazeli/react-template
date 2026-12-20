import type { ComponentProps } from 'react'

export type TagT = 'div' | 'ul' | 'ol' | 'li' | 'nav' | 'section' | 'main' | 'aside' | 'span'

export type LayoutT = 'col' | 'row' | 'grid-2' | 'grid-3' | 'grid-4'

export type GapT = 'none' | 'sm' | 'md' | 'lg' | 'xl'

export type StackPropsT = ComponentProps<'div'> & {
  layout?: LayoutT | [LayoutT, LayoutT?, LayoutT?]
  gap?: GapT | [GapT, GapT?, GapT?]
  tag?: TagT
}
