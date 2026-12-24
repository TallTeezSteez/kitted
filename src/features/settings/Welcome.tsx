import { useState } from 'react'
import { patchSettings } from '../../state/store'
import { Icon } from '../../ui/Icon'
import { openSheet } from '../../ui/overlay'

const SLIDES = [
  {
    icon: 'backpack',
    title: 'Your gear, already listed',
    body: 'Kitted starts you with real checklists — truck, side-by-side, hunting, camp, home and your armory. Tap an item to check it off before a trip; uncheck the list when you’re home.',
  },
  {
    icon: 'more',
    title: 'Right-click or long-press anything',
    body: 'Items, sections, list tabs, categories, meals — right-click on a computer, press and hold on a phone. Rename, add a price, link, photo or notes, change quantity, move it to another list, or delete it.',
  },
  {
    icon: 'calc',
    title: 'Plan the trip, not just the gear',
    body: 'The Trip Calculator sizes water, ice, propane and meals to your trip and flags the gear for rain, snow, kids and towing. It feeds your Camp Menu, Packing List, fuel math and shopping list — and you can save the whole trip for next time.',
  },
]

export const openWelcome = () =>
  openSheet((close) => <Welcome close={close} />, { onClose: () => patchSettings({ onboarded: true }) })

function Welcome({ close }: { close: () => void }) {
  const [i, setI] = useState(0)
  const s = SLIDES[i]
  const last = i === SLIDES.length - 1
  return (
    <div className="dialog welcome">
      <div className="bodypad stack">
        <div className="welcome-art"><Icon name={s.icon} size={40} /></div>
      <div className="eyebrow">Welcome to Kitted · {i + 1} of {SLIDES.length}</div>
      <h2 className="display">{s.title}</h2>
      <p>{s.body}</p>
      <div className="dots">{SLIDES.map((_, j) => <span key={j} className={j === i ? 'on' : ''} />)}</div>
      </div>
      <footer>
        <span className="grow" />
        <button className="btn ghost" onClick={close}>{last ? 'Close' : 'Skip'}</button>
        <button className="btn primary" onClick={() => (last ? close() : setI(i + 1))}>{last ? 'Get kitted' : 'Next'}</button>
      </footer>
    </div>
  )
}
