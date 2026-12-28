import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n/I18nContext.jsx'

// Фото крупно поверх страницы. Закрывается крестиком, Esc или нажатием в любом месте.
// Портал в body нужен, чтобы окно не обрезалось карточками с overflow-hidden.
export default function PhotoViewer({ src, name, onClose }) {
  const { t } = useI18n()
  const closeRef = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const before = document.activeElement
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (e) => e.key === 'Escape' && onCloseRef.current()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      before?.focus?.({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-navy-950/80 backdrop-blur-sm grid place-items-center p-4 animate-fadein cursor-zoom-out"
      role="dialog"
      aria-modal="true"
      aria-label={name || t('Фото')}
      onClick={(e) => {
        e.stopPropagation()
        onClose()
      }}
    >
      <button
        ref={closeRef}
        type="button"
        className="absolute right-4 top-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white grid place-items-center text-xl leading-none"
        aria-label={t('Закрыть')}
      >
        ×
      </button>
      <figure className="text-center">
        {/* Фото хранятся размером до 480 px, поэтому крупнее не растягиваем — будет мыльно. */}
        <img
          src={src}
          alt={name || ''}
          className="mx-auto rounded-2xl shadow-2xl object-contain"
          style={{ width: 'min(480px, 90vw)', maxHeight: '76vh' }}
        />
        {name && <figcaption className="mt-3 text-white font-semibold text-lg">{name}</figcaption>}
      </figure>
    </div>,
    document.body,
  )
}
