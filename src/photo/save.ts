/** 보고 있는 사진을 이 기기에 저장한다. 폰에서는 공유 창(사진에 저장)을, PC에서는 내려받기를 쓴다. */
export async function savePhotoFile(url: string, name: string): Promise<void> {
  const blob = await (await fetch(url)).blob()
  const file = new File([blob], `${name}.${blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'}`, { type: blob.type })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }) }
    catch (e) { if ((e as Error).name === 'AbortError') return } // 사용자가 닫음. 다른 까닭이면 내려받기로 넘어간다
  }
  const href = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = href
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 10_000)
}
