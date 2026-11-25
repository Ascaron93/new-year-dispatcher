import { useLayoutEffect, useRef, useState } from 'react'
import { RadioDialog } from './RadioDialog.tsx'
import type { GuideCue } from '../story/guide.config.ts'

type Hole={x:number;y:number;width:number;height:number}
const focusable='button:not(:disabled),select:not(:disabled),input:not(:disabled),[tabindex="0"]'

export function GameGuide({cue,second,advance,skip,targetKey}:{
  cue:GuideCue;second:number;advance:()=>void;skip?:()=>void;targetKey?:string
}) {
  const [ready,setReady]=useState(cue.pages.length===1)
  const [holes,setHoles]=useState<Hole[]>([])
  const overlay=useRef<SVGSVGElement>(null)
  useLayoutEffect(()=>{
    const mask=overlay.current
    if (!mask || !cue.spotlight) return
    const radio=mask.parentElement!.querySelector<HTMLElement>('.guide-radio')!
    const tool=radio.closest<HTMLDialogElement>('dialog.guided-tool')
    const root=tool??mask.closest('.game-shell')!
    const targets=(names:readonly string[])=>Array.from(root.querySelectorAll<HTMLElement|SVGElement>(
      names.map(name=>'[data-guide-target="'+name+'"]').join(',')
    ))
    const anchors=targets(cue.spotlight)
    const controls=cue.controls?targets(cue.controls):[]
    const firstControl=()=>controls.map(element=>element.matches(focusable)?element:element.querySelector<HTMLElement>(focusable))
      .filter(element=>element?.getClientRects().length).at(0)
    const update=()=>{
      tool?.style.setProperty('--guide-radio-height',radio.getBoundingClientRect().height+'px')
      const clipping=tool?.querySelector('.guide-tool-scroll')?.getBoundingClientRect()
      setHoles(anchors.flatMap(element=>{
        const rect=element.getBoundingClientRect()
        if(!rect.width||!rect.height) return []
        const x=Math.max(0,rect.left-3)
        const y=Math.max(clipping?.top??0,rect.top-3)
        const right=Math.min(window.innerWidth,rect.right+3)
        const bottom=Math.min(window.innerHeight,clipping?.bottom??Infinity,rect.bottom+3)
        return bottom>y&&right>x?[{x,y,width:right-x,height:bottom-y}]:[]
      }))
    }
    update()
    const frame=requestAnimationFrame(()=>{
      const target=tool&&cue.id==='boost'?anchors[0]:firstControl()??anchors[0]
      if (target) {
        const box=target.getBoundingClientRect()
        if (box.bottom>radio.getBoundingClientRect().top-12 || box.top<70) {
          if (tool || (target!==anchors[0]&&cue.id!=='map')) target.scrollIntoView({block:'center'})
          else if (box.top>=70 || box.bottom>radio.getBoundingClientRect().top) target.scrollIntoView({block:'start'})
        }
        if (ready) firstControl()?.focus({preventScroll:true})
      }
      update()
    })
    const observer=new ResizeObserver(update)
    for (const element of [...anchors,radio]) observer.observe(element)
    function allowed(element:Element) {
      return radio.contains(element)||ready&&controls.some(control=>control.contains(element))
    }
    function guard(event:Event) {
      if (event.target instanceof Element&&!allowed(event.target)) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    function trap(event:KeyboardEvent) {
      if(event.key!=='Tab') return
      const options=Array.from(root.querySelectorAll<HTMLElement|SVGElement>(focusable))
        .filter(element=>element.getClientRects().length&&allowed(element))
      const index=options.findIndex(element=>element===document.activeElement)
      if (!options.length) return
      event.preventDefault()
      const from=index<0&&event.shiftKey?0:index
      options[(from+(event.shiftKey?-1:1)+options.length)%options.length]?.focus()
    }
    document.addEventListener('pointerdown',guard,true)
    document.addEventListener('click',guard,true)
    document.addEventListener('keydown',trap,true)
    window.addEventListener('scroll',update,true)
    window.addEventListener('resize',update)
    return ()=>{
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('pointerdown',guard,true)
      document.removeEventListener('click',guard,true)
      document.removeEventListener('keydown',trap,true)
      window.removeEventListener('scroll',update,true)
      window.removeEventListener('resize',update)
    }
  },[cue,ready,targetKey])

  const cutouts=holes.map(({x,y,width,height})=>' M'+x+' '+y+'h'+width+'v'+height+'h-'+width+'Z').join('')
  const viewport='M0 0H'+window.innerWidth+'V'+window.innerHeight+'H0Z'
  return <>
    {cue.spotlight&&<svg ref={overlay} className="guide-spotlight" aria-hidden="true">
      <path d={viewport+cutouts} fillRule="evenodd"/>
      {holes.map((hole,index)=><rect key={index} {...hole} rx={5}/>)}
    </svg>}
    <RadioDialog speaker={cue.speaker} second={second} pages={cue.pages} anchored={!!cue.spotlight}
      actionRequired={!!cue.controls} onReady={()=>setReady(true)} close={advance} lastLabel={cue.endLabel}
      actions={skip&&<button type="button" className="text-button" onClick={skip}>Скрыть подсказки</button>}/>
  </>
}
