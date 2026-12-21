import { github } from '../../src/sync/github'

test('a public repository is refused before anything is uploaded', async () => {
  const api = vi.fn(async () => new Response(JSON.stringify({ private: false })))
  const remote = github(api)
  await expect(remote.write(new Uint8Array([1]))).rejects.toThrow('비공개')
  await expect(remote.head()).rejects.toThrow('공개 저장소')
  await expect(remote.write(new Uint8Array([1]))).rejects.toThrow('비공개')
  expect(api).toHaveBeenCalledTimes(1)
})
