/** 사람마다 정해진 색과 조각 모양. 격자는 같고, 조각이 놓인 방향만 다르다. */
const LOOKS: { bg: string; fg: string; shape: string }[] = [
  { bg: '#BCC6F0', fg: '#28326B', shape: '100% 0 0 0' },
  { bg: '#F9CBB9', fg: '#6B2A12', shape: '0 0 0 100%' },
  { bg: '#BADFCD', fg: '#184A36', shape: '0 100% 0 100%' },
  { bg: '#F7E3AC', fg: '#5A4300', shape: '0 0 100% 0' },
  { bg: '#E6C8DF', fg: '#5C2350', shape: '100% 0 100% 0' },
  { bg: '#C1E2EF', fg: '#164A5E', shape: '0 100% 0 0' },
  { bg: '#DDD1C6', fg: '#4A3B2F', shape: '100% 100% 0 0' },
  { bg: '#DDE7B5', fg: '#434D12', shape: '0 0 100% 100%' },
]
export const personLook = (index: number) => LOOKS[Math.max(0, index) % LOOKS.length]

export function Mark(props: { index: number }) {
  const { bg, shape } = personLook(props.index)
  return <i class="mark" aria-hidden="true" style={{ background: bg, borderRadius: shape }} />
}

export const Emblem = () => <img class="emblem" src="/emblem.svg" alt="" width="34" height="34" />
