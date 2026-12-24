import type { InputHTMLAttributes } from 'react'

/** On / off switch, the theme's `.toggle`. Inside another <label> (a whole row that toggles), pass `inLabel`
 *  so it renders as a span: a label inside a label would flip the switch twice. */
export function Toggle({ inLabel, ...input }: InputHTMLAttributes<HTMLInputElement> & { inLabel?: boolean }) {
  const body = (
    <>
      <input type="checkbox" {...input} />
      <span />
    </>
  )
  return inLabel ? <span className="toggle">{body}</span> : <label className="toggle">{body}</label>
}
