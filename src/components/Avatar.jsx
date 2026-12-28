import { useState } from 'react'
import PhotoViewer from './PhotoViewer.jsx'
import { useI18n } from '../i18n/I18nContext.jsx'

// zoom — по нажатию фото открывается крупно (если фото нет, остаётся обычная буква).
export default function Avatar({ zoom = false, ...props }) {
  return zoom && props.src ? <ZoomAvatar {...props} /> : <Picture {...props} />
}

function ZoomAvatar(props) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={t('Открыть фото')}
        aria-label={t('Открыть фото') + (props.name ? `: ${props.name}` : '')}
        className="block shrink-0 rounded-full cursor-zoom-in transition hover:brightness-110"
      >
        <Picture {...props} />
      </button>
      {open && <PhotoViewer src={props.src} name={props.name} onClose={() => setOpen(false)} />}
    </>
  )
}

function Picture({ src, name, size = 40, position }) {
  if (src) {
    const pos = position || { x: 50, y: 50 }
    return (
      <img
        src={src}
        alt=""
        draggable={false}
        className="rounded-full object-cover shrink-0"
        style={{ width: size, height: size, objectPosition: `${pos.x}% ${pos.y}%` }}
      />
    )
  }
  const initial = (name || '?').trim().charAt(0).toUpperCase() || '?'
  return (
    <div
      className="rounded-full bg-navy-100 text-navy-500 dark:bg-navy-800 dark:text-navy-400 font-semibold flex items-center justify-center shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {initial}
    </div>
  )
}
