export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const long = Math.max(w, h)
  if (long <= max) return { w, h }
  const k = max / long
  return { w: Math.round(w * k), h: Math.round(h * k) }
}

/** 이미지를 긴 변 max로 줄여 JPEG로 반환 (브라우저 전용) */
export async function resizeImage(file: Blob, max: number, quality = 0.8): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const { w, h } = fitWithin(bmp.width, bmp.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('이미지 변환 실패'))), 'image/jpeg', quality),
  )
}
