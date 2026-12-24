import { go } from '../../state/prefs'
import { Icon } from '../../ui/Icon'

export function CalcHeader({ tool, onReset }: { tool: 'trip' | 'gas'; onReset: () => void }) {
  return (
    <>
      <div className="screen-top">
        <button className="iconbtn" onClick={() => go({ tab: 'gear' })} aria-label="Back to gear"><Icon name="chev-left" /></button>
        <span className="eyebrow">Calculators</span>
        <button className="btn link strong" onClick={onReset}>Start over</button>
      </div>
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={tool === 'trip'} className={tool === 'trip' ? 'on' : ''} onClick={() => go({ tab: 'calc', tool: 'trip' })}>Trip</button>
        <button role="tab" aria-selected={tool === 'gas'} className={tool === 'gas' ? 'on' : ''} onClick={() => go({ tab: 'calc', tool: 'gas' })}>Gas</button>
        <button role="tab" aria-selected={false} onClick={() => go({ tab: 'plan', tool: 'history' })}>History</button>
      </div>
    </>
  )
}
