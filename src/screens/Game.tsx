import {
  AlertTriangle, ArrowLeft, ArrowRight, AudioLines, Bolt, CheckCircle2, ChevronDown, ChevronRight, Clock3,
  Crosshair, Factory, Gift, ListFilter, MapPin, MessageSquareText, Package, Radio, RotateCcw,
  Settings2, Shield, Snowflake, SquareActivity, Truck, UsersRound, Wrench,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { gameTime, REGIONS, RULES, TOTAL_TURNS } from '../../supabase/functions/_shared/config.ts'
import { crewAt, progress, productionRate, regionName, turnNumber } from '../../supabase/functions/_shared/engine.ts'
import { catalog, consequences, severityName } from '../../supabase/functions/_shared/events.ts'
import type { Directive, Game, RegionId } from '../../supabase/functions/_shared/types.ts'
import { Cost, deadlineText, ElfControls, MagicControls, OperationButton, RegionDetails, StockControls } from '../components/Operations.tsx'
import { GameGuide } from '../components/GameGuide.tsx'
import { CoinStack, Gold } from '../components/Gold.tsx'
import { firstReassignment, firstTransfer } from '../../supabase/functions/_shared/shift.ts'
import { Modal, SettingsFields, SoundButton } from '../components/ui.tsx'
import { WorldMap } from '../components/Map.tsx'
import { RadioDialog, RadioPortrait } from '../components/RadioDialog.tsx'
import { number, pct } from '../format.ts'
import { useSession } from '../services/session.ts'
import { useProfile } from '../services/profile.ts'
import { sound } from '../sound.ts'
import { incidentDispatch, radioLog, radioPages, storyCopy } from '../story/communications.ts'
import type { Dispatch } from '../story/communications.ts'
import { situation } from '../story/situation.ts'
import { atmosphereRules, characters, departments, world } from '../story/world.config.ts'
import { guideCues, welcome } from '../story/guide.config.ts'

type Tool = keyof typeof departments
const turnAnimationMs=1000

function TurnClock({running,onClick}:{running:boolean;onClick:()=>void}) {
  return <button type="button" className="primary end-turn" data-guide-target="end-turn" data-running={running||undefined}
    aria-label="Завершить ход" title="Завершить ход" disabled={running} onClick={onClick}>
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
      {Array.from({length:12},(_,index)=><path key={index} d={index%3===0?'M16 2.5v3.5':'M16 3v1.7'}
        transform={'rotate('+(30*index)+' 16 16)'} strokeWidth={index%3===0?1.8:1.2}/>)}
      <g className="turn-clock-hands" strokeWidth="2">
        <path d="M16 9v7l5 3"/>
        <circle cx="16" cy="16" r="1" fill="currentColor"/>
      </g>
    </svg>
  </button>
}

function ResourcePanel({game,open}:{game:Game;open:(tool:Tool)=>void}) {
  const ready = REGIONS.reduce((sum,region)=>sum + crewAt(game,region.id).length,0)
  const transit = game.crews.filter(crew=>crew.busy==='travel').length
  const resting = game.crews.filter(crew=>crew.busy==='rest').length
  const rows = [
    {key:'stock',name:'Готовые подарки',value:number(game.stock),detail:'≈ '+number(productionRate(game)*RULES.turnMinutes)+' / ход',icon:Package,color:'cyan'},
    {key:'transport',name:'Сани',value:ready+' / '+game.crews.length,detail:transit+' в пути · '+crewAt(game,'base').length+' на базе',icon:Truck,color:'cyan'},
    {key:'transport',name:'Олени',value:(ready*4)+' / '+(game.crews.length*4),detail:resting*4+' на отдыхе',icon:Snowflake,color:'sky'},
    {key:'elves',name:'Эльфы',value:number(game.elves.reduce((a,b)=>a+b,0)),detail:game.elves[4]+' в резерве',icon:UsersRound,color:'violet'},
    {key:'budget',name:'Бюджет',value:<Gold amount={game.budget}/>,detail:'Золотые монеты',icon:CoinStack,color:'gold'},
    {key:'magic',name:'Магия',value:number(game.magic)+' / 100',detail:'заряд контура',icon:Bolt,color:'violet',bar:game.magic},
    {key:'morale',name:'Мораль',value:pct(game.morale/100),detail:'состояние смены',icon:AudioLines,color:'green',bar:game.morale},
    {key:'integrity',name:'Инфраструктура',value:pct(game.integrity/100),detail:'работоспособность',icon:Factory,color:'cyan',bar:game.integrity},
  ] as const
  return <section className="panel resource-panel">
    <header className="panel-heading"><div><span className="panel-emblem"><Bolt size={18}/></span><div><h2>Ресурсы</h2><p>{world.location}</p></div></div></header>
    <div className="resource-rows">{rows.map(row=><button type="button" key={row.name} className="resource" data-guide-target={row.key} onClick={()=>open(row.key)}>
      <span className={'resource-icon '+row.color}><row.icon size={17}/></span>
      <span className="resource-data"><span><small>{row.name}</small><strong>{row.value}</strong></span>
        {'bar' in row ? <span className={'mini-bar '+row.color}><i style={{width:row.bar+'%'}}/></span> : <small>{row.detail}</small>}</span>
      <ChevronRight size={13} className="resource-arrow"/>
    </button>)}</div>
  </section>
}

function IncidentFeed({game,send,read,opening}:{game:Game;send:(value:Directive)=>boolean;read:(message:Dispatch)=>void;opening?:number}) {
  const [by,setBy] = useState('severity')
  const items = [...game.incidents].sort((a,b)=>by==='time' ? a.deadline-b.deadline : catalog[b.template].severity-catalog[a.template].severity || a.deadline-b.deadline)
  return <section className="panel incident-panel" id="incident-feed" tabIndex={-1} aria-label={world.inbox} data-guide-target="incidents">
    <header className="panel-heading"><div><span className="panel-emblem incident-emblem"><Radio size={18}/></span><div><h2>{world.inbox}</h2><p>Канал подразделений</p></div></div><span className="incident-count">{items.length}</span></header>
    <label className="incident-sort"><ListFilter size={14}/><select aria-label="Сортировка донесений" value={by} onChange={event=>setBy(event.target.value)}><option value="severity">По критичности</option><option value="time">По сроку решения</option></select></label>
    <div className="incident-list">
      {!items.length && <div className="incident-empty"><span><Shield size={27}/></span><strong>Эфир чист</strong><p>Сигналы появятся здесь. Пока проверьте прогноз по регионам.</p></div>}
      {items.map(item=>{
        const event = catalog[item.template]
        const message=incidentDispatch(game,item,item.id===opening)
        const speaker=characters[message.speaker]
        return <motion.article layout="position" className={'incident-card severity-'+event.severity} key={item.id}>
          <div className="incident-meta"><span><i/>{severityName[event.severity]}</span><span><Clock3 size={12}/>{deadlineText(item.deadline-game.second)}</span></div>
          <h3 data-guide-target={'incident-'+item.id}>{event.title}</h3><p className="incident-place"><MapPin size={12}/>{event.scope==='region' ? regionName(item.region) : world.location}</p>
          <button type="button" className="dispatch-author" onClick={()=>read(message)} aria-label={'Открыть донесение · '+message.title}>
            <span className="radio-avatar-mini"><RadioPortrait speaker={message.speaker}/></span>
            <span><strong>{speaker.name}</strong><small>{speaker.role}</small></span><time>{gameTime(item.raised)}</time><ChevronRight size={14}/>
          </button>
          <p>{message.text}</p><p className="expiry">Без решения · {consequences(event.expire)}</p>
          <div className="incident-choices" data-guide-target={item.id===opening?'first-incident':undefined}>{event.choices.map((choice,index)=><button type="button" key={choice.label}
            onClick={()=>send({type:'resolve',id:item.id,choice:index})} disabled={!game.actionPoints || game.budget<(choice.cash??0) || game.magic<(choice.magic??0)}>
            <span><strong>{storyCopy(choice.label)}</strong><small>{storyCopy(choice.detail)}</small></span>
            <span className="choice-price"><Cost actions={1} cash={choice.cash} magic={choice.magic}/></span>
          </button>)}</div>
        </motion.article>
      })}
    </div>
  </section>
}

function Journal({game,dispatches,read}:{game:Game;dispatches:readonly Dispatch[];read:(message:Dispatch)=>void}) {
  const [expanded,setExpanded] = useState(false)
  return <section className="panel journal">
    <header className="panel-heading"><div><span className="panel-emblem"><MessageSquareText size={18}/></span><div><h2>{world.journal}</h2><p>Радиопереговоры и распоряжения</p></div></div>
      <button type="button" className="icon-button compact" aria-expanded={expanded} aria-label={expanded?'Свернуть журнал':'Развернуть журнал'} onClick={()=>setExpanded(!expanded)}><ChevronDown size={17}/></button></header>
    <div className={'journal-log'+(expanded?' expanded':'')} tabIndex={0}>{radioLog(game,dispatches).slice(0,expanded?92:4).map(item=>{
      const speaker=characters[item.speaker]
      return <button type="button" className={'journal-row '+item.tone} key={item.id} onClick={()=>read(item)}>
        <time>{gameTime(item.second)}</time>
        <span className="journal-author"><span className="radio-avatar-mini"><RadioPortrait speaker={item.speaker}/></span>
          <span><b>{speaker.name}</b><small>{speaker.role}</small></span></span>
        <span>{item.tone==='critical'&&<span className="journal-critical-label">Критично · </span>}{item.text}</span>
      </button>
    })}</div>
  </section>
}

export function GameScreen({onHome,onRestart,motionEnabled,dispatches,incoming,dismissIncoming}: {
  onHome:()=>void;onRestart:()=>void;motionEnabled:boolean;dispatches:readonly Dispatch[]
  incoming:readonly Dispatch[];dismissIncoming:()=>void
}) {
  const current = useSession(state=>state.current)!
  const {game,ranked,guiding} = current
  const [region,setRegion] = useState<RegionId | null>(null)
  const [lastRegion,setLastRegion] = useState<RegionId>('eu')
  const [tool,setTool] = useState<Tool | null>(null)
  const [dialog,setDialog] = useState<'settings'|'leave'|'restart' | null>(null)
  const [guideIndex,setGuideIndex] = useState(-1)
  const [notice,setNotice] = useState('')
  const [reading,setReading] = useState<Dispatch | null>(null)
  const [advancing,setAdvancing]=useState(false)
  const turnTimer=useRef<number|undefined>(undefined)
  useEffect(()=>()=>window.clearTimeout(turnTimer.current),[])
  const cue=guiding?guideCues[guideIndex]:undefined
  const guide=cue?.id
  const message=guiding?undefined:reading??incoming[0]
  const total = progress(game)
  const view=situation(game)
  const {chapter,pressure}=view
  const turn = turnNumber(game)
  const due = game.incidents.filter(item=>item.deadline-game.second<=RULES.turnMinutes).length
  const opening=game.incidents.find(item=>item.template==='navigation'&&item.region==='oc'&&item.raised<=2*RULES.turnMinutes)
  const inline=guide==='transfer'||guide==='elfTransfer'||guide==='boost'

  function select(id:RegionId) {
    if(guiding&&(guide!=='map'||id!=='eu')) return
    setRegion(id);setLastRegion(id)
    if (guide==='map') advance()
  }
  function openTool(value:Tool) {
    if(guiding&& !((guide==='elves'&&value==='elves')||(guide==='magic'&&value==='magic'))) return
    setNotice('');setTool(value)
    if (guiding) advance()
  }
  function send(action:Directive) {
    if (guiding) {
      switch (guide) {
        case 'transfer': if (action.type!=='move') return false;action=firstTransfer;break
        case 'elfTransfer': if (action.type!=='elves') return false;action=firstReassignment;break
        case 'boost': if (action.type!=='operate'||action.id!=='boost') return false;break
        case 'incident': if (action.type!=='resolve'||action.id!==opening?.id) return false;break
        default: return false
      }
    }
    const error = useSession.getState().directive(action)
    if (error) {setNotice(storyCopy(error));sound('error');return false}
    setNotice('')
    if (action.type==='move') sound('move')
    else if (action.type==='operate' && ['boost','teleport','clear','restore','airlift'].includes(action.id)) sound('magic')
    else if (action.type==='resolve') sound('resolve')
    if (guiding) {closeTools();advance()}
    return true
  }
  function endTurn() {
    if(turnTimer.current!==undefined||(guiding&&guide!=='endFirst'&&guide!=='endSecond')) return
    function completeTurn() {
      turnTimer.current=undefined
      setAdvancing(false)
      const error = useSession.getState().directive({type:'endTurn'})
      if (error) {setNotice(storyCopy(error));return}
      setNotice('')
      if (guide==='endSecond'&&!game.incidents.some(item=>item.template==='navigation'&&item.region==='oc')) finishGuide(false)
      else if(guiding) advance()
    }
    if (motionEnabled) {
      setAdvancing(true)
      turnTimer.current=window.setTimeout(completeTurn,turnAnimationMs)
    } else completeTurn()
  }
  const closeTools = () => {setTool(null);setRegion(null);setNotice('')}
  function advance() {
    if(guide==='finish') finishGuide(true)
    else setGuideIndex(index=>index+1)
  }
  function finishGuide(completed:boolean) {
    useProfile.getState().finishGuide(completed)
    useSession.getState().endGuide()
  }
  const guidance=cue&&<GameGuide key={guide} cue={cue} second={game.second}
    targetKey={guide==='boost'?lastRegion:undefined} advance={advance} hasNext={guideIndex+1<guideCues.length}/>

  return <main className="game-shell" data-guiding={guiding?'yes':undefined} data-chapter={chapter.id} data-under-pressure={pressure>=atmosphereRules.alertPressure?'yes':'no'}>
    <div className="game-chrome" inert={advancing}>
      <div className="game-mode"><button type="button" className="text-button" onClick={()=>setDialog('leave')}><ArrowLeft size={15}/>В меню</button>
        <span><i/>Рейтинговая смена{!ranked?' · Без публикации':''}</span></div>
      <div className="game-controls">
        {!ranked && <button type="button" className="icon-button" aria-label="Перезапуск" title="Перезапуск" onClick={()=>setDialog('restart')}><RotateCcw size={16}/></button>}
        <SoundButton/><button type="button" className="icon-button" aria-label="Настройки смены" title="Настройки" onClick={()=>setDialog('settings')}><Settings2 size={18}/></button>
      </div>
    </div>
    <div className="turn-hud">
    <div className="turn-toolbar panel">
      <div className="shift-clock" data-guide-target="shift-clock">
      <div className="turn-actions" role="status"><Bolt size={18}/><strong>Действия {game.actionPoints} / {RULES.actionsPerTurn}</strong>
        <span className="action-slots" aria-hidden="true">{Array.from({length:RULES.actionsPerTurn},(_,i)=><i key={i} className={i<game.actionPoints?'available':''}/>)}</span></div>
      <div className="mission-clock"><span className="metric-icon"><Clock3 size={18}/></span><div><small>ХОД</small><strong aria-label={'Ход '+turn+' из '+TOTAL_TURNS}>{turn}<em> / {TOTAL_TURNS}</em></strong></div></div>
      <div className="mission-time" role="group" aria-label="Временная шкала с 00:00 до 06:00">
        <div className="timeline-heading"><small>{chapter.title}</small><strong>{gameTime(game.second)}</strong></div>
        <div className="timeline-track" aria-hidden="true"><i style={{width:game.second/RULES.duration*100+'%'}}/></div>
        <div className="timeline-hours">{Array.from({length:7},(_,hour)=><time key={hour}>{gameTime(hour*60)}</time>)}</div>
      </div>
      </div>
      <TurnClock running={advancing} onClick={endTurn}/>
    </div>
    <div className="mission-header panel" inert={advancing}>
      <div className="mission-progress" data-guide-target="plan"><small><span className="plan-label"><Crosshair size={13}/> ВЫПОЛНЕНИЕ ПЛАНА</span><span className="plan-short">ПЛАН</span><b>{pct(total.rate,1)}</b></small>
        <div className="progress-track" role="progressbar" aria-label="Выполнение плана" aria-valuenow={Math.round(total.rate*100)}><i style={{width:(total.rate*100)+'%'}}/></div></div>
      <div className="mission-metric"><Gift size={18}/><div><small>ДОСТАВЛЕНО</small><strong key={total.delivered} className="counter-change">{number(total.delivered)} <em>/ {number(total.orders)}</em></strong></div></div>
      <div className={'mission-metric'+(total.errorRate>RULES.errorGoal?' red':'')}><SquareActivity size={18}/><div><small>ОШИБКИ</small><strong>{pct(total.errorRate,1)}</strong></div></div>
      <button type="button" className={'mission-metric incident-jump'+(game.incidents.length?' active':'')} aria-label={'К донесениям · '+game.incidents.length}
        onClick={()=>document.getElementById('incident-feed')?.focus()}><AlertTriangle size={18}/><span><small>ДОНЕСЕНИЯ</small><strong>{game.incidents.length}</strong>{due>0&&<small className="incident-due">Истекают · {due}</small>}</span></button>
    </div>
    </div>
    <div className="ops-grid" inert={advancing}>
      <ResourcePanel game={game} open={openTool}/>
      <div className="map-column"><WorldMap game={game} selected={region ?? lastRegion} onSelect={select} animated={motionEnabled}
        trainingForecast={guiding&&game.second===0}/>
        <div className="compact-regions" data-guide-target="compact-regions">{REGIONS.map(item=><button key={item.id} type="button" className="secondary" data-guide-target={item.id==='eu'?'europe':undefined} onClick={()=>select(item.id)}>{item.short}</button>)}</div>
        <Journal game={game} dispatches={dispatches} read={setReading}/></div>
      <IncidentFeed game={game} send={send} read={setReading} opening={guiding?opening?.id:undefined}/>
    </div>
    {guiding&&guideIndex===-1&&<Modal title={welcome.title} close={advance}>
      <div className="welcome-copy"><p><strong>{welcome.date}</strong></p>
        {welcome.paragraphs.map(paragraph=><p key={paragraph}>{paragraph}</p>)}
        <p><strong>{welcome.signoff}</strong></p></div>
      <div className="button-row welcome-actions"><button type="button" className="primary" onClick={advance}>Далее <ArrowRight size={17}/></button></div>
    </Modal>}
    {!inline&&guidance}
    {notice && !tool && !region && <div role="alert" className="toast error">{notice}</div>}
    {region && <Modal title={regionName(region)} close={closeTools} guidance={guide==='transfer'?guidance:undefined}>
      <p className="modal-actions-left">Действия {game.actionPoints} / {RULES.actionsPerTurn}</p>
      <RegionDetails key={region} id={region} game={game} send={send}/>
      {notice && <p className="form-note error" role="alert">{notice}</p>}
    </Modal>}
    {tool && <Modal title={departments[tool]} close={closeTools} guidance={inline?guidance:undefined}>
      <p className="modal-actions-left">Действия {game.actionPoints} / {RULES.actionsPerTurn}</p>
      {(tool==='transport'||tool==='magic') && <label className="tool-region" data-guide-target="magic-region">Регион<select aria-label="Регион" value={lastRegion} onChange={event=>setLastRegion(event.target.value as RegionId)}>{REGIONS.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
      {tool==='transport' && <RegionDetails key={lastRegion} id={lastRegion} game={game} send={send}/>}
      {tool==='elves' && <ElfControls game={game} send={send}/>}
      {(tool==='budget'||tool==='stock') && <StockControls game={game} send={send}/>}
      {tool==='magic' && <MagicControls key={lastRegion} game={game} id={lastRegion} send={send}/>}
      {tool==='morale' && <div className="operations-list"><p className="muted">Мораль влияет на выпуск, качество и время реакции на инциденты.</p><OperationButton game={game} id="bonus" send={send}/></div>}
      {tool==='integrity' && <div className="operations-list"><p className="muted"><Wrench size={14}/> Износ замедляет выпуск и повышает риск поломок.</p><OperationButton game={game} id="maintenance" send={send}/><OperationButton game={game} id="restore" send={send}/></div>}
      {notice && <p className="form-note error" role="alert">{notice}</p>}
    </Modal>}
    {dialog && <Modal title={dialog==='settings'?'Настройки':dialog==='leave'?'Покинуть смену?':'Начать смену заново?'} close={()=>setDialog(null)}>
      {dialog==='settings'?<SettingsFields/>:<><p className="muted">Текущий результат не сохранится.</p><div className="button-row"><button type="button" className="secondary" onClick={()=>setDialog(null)}>Продолжить игру</button>
        <button type="button" className="primary" onClick={dialog==='leave'?onHome:onRestart}><CheckCircle2 size={16}/> {dialog==='leave'?'Выйти':'Перезапустить'}</button></div></>}
    </Modal>}
    {message&&<RadioDialog key={message.id} speaker={message.speaker} second={message.second} title={message.title}
      pages={radioPages(message.text)} close={reading?()=>setReading(null):dismissIncoming} hasNext={!reading&&incoming.length>1}/>}
  </main>
}
