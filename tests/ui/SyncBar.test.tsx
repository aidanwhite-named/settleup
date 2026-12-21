import 'fake-indexeddb/auto'
import { render, screen, fireEvent, waitFor } from '@testing-library/preact'
import { browserBackend } from '../../src/store/backend'
import { SyncBar } from '../../src/ui/SyncBar'

afterEach(() => vi.unstubAllGlobals())

test('a wrong key is reported and not stored; a good one connects', async () => {
  let status = 401
  const sha = 'a'.repeat(40)
  const replies: Record<string, unknown> = { '': { private: true }, '/git/ref/heads/main': { object: { sha } }, [`/git/commits/${sha}`]: { tree: { sha } }, [`/git/trees/${sha}?recursive=1`]: { tree: [] } }
  const calls: RequestInit[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push(init)
    return new Response(JSON.stringify(status === 200 ? replies[url.replace('https://api.github.com/repos/me/data', '')] : {}), { status })
  })
  render(<SyncBar full />)
  fireEvent.click(screen.getByRole('button', { name: '깃허브 연결' }))
  fireEvent.input(screen.getByLabelText('저장소'), { target: { value: 'https://github.com/me/data' } })
  fireEvent.input(screen.getByLabelText('깃허브 키'), { target: { value: 'k1' } })
  fireEvent.click(screen.getByRole('button', { name: '연결' }))
  expect((await screen.findByRole('alert')).textContent).toContain('키가 맞지 않거나')
  expect(localStorage.getItem('settleup.github.key')).toBeNull()

  status = 200
  fireEvent.click(screen.getByRole('button', { name: '연결' }))
  await screen.findByText(/깃허브에 저장됨/)
  expect((calls.at(-1)!.headers as Record<string, string>).authorization).toBe('Bearer k1')
  expect((await browserBackend.getState())!.repo).toBe('me/data')

  vi.stubGlobal('confirm', () => true)
  fireEvent.click(screen.getByRole('button', { name: '연결 끊기' }))
  await waitFor(() => expect(localStorage.getItem('settleup.github.key')).toBeNull())
  await screen.findByRole('button', { name: '깃허브 연결' })
})
