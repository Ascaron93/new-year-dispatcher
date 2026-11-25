import { ArrowRight, Compass } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { OPERATIONS, RULES, TOTAL_TURNS } from '../../supabase/functions/_shared/config.ts'
import type { Game } from '../../supabase/functions/_shared/types.ts'

const steps = ['actions','map','transfer','firstTurn','elves','magic','incident','finish'] as const
export type GuideStep = typeof steps[number]

type Cue = {target:string; title:string; text:string; button?:string}

function cueFor(step:GuideStep,game:Game,inline:boolean):Cue {
  switch (step) {
    case 'actions': return {
      target:'actions',title:'Ваши первые распоряжения',
      text:'Доставьте подарки до полуночи. У вас ' + TOTAL_TURNS + ' хода и ' + RULES.actionsPerTurn + ' действия в каждом. Запас действий обновляется после завершения хода.',
      button:'Показать карту',
    }
    case 'map': return {
      target:'europe',title:'Найдите регион на карте',
      text:'Цвет метки показывает прогноз доставки. Откройте Европу, чтобы посмотреть, сколько подарков и экипажей нужно региону.',
    }
    case 'transfer': return inline ? {
      target:'crew-transfer',title:'Отправьте один экипаж',
      text:'В поле «Откуда» указано число свободных экипажей. Нажмите «Перевести сюда». Это стоит 1 действие.',
    } : {
      target:'europe',title:'Откройте карточку региона',
      text:'Выберите регион на карте. Команда «Перевести сюда» находится в блоке «Перевод экипажей».',
    }
    case 'firstTurn': return {
      target:'end-turn',title:'Завершите ход',
      text:'Игровые часы сдвинутся на ' + RULES.turnMinutes + ' минут. Экипаж прибудет, мастерская выпустит подарки, а запас действий обновится.',
    }
    case 'elves': return !inline && !game.actionPoints ? {
      target:'end-turn',title:'Восстановите запас действий',
      text:'Действия закончились. Завершите ход, чтобы перераспределить эльфов на следующем.',
    } : inline ? {
      target:'elf-transfer',title:'Усильте контроль качества',
      text:'По умолчанию выбраны три эльфа из резерва и отдел качества. Нажмите «Перераспределить эльфов», чтобы снизить риск ошибок.',
    } : {
      target:'elves',title:'Распределите эльфов',
      text:'Откройте «Эльфы» в панели ресурсов. Вы сможете перевести работников между производством, упаковкой, контролем качества и техобслуживанием.',
    }
    case 'magic': return !inline && game.actionPoints<2 ? {
      target:'end-turn',title:'Нужно два действия',
      text:'На этом ходу действий для ускорения уже не хватает. Завершите ход, чтобы восстановить запас.',
    } : inline ? {
      target:'boost',title:'Ускорьте доставку',
      text:'«Ускорить доставку» даёт региону временный прирост скорости. Это стоит 2 действия и ' + OPERATIONS.boost.magic + ' единиц магии. Выберите регион в этом окне.',
    } : {
      target:'magic',title:'Откройте магический контур',
      text:'Нажмите «Магия» в панели ресурсов. Мощное распоряжение ускорит доставку, но оставит меньше действий на другие задачи.',
    }
    case 'incident': {
      const incident = [...game.incidents].sort((a,b)=>a.deadline-b.deadline)[0]
      if (incident && game.actionPoints) return {
        target:'incident-'+incident.id,title:'Выберите ответ на инцидент',
        text:'Срок решения указан в верхней строке карточки. Сравните цену и последствия вариантов, затем выберите один за 1 действие.',
      }
      return {
        target:'end-turn',title:incident?'Восстановите запас действий':'Дождитесь входящего сигнала',
        text:incident
          ? 'На этом ходу действия закончились. Завершите ход. Если срок инцидента не истечёт, вы сможете ответить на него на следующем.'
          : 'Завершите ход. Когда поступит первый сигнал, его карточка появится в панели «Инциденты».',
      }
    }
    case 'finish': return {
      target:'plan',title:'Продолжайте эту смену',
      text:'Стремитесь доставить не менее 95% подарков и удержать ошибки в пределах 3%. Все сделанные распоряжения уже учтены в текущей игре.',
      button:'Продолжить операцию',
    }
  }
}

function getAnchor(card:HTMLElement,target:string) {
  const root=card.closest('dialog') ?? document
  return Array.from(root.querySelectorAll<HTMLElement|SVGElement>('[data-guide-target]')).reverse()
    .find(node=>node.dataset.guideTarget===target && node.getClientRects().length>0)
}

function fit(value:number,min:number,max:number) {
  return Math.max(min,Math.min(value,max))
}

