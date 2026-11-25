import { ArrowRight, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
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

export function RadioDialog({speaker,second,pages,close,actions,disabled=false,error,title}:{
  speaker:Speaker;second:number;pages:readonly string[];close:()=>void;actions?:ReactNode
  disabled?:boolean;error?:string;title?:string
}) {
  const ref=useRef<HTMLDialogElement>(null)
  const nextButton=useRef<HTMLButtonElement>(null)
  const id=useId()
  const [page,setPage]=useState(0)
  const last=page===pages.length-1
  const character=characters[speaker]
  const Icon=speakerIcons[speaker]
  useEffect(()=>{
    const dialog=ref.current
    dialog?.showModal()
    nextButton.current?.focus({preventScroll:true})
    return ()=>dialog?.close()
  },[])

  return <dialog ref={ref} className="radio-dialog" aria-label={'Сообщение · '+character.name} aria-describedby={id}
    onCancel={event=>{event.preventDefault();if (last&&!disabled) close()}}>
    <div className="radio-card">
      <RadioPortrait speaker={speaker}/>
      <header className="radio-heading">
        <span className="radio-badge"><Icon aria-hidden="true"/></span>
        <div><h2>{character.name}</h2><p>{character.role}</p></div>
        <time>{gameTime(second)}</time>
      </header>
      <div className="radio-message" id={id} aria-live="polite">
        {title&&<p className="radio-subject">{title}</p>}
        <p>{pages[page]}</p>
      </div>
      {error&&<p className="radio-error form-note error" role="alert">{error}</p>}
      <footer className="radio-footer">
        {actions}
        {pages.length>1&&<span className="radio-page">{page+1} / {pages.length}</span>}
        <button ref={nextButton} type="button" className="primary radio-next" disabled={disabled}
          onClick={()=>last?close():setPage(page+1)}>
          {last?'Закрыть':'Далее'}{last?<X size={19}/>:<ArrowRight size={21}/>}
        </button>
      </footer>
    </div>
  </dialog>
}
