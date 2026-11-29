import { AlertTriangle, ArrowRight } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { gameTime } from '../../supabase/functions/_shared/config.ts'
import portraitImage from '../assets/character-portraits.png?url'
import { portraits, portraitSheet, speakerIcons } from '../story/portraits.config.ts'
import { characters } from '../story/world.config.ts'
import type { Speaker } from '../story/world.config.ts'

export function RadioPortrait({speaker}:{speaker:Speaker}) {
  const portrait=portraits[speaker]
  if (!portrait) {
    const Icon=speakerIcons[speaker]
    return <span className="radio-portrait radio-portrait-symbol" aria-hidden="true"><Icon/></span>
  }
  const [x,y,width,height]=portrait
  const style:CSSProperties={
    aspectRatio:width/height,
    backgroundImage:'url("'+portraitImage+'")',
    backgroundSize:(portraitSheet.width/width*100)+'% '+(portraitSheet.height/height*100)+'%',
    backgroundPosition:(x/(portraitSheet.width-width)*100)+'% '+(y/(portraitSheet.height-height)*100)+'%',
  }
  return <span className="radio-portrait" style={style} aria-hidden="true"/>
}

export function RadioDialog({speaker,second,pages,close,title,portraitBackground,anchored=false,actionRequired=false,hasNext=false,onReady,closeLabel='Закрыть'}:{
  speaker:Speaker;second:number;pages:readonly string[];close:()=>void
  title?:string;portraitBackground?:string;anchored?:boolean;actionRequired?:boolean;hasNext?:boolean;onReady?:()=>void;closeLabel?:string
}) {
  const ref=useRef<HTMLDialogElement>(null)
  const nextButton=useRef<HTMLButtonElement>(null)
  const id=useId()
  const [page,setPage]=useState(0)
  const message=useRef<HTMLDivElement>(null)
  const last=page===pages.length-1
  const continues=!last||hasNext
  const character=characters[speaker]
  const hostile=speaker==='grinch'
  const Icon=hostile?AlertTriangle:speakerIcons[speaker]
  useEffect(()=>{
    const dialog=ref.current
    if (!anchored) dialog?.showModal()
    nextButton.current?.focus({preventScroll:true})
    return ()=>dialog?.close()
  },[anchored])

  const label='Сообщение · '+character.name
  const className='radio-dialog'+(hostile?' radio-intrusion':'')
  const card=<div className="radio-card">
      <div className="radio-card-portrait" style={portraitBackground?{background:portraitBackground,padding:6}:undefined}><RadioPortrait speaker={speaker}/></div>
      {hostile&&<span className="radio-interference" aria-hidden="true"/>}
      <header className="radio-heading">
        <span className="radio-badge"><Icon aria-hidden="true"/></span>
        <div><h2>{character.name}</h2><p>{hostile?'Внешняя угроза':character.role}</p></div>
        <time>{gameTime(second)}</time>
      </header>
      <div className="radio-message" ref={message} id={id} aria-live="polite">
        {title&&<p className="radio-subject">{title}</p>}
        <p>{pages[page]}</p>
      </div>
      <footer className="radio-footer">
        {pages.length>1&&<span className="radio-page">{page+1} / {pages.length}</span>}
        {(!actionRequired||!last)&&<button ref={nextButton} type="button" className="primary radio-next" onClick={()=>{
          if(last) close()
          else {
            if(message.current) message.current.scrollTop=0
            setPage(page+1)
            if(page+1===pages.length-1) onReady?.()
          }
        }}>{continues?<>Далее <ArrowRight size={19}/></>:closeLabel}</button>}
      </footer>
    </div>
  if (anchored) return <section className={className+' guide-radio'} role="dialog" aria-label={label} aria-describedby={id}>{card}</section>
  return <dialog ref={ref} className={className} aria-label={label} aria-describedby={id}
    onCancel={event=>{event.preventDefault();if (!continues&&!actionRequired) close()}}>
    {card}
  </dialog>
}
