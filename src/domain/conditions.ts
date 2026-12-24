// Trip conditions — one registry used by the Trip Calculator, Gas Calculator (towing),
// item "Needed when…" tags, Packing List, Camp Menu and Rules.

import type { ConditionKey } from './types'

export type ConditionGroup = 'weather' | 'party' | 'activity' | 'towing'

export interface ConditionDef {
  key: ConditionKey
  /** Question shown in the Trip Calculator */
  question: string
  /** Short tag shown on items */
  tag: string
  group: ConditionGroup
  icon: string
}

export const CONDITIONS: ConditionDef[] = [
  { key: 'rain', question: 'Rain expected?', tag: 'Rain', group: 'weather', icon: 'droplet' },
  { key: 'snow', question: 'Snow expected?', tag: 'Snow', group: 'weather', icon: 'snow' },
  { key: 'bugs', question: 'Heavy bugs expected?', tag: 'Bugs', group: 'weather', icon: 'bug' },
  { key: 'sun', question: 'High sun exposure?', tag: 'Sun', group: 'weather', icon: 'sun' },
  { key: 'wife', question: 'Wife coming?', tag: 'Wife', group: 'party', icon: 'user' },
  { key: 'kids', question: 'Kids coming?', tag: 'Kids', group: 'party', icon: 'users' },
  { key: 'hiking', question: 'Hiking (non-hunting) this trip?', tag: 'Hiking', group: 'activity', icon: 'mountain' },
  { key: 'fishing', question: 'Fishing this trip?', tag: 'Fishing', group: 'activity', icon: 'fish' },
  { key: 'waterfowl', question: 'Waterfowl hunting (not big game)?', tag: 'Waterfowl', group: 'activity', icon: 'target' },
  { key: 'blaze', question: 'Blaze orange required?', tag: 'Blaze', group: 'activity', icon: 'alert' },
  { key: 'sxsIce', question: 'Bring ice for the side-by-side cooler too?', tag: 'SxS ice', group: 'activity', icon: 'box' },
  { key: 'towSxs', question: 'Towing side-by-side + trailer?', tag: 'Tow SxS', group: 'towing', icon: 'truck' },
  { key: 'towHauler', question: 'Towing Toy Hauler?', tag: 'Tow hauler', group: 'towing', icon: 'truck' },
]

export const CONDITION_BY_KEY = Object.fromEntries(CONDITIONS.map((c) => [c.key, c])) as Record<
  ConditionKey,
  ConditionDef
>

export const CONDITION_GROUPS: { key: ConditionGroup; label: string }[] = [
  { key: 'weather', label: 'Weather' },
  { key: 'party', label: 'Who’s coming' },
  { key: 'activity', label: 'Activities' },
  { key: 'towing', label: 'Towing' },
]

export function isConditionKey(v: string): v is ConditionKey {
  return v in CONDITION_BY_KEY
}
