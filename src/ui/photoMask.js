// 사진을 화면에 올리고 개인정보를 검은 칸으로 가린다 (Step 2-4). 가린 칸은 보낼 사진에 직접 칠해져 되돌릴 수 없다.
import { fitSize } from '../domain/certificate.js'
import { h } from './dom.js'

const JPEG_QUALITY = 0.9
const MIN_MASK = 6

const newCanvas = (width, height, attrs = {}) => {
  const canvas = h('canvas', attrs)
  Object.assign(canvas, { width, height })
  return canvas
}

// 파일 → 크기를 줄인 사진. 다시 그리면서 촬영 위치 같은 사진 속 숨은 정보도 빠진다
export const loadPhoto = async (file) => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const { width, height } = fitSize(bitmap.width, bitmap.height)
  const canvas = newCanvas(width, height)
  const pen = canvas.getContext('2d')
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, width, height)
  pen.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return canvas
}

const paint = (canvas, photo, masks) => {
  const pen = canvas.getContext('2d')
  pen.drawImage(photo, 0, 0)
  pen.fillStyle = '#000'
  masks.forEach((m) => pen.fillRect(m.x, m.y, m.width, m.height))
}

export const maskedJpeg = (photo, masks) => {
  const canvas = newCanvas(photo.width, photo.height)
  paint(canvas, photo, masks)
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY).split(',')[1]
}

const rectOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) })

// 끌어서 검은 칸을 그리는 사진. 한 칸을 다 그리면 onAdd(칸)을 부른다
export const maskCanvas = (photo, masks, { onAdd, locked }) => {
  const canvas = newCanvas(photo.width, photo.height, { class: `mask-canvas ${locked ? 'locked' : ''}`, role: 'img', 'aria-label': '수료증 가리기' })
  const box = { start: null }
  const pointOf = (event) => {
    const area = canvas.getBoundingClientRect()
    const clamp = (value, max) => Math.min(Math.max(value, 0), max)
    return {
      x: clamp(((event.clientX - area.left) / area.width) * canvas.width, canvas.width),
      y: clamp(((event.clientY - area.top) / area.height) * canvas.height, canvas.height),
    }
  }
  paint(canvas, photo, masks)
  if (locked) return canvas
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault()
    canvas.setPointerCapture(event.pointerId)
    box.start = pointOf(event)
  })
  canvas.addEventListener('pointermove', (event) => {
    if (box.start) paint(canvas, photo, [...masks, rectOf(box.start, pointOf(event))])
  })
  canvas.addEventListener('pointerup', (event) => {
    if (!box.start) return
    const mask = rectOf(box.start, pointOf(event))
    box.start = null
    if (mask.width >= MIN_MASK && mask.height >= MIN_MASK) onAdd(mask)
    else paint(canvas, photo, masks)
  })
  canvas.addEventListener('pointercancel', () => {
    box.start = null
    paint(canvas, photo, masks)
  })
  return canvas
}
