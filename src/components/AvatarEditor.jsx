import { useRef, useState } from 'react'
import { fileToResizedDataUrl } from '../lib/image'
import Avatar from './Avatar.jsx'
import PhotoViewer from './PhotoViewer.jsx'
import { msg, useI18n } from '../i18n/I18nContext.jsx'

const CENTER = { x: 50, y: 50 }
// Сдвиг меньше этого — нажатие (открыть фото), больше — перетаскивание.
const DRAG_FROM = 5

function clamp(v) {
  return Math.max(0, Math.min(100, v))
}

// Аватар с загрузкой фото и перетаскиванием внутри круга, чтобы выбрать видимый центр
// (photoPosition хранится в процентах и применяется как CSS object-position).
export default function AvatarEditor({ photo, position, name, onPhotoChange, onPositionChange, onRemove, size = 128 }) {
  const { t } = useI18n()
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [open, setOpen] = useState(false)
  const dragRef = useRef(null)

  const pos = position || CENTER

  async function handleFileChange(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError(msg('Выберите файл изображения.'))
      return
    }
    try {
      const dataUrl = await fileToResizedDataUrl(file, 480)
      onPhotoChange(dataUrl)
      onPositionChange(CENTER)
      setError('')
    } catch {
      setError(msg('Не удалось загрузить фото, попробуйте другой файл.'))
    }
  }

  function handlePointerDown(e) {
    if (!photo) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* pointer capture unsupported for this pointer — dragging still works via window listeners */
    }
    dragRef.current = { startX: e.clientX, startY: e.clientY, startPos: pos, moved: false }
  }

  function handlePointerMove(e) {
    if (!dragRef.current) return
    const { startX, startY, startPos } = dragRef.current
    const dx = e.clientX - startX
    const dy = e.clientY - startY
    if (!dragRef.current.moved) {
      if (Math.hypot(dx, dy) < DRAG_FROM) return
      dragRef.current.moved = true
      setDragging(true)
    }
    const sensitivity = 130 / size
    onPositionChange({
      x: clamp(startPos.x - dx * sensitivity),
      y: clamp(startPos.y - dy * sensitivity),
    })
  }

  function handlePointerUp(e) {
    if (e.type === 'pointerup' && dragRef.current && !dragRef.current.moved) setOpen(true)
    dragRef.current = null
    setDragging(false)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="flex items-center gap-4 flex-wrap">
      <div
        className={'rounded-full overflow-hidden select-none ring-1 ring-navy-100 dark:ring-navy-700 ' + (photo ? (dragging ? 'cursor-grabbing' : 'cursor-zoom-in') : '')}
        style={{ width: size, height: size, touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        title={photo ? t('Открыть фото') : undefined}
      >
        <Avatar src={photo} name={name} size={size} position={pos} />
      </div>
      {open && photo && <PhotoViewer src={photo} name={name} onClose={() => setOpen(false)} />}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <label className="btn-secondary text-sm cursor-pointer">
            {t('Загрузить фото')}
            <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
          </label>
          {photo && (
            <button type="button" onClick={onRemove} className="text-sm text-danger-500 hover:text-danger-600">
              {t('Удалить фото')}
            </button>
          )}
        </div>
        {photo && (
          <p className="text-xs text-navy-400 dark:text-navy-500">{t('Нажмите на фото, чтобы увеличить. Перетащите внутри круга, чтобы выбрать центр.')}</p>
        )}
        {error && <p className="text-xs text-danger-500">{t(error)}</p>}
      </div>
    </div>
  )
}
