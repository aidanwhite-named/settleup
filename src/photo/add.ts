import { savePhoto } from '../store/db'
import { resizeImage } from './resize'

/** 화면에 그대로 보여 줄 까닭이 있는 사진 오류 */
export class PhotoError extends Error {}

/** 고른 사진을 줄여 저장한다. 읽지 못한 사진이 있어도 나머지는 저장하고, 몇 장이 빠졌는지 알려 준다. */
export async function addPhotos(files: FileList | File[]): Promise<{ ids: string[]; failed: number }> {
  const ids: string[] = []
  let failed = 0
  for (const f of Array.from(files)) {
    try { ids.push(await savePhoto(await resizeImage(f, 1600))) }
    catch { failed++ }
  }
  return { ids, failed }
}

export const photoFailText = (n: number) => `사진 ${n}장을 넣지 못했어요. JPG나 PNG 사진으로 다시 골라 주세요`