function placeCard(card:HTMLElement,anchor?:HTMLElement|SVGElement) {
  const margin=12
  const gap=12
  const {offsetHeight:height,offsetWidth:width}=card
  const viewWidth=document.documentElement.clientWidth
  const viewHeight=window.innerHeight
  const box=anchor?.getBoundingClientRect()
  const incident=anchor?.closest('.incident-card')?.getBoundingClientRect()
  const blocked=incident ?? box
  const sides=box && blocked ? {
    bottom:{left:box.left+(box.width-width)/2,top:blocked.bottom+gap,room:viewHeight-blocked.bottom,size:height},
    top:{left:box.left+(box.width-width)/2,top:blocked.top-height-gap,room:blocked.top,size:height},
    right:{left:blocked.right+gap,top:box.top+(box.height-height)/2,room:viewWidth-blocked.right,size:width},
    left:{left:blocked.left-width-gap,top:box.top+(box.height-height)/2,room:blocked.left,size:width},
  } : null
  const order=incident ? ['left','top','right','bottom'] as const : ['bottom','top','right','left'] as const
  const side=sides && order.find(key=>sides[key].room>=gap+margin+sides[key].size)
  const choice=side && sides?.[side]
  const left=fit(choice?.left ?? margin,margin,viewWidth-width-margin)
  const top=fit(choice?.top ?? (incident ? incident.top-height-gap : viewHeight-height-margin),margin,viewHeight-height-margin)
  card.style.left=left+'px'
  card.style.top=top+'px'
  card.dataset.side=side || ''
  if (box) {
    card.style.setProperty('--guide-arrow-x',fit(box.left+box.width/2-left,14,width-14)+'px')
    card.style.setProperty('--guide-arrow-y',fit(box.top+box.height/2-top,14,height-14)+'px')
  }
  card.style.visibility='visible'
}

export function GameGuide({step,game,inline=false,advance,skip}:{
  step:GuideStep;game:Game;inline?:boolean;advance:()=>void;skip:()=>void
}) {
  const cue=cueFor(step,game,inline)
  const ref=useRef<HTMLElement>(null)
  const primary=useRef<HTMLButtonElement>(null)

  useLayoutEffect(()=>{
    const card=ref.current
    if (!card) return
    let anchor:HTMLElement|SVGElement|undefined
    let originalDescription:string|null=null
    let frame=0
    function position() {
      if (card && !inline) placeCard(card,anchor)
    }
    const observer=new ResizeObserver(position)
    const start=requestAnimationFrame(()=>{
      anchor=getAnchor(card,cue.target)
      if (anchor) {
        anchor.setAttribute('data-guide-current','')
        originalDescription=anchor.getAttribute('aria-describedby')
        anchor.setAttribute('aria-describedby',[originalDescription,'game-guide-instruction'].filter(Boolean).join(' '))
        const box=anchor.getBoundingClientRect()
        const hud=document.querySelector('.turn-hud')
        const stickyBottom=hud && !hud.contains(anchor) && window.matchMedia('(max-width: 680px)').matches
          ? Math.max(0,hud.getBoundingClientRect().bottom) : 0
        if (!inline && (box.top<stickyBottom+8 || box.bottom>window.innerHeight-8))
          anchor.scrollIntoView({block:'center',inline:'nearest'})
        observer.observe(anchor)
      }
      position()
      if (cue.button) primary.current?.focus({preventScroll:true})
      else if (anchor?.matches(':enabled, [tabindex]')) anchor.focus({preventScroll:true})
    })
    const refresh=()=>{
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(position)
    }
    observer.observe(card)
    window.addEventListener('resize',refresh)
    window.addEventListener('scroll',refresh,true)
    return ()=>{
      cancelAnimationFrame(start)
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize',refresh)
      window.removeEventListener('scroll',refresh,true)
      if (anchor) {
        anchor.removeAttribute('data-guide-current')
        if (originalDescription) anchor.setAttribute('aria-describedby',originalDescription)
        else anchor.removeAttribute('aria-describedby')
      }
    }
  },[cue.target,cue.button,inline])

  const hint=<aside className={'coach-card'+(inline?' inline':' floating')} ref={ref} aria-label="Подсказка по игре">
    <div className="coach-head"><Compass size={15}/><span>Первые шаги · {steps.indexOf(step)+1} из {steps.length}</span></div>
    <div aria-live="polite"><h3>{cue.title}</h3><p id="game-guide-instruction">{cue.text}</p></div>
    <div className="coach-actions">
      <button type="button" className="text-button" onClick={skip}>Скрыть подсказки</button>
      {cue.button && <button type="button" className="primary" ref={primary} onClick={advance}>{cue.button} <ArrowRight size={14}/></button>}
    </div>
  </aside>
  return inline ? hint : createPortal(hint,document.body)
}
