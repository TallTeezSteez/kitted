// Item tag rendering. Colors come from the theme's status colors (--warn, --info, --teal) via the
// .tc-<color> class; an unknown color falls back to neutral.

import type { Tag } from '../domain/types'
import { Icon } from './Icon'

/** Small read-only badge shown on an item row. */
export function TagBadge({ tag }: { tag: Tag }) {
  return (
    <span className={`tag-badge tc-${tag.color}`}>
      {tag.icon && <Icon name={tag.icon} size={11} strokeWidth={2.5} />}
      {tag.name}
    </span>
  )
}

/** Toggle chip used by the tag filter row and the item editor. */
export function TagToggle({ tag, on, count, onClick, role }: {
  tag: Tag; on: boolean; count?: number; onClick: () => void; role?: 'radio' | 'checkbox'
}) {
  return (
    <button
      type="button"
      role={role ?? 'checkbox'}
      aria-checked={on}
      className={`fchip tag-chip tc-${tag.color} ${on ? 'on' : ''}`}
      onClick={onClick}
    >
      {tag.icon && <Icon name={tag.icon} size={14} />}
      {tag.name}
      {count != null && <span className="tag-count">{count}</span>}
    </button>
  )
}
