/** Cloudflare KV를 흉내 낸 저장소 */
export function fakeKV() {
  const m = new Map<string, { value: any; metadata?: unknown }>()
  return {
    get: async (k: string) => m.get(k)?.value ?? null,
    getWithMetadata: async (k: string, type?: string) => ({ value: type === 'stream' && m.has(k) ? new Response(m.get(k)!.value).body : m.get(k)?.value ?? null, metadata: m.get(k)?.metadata ?? null }),
    put: async (k: string, value: any, o?: { metadata?: unknown }) => { m.set(k, { value, metadata: o?.metadata }) },
    delete: async (k: string) => { m.delete(k) },
    list: async ({ prefix }: { prefix: string }) => ({ keys: [...m].filter(([k]) => k.startsWith(prefix)).map(([name, v]) => ({ name, metadata: v.metadata })) }),
    size: () => m.size,
  }
}
