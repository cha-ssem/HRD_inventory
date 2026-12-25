// 로고 그림을 저장할 수 있는 크기로 줄인다. 투명한 배경이 남는 PNG를 먼저 쓰고, 넘치면 JPG로 바꾼다
import { MAX_LOGO_LENGTH } from '../domain/logo.js'
import { fail } from '../domain/result.js'
import { h } from './dom.js'

const TYPES = ['image/png', 'image/jpeg']
const MAX_FILE_BYTES = 10 * 1024 * 1024
const TRIES = [['image/png', 800], ['image/png', 600], ['image/png', 450], ['image/jpeg', 800], ['image/jpeg', 600], ['image/jpeg', 450], ['image/jpeg', 300], ['image/jpeg', 200]]
const JPEG_QUALITY = 0.85

const draw = (bitmap, type, maxWidth) => {
  // 세로로 긴 그림도 너무 커지지 않게 높이는 너비의 반까지
  const scale = Math.min(1, maxWidth / bitmap.width, maxWidth / 2 / bitmap.height)
  const canvas = h('canvas')
  Object.assign(canvas, { width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)) })
  const pen = canvas.getContext('2d')
  if (type === 'image/jpeg') {
    pen.fillStyle = '#fff'
    pen.fillRect(0, 0, canvas.width, canvas.height)
  }
  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL(type, JPEG_QUALITY)
}

export const readLogo = async (file) => {
  if (!TYPES.includes(file.type)) return fail('로고는 PNG 또는 JPG 그림만 넣을 수 있습니다.')
  if (file.size > MAX_FILE_BYTES) return fail('로고 파일은 10MB까지 넣을 수 있습니다.')
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null)
  if (!bitmap) return fail('그림을 읽을 수 없습니다. 다른 파일로 다시 해 주세요.')
  const fit = TRIES.reduce((found, [type, width]) => {
    if (found) return found
    const url = draw(bitmap, type, width)
    return url.length <= MAX_LOGO_LENGTH ? url : ''
  }, '')
  bitmap.close()
  return fit ? { ok: true, value: fit } : fail('로고 그림이 너무 큽니다. 더 단순하거나 작은 그림을 넣어 주세요.')
}
