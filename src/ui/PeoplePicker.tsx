import type { Trip } from '../model/types'

export function PayerSelect(props: { trip: Trip; value: string; onChange(v: string): void; label?: string }) {
  return (
    <label class="field">
      {props.label ?? '낸 사람'}
      <select value={props.value} onChange={e => props.onChange((e.target as HTMLSelectElement).value)}>
        {props.trip.members.map(m => <option value={m.id}>{m.name}</option>)}
      </select>
    </label>
  )
}

export function ParticipantChecks(props: { trip: Trip; value: string[]; onChange(v: string[]): void; legend?: string; compact?: boolean }) {
  const toggle = (id: string) =>
    props.onChange(
      props.value.includes(id)
        ? props.value.filter(x => x !== id)
        : props.trip.members.map(m => m.id).filter(x => x === id || props.value.includes(x)),
    )
  const checks = props.trip.members.map(m => (
    <label class="chip">
      <input type="checkbox" checked={props.value.includes(m.id)} onChange={() => toggle(m.id)} />
      {m.name}
    </label>
  ))
  if (props.compact) return <span class="chips">{checks}</span>
  return (
    <fieldset class="field">
      <legend>{props.legend ?? '함께한 사람'}</legend>
      <div class="chips">{checks}</div>
    </fieldset>
  )
}
