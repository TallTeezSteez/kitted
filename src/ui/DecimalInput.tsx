// Number input that keeps what you type ("3.", "3.0", "0.4") while you type it.
// A controlled input bound straight to a parsed number drops the trailing "." on
// every keystroke, so you could never get past the whole-number part.

import { useState } from 'react'
import { parseNum } from '../lib/format'

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'inputMode'> & {
  value: number | null | undefined
  onChange: (n: number | null) => void
}

export function DecimalInput({ value, onChange, ...rest }: Props) {
  const [text, setText] = useState(value == null ? '' : String(value))
  const [seen, setSeen] = useState(value)
  // The value changed from outside (e.g. "Local price" or Reset): show it.
  if (value !== seen) {
    setSeen(value)
    if (parseNum(text) !== (value ?? null)) setText(value == null ? '' : String(value))
  }
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        const s = e.target.value
        if (!/^\$?[\d,]*\.?\d*$/.test(s)) return
        setText(s)
        const n = parseNum(s)
        setSeen(n)
        onChange(n)
      }}
    />
  )
}
