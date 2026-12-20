import type { Entry } from '../../src/model/types'

export function entry(p: Partial<Entry>): Entry {
  return {
    id: p.id ?? Math.random().toString(36).slice(2),
    tripId: 't',
    at: '2027-01-10T12:00',
    place: { name: '장소' },
    category: 'meal',
    amount: 0,
    payerId: 'a',
    participantIds: ['a', 'b', 'c'],
    personal: false,
    memo: '',
    photoIds: [],
    items: [],
    ...p,
  }
}
