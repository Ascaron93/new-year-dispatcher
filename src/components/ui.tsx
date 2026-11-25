import { ArrowLeft, AudioLines, Radio, Snowflake, Volume2, VolumeX, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useProfile } from '../services/profile.ts'

export function Brand({home}: {home: () => void}) {
  return <button type="button" className="brand" onClick={home}>
    <span className="brand-mark"><Snowflake size={23}/></span>
    <span><strong>Северный контур</strong><small>ОПЕРАТИВНЫЙ ЦЕНТР</small></span>
  </button>
}

export function SoundButton() {
  const muted = useProfile(state => state.settings.muted)
  const configure = useProfile(state => state.configure)
  return <button type="button" className="icon-button" onClick={() => configure({muted:!muted})}
    aria-label={muted ? 'Включить звук' : 'Выключить звук'} title={muted ? 'Включить звук' : 'Выключить звук'}>
    {muted ? <VolumeX size={18}/> : <Volume2 size={18}/>}
  </button>
}

export function PageHead({title,detail,back}: {title: string; detail?: string; back: () => void}) {
  return <header className="page-head"><button type="button" className="text-button" onClick={back}><ArrowLeft size={16}/> Назад</button>
    <h1>{title}</h1>{detail && <p>{detail}</p>}</header>
}

export function Modal({title,close,children}: {title: string; close: () => void; children: ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close() },[])
  return <dialog className="modal" ref={ref} aria-labelledby="dialog-title" onCancel={event => {event.preventDefault();close()}}>
    <header><h2 id="dialog-title">{title}</h2><button type="button" className="icon-button" onClick={close} aria-label="Закрыть"><X size={18}/></button></header>
    {children}
  </dialog>
}

export function SettingsFields() {
  const {settings,configure} = useProfile()
  return <div className="settings-fields">
    <h3><AudioLines size={17}/> Звук</h3>
    {([['master','Общая громкость'],['music','Музыка'],['effects','Эффекты']] as const).map(([key,label]) =>
      <label className="slider" key={key}><span>{label}<b>{Math.round(settings[key]*100)}%</b></span>
        <input type="range" min="0" max="100" value={Math.round(settings[key]*100)}
          onChange={event => configure({[key]:Number(event.target.value)/100})}/></label>)}
    <label className="check-label"><input type="checkbox" checked={settings.muted} onChange={event => configure({muted:event.target.checked})}/> Отключить звук</label>
    <h3><Radio size={17}/> Интерфейс</h3>
    <label className="check-label"><input type="checkbox" checked={settings.motion} onChange={event => configure({motion:event.target.checked})}/> Декоративные анимации</label>
  </div>
}
