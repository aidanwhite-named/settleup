import { useEffect, useState } from 'preact/hooks'
import { namedTrip, newDayTrip, newTrip, padMembers, type Trip } from '../model/types'
import { won } from '../model/validate'
import { listEntries, listTrips, saveTrip } from '../store/db'
import { removeTrip } from '../store/tripOps'
import { SyncBar } from './SyncBar'
import { SYNCED } from '../sync/auto'
import { Emblem } from './people'
import { upgradeStored } from '../store/upgrade'
import { importTrip } from '../store/backup'

export function TripList(props: { go(hash: string): void }) {
  const [trips, setTrips] = useState<{ trip: Trip; count: number; total: number }[] | null>(null)
  const [name, setName] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [people, setPeople] = useState('')
  const [msg, setMsg] = useState('')
  const load = async () => {
    setTrips(await Promise.all((await listTrips()).map(async t => {
      const trip = await upgradeStored(t)
      const entries = await listEntries(t.id)
      return { trip, count: entries.length, total: entries.filter(e => !e.personal).reduce((s, e) => s + e.amount, 0) }
    })))
  }
  useEffect(() => {
    load()
    addEventListener(SYNCED, load)
    return () => removeEventListener(SYNCED, load)
  }, [])

  const remove = async (t: Trip, count: number) => {
    if (!confirm(`'${t.name}' 여행을 지울까요?\n지출 ${count}건과 사진도 함께 지워지고, 되돌릴 수 없습니다.`)) return
    setMsg('')
    try {
      await removeTrip(t)
    } catch (e) {
      setMsg(`'${t.name}'을(를) 지우지 못했어요. ${(e as Error).message}`)
    }
    await load()
  }

  const createToday = async () => {
    const t = newDayTrip()
    await saveTrip(t)
    props.go(`#/trip/${t.id}/entries`)
  }
  const create = async (ev: Event) => {
    ev.preventDefault()
    const names = people.split(/[,，\n]/).map(s => s.trim()).filter(Boolean)
    if (!name.trim() || !start) return setMsg('여행 이름과 시작일을 입력하세요')
    const made = newTrip(name.trim(), start, end && end >= start ? end : start, names)
    const t = { ...made, members: padMembers(made.members), blankSlots: true }
    await saveTrip(t)
    props.go(`#/trip/${t.id}/entries`)
  }
  const restore = async (files: FileList | null) => {
    const f = files?.[0]
    if (!f) return
    try {
      const id = await importTrip(JSON.parse(await f.text()))
      props.go(`#/trip/${id}/entries`)
    } catch (e) {
      setMsg('백업 파일을 읽지 못했습니다')
    }
  }

  return (
    <main class="page">
      <header class="top"><a href="#/" aria-label="돌아가기"><Emblem /></a><div class="title"><h1>여행 목록</h1></div></header>
      <button type="button" class="primary wide-button" onClick={createToday}>+ 오늘 당일치기</button>
      {msg && <p class="warn" role="alert">{msg}</p>}
      <ul class="trip-list">
        {trips?.map(({ trip: t, count, total }) => (
          <li key={t.id}>
            <a href={`#/trip/${t.id}/entries`}>
              <strong>{t.name}</strong>
              <span class="muted">{t.startDate === t.endDate ? t.startDate : `${t.startDate} ~ ${t.endDate}`}{namedTrip(t).members.map((m, i) => (i ? ', ' : ' · ') + m.name).join('')}</span>
            </a>
            <span class="trip-total">{count > 0 ? won(total) : '지출 없음'}</span>
            <button type="button" class="ghost" aria-label={`${t.name} 지우기`} onClick={() => remove(t, count)}>지우기</button>
          </li>
        ))}
        {trips?.length === 0 && <li class="muted">아직 여행이 없어요.</li>}
      </ul>
      <SyncBar full />
      <details class="card">
        <summary>날짜와 일행을 정해서 만들기</summary>
        <form class="form" onSubmit={create}>
        <label class="field">여행 이름<input value={name} onInput={e => setName((e.target as HTMLInputElement).value)} placeholder="제주 2박3일" /></label>
        <div class="row">
          <label class="field grow">시작일<input type="date" value={start} onInput={e => setStart((e.target as HTMLInputElement).value)} /></label>
          <label class="field grow">종료일<input type="date" value={end} onInput={e => setEnd((e.target as HTMLInputElement).value)} /></label>
        </div>
        <label class="field">일행 (쉼표로 구분, 나중에 적어도 돼요)<input value={people} onInput={e => setPeople((e.target as HTMLInputElement).value)} placeholder="민수, 지연" /></label>
        <div class="row end"><button type="submit" class="primary">만들기</button></div>
        </form>
      </details>
      <label class="card restore">
        백업 파일에서 불러오기
        <input type="file" accept="application/json,.json" onChange={e => restore((e.target as HTMLInputElement).files)} />
      </label>
    </main>
  )
}
