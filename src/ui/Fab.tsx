import { Icon } from './Icon'

/** The floating "+" button. Gear and Plan share it so its position (see `.fab` in app.css) stays in one place. */
export function Fab({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button className="fab" onClick={onClick} aria-label={label}>
      <Icon name="plus" size={26} />
    </button>
  )
}
