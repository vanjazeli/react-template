import { cn } from 'cn'

import { GAP_BASE, GAP_LG, GAP_MD, LAYOUT_BASE, LAYOUT_LG, LAYOUT_MD } from '@/common/components/atoms/Stack/Stack.consts'
import type { GapT, LayoutT } from '@/common/components/atoms/Stack/Stack.types'

export const resolveLayout = (layout: LayoutT | [LayoutT, LayoutT?, LayoutT?]) => {
  if (!Array.isArray(layout)) return LAYOUT_BASE[layout]
  const [b, m, l] = layout
  return cn(LAYOUT_BASE[b], m && LAYOUT_MD[m], l && LAYOUT_LG[l])
}

export const resolveGap = (gap: GapT | [GapT, GapT?, GapT?]) => {
  if (!Array.isArray(gap)) return GAP_BASE[gap]
  const [b, m, l] = gap
  return cn(GAP_BASE[b], m && GAP_MD[m], l && GAP_LG[l])
}
