import {
  AlertTriangle, ArrowLeft, ArrowRight, AudioLines, Bolt, CheckCircle2, ChevronDown, ChevronRight, Clock3, Coins,
  Crosshair, Factory, Gift, ListFilter, MapPin, MessageSquareText, Package, Radio, RotateCcw,
  Settings2, Shield, Snowflake, SquareActivity, Truck, UsersRound, Wrench,
} from 'lucide-react'
import { useState } from 'react'
import { motion } from 'motion/react'
import { gameTime, REGIONS, RULES, stageAt, TOTAL_TURNS } from '../../supabase/functions/_shared/config.ts'
import { crewAt, progress, productionRate, regionName, turnNumber } from '../../supabase/functions/_shared/engine.ts'
import { catalog, consequences, severityName } from '../../supabase/functions/_shared/events.ts'
import type { Directive, Game, RegionId } from '../../supabase/functions/_shared/types.ts'
import { costText, deadlineText, ElfControls, MagicControls, OperationButton, RegionDetails, StockControls } from '../components/Operations.tsx'
import { Modal, SettingsFields, SoundButton } from '../components/ui.tsx'
import { WorldMap } from '../components/Map.tsx'
import { number, pct } from '../format.ts'
import { useSession } from '../services/session.ts'
import { sound } from '../sound.ts'

type Tool = 'transport' | 'elves' | 'budget' | 'magic' | 'morale' | 'integrity' | 'stock'
const toolTitles:Record<Tool,string> = {transport:'Транспорт',elves:'Распределение эльфов',budget:'Бюджет и снабжение',magic:'Магический контур',morale:'Мораль команды',integrity:'Инфраструктура',stock:'Производство и склад'}

function ResourcePanel({game,open}:{game:Game;open:(tool:Tool)=>void}) {
  const ready = REGIONS.reduce((sum,region)=>sum + crewAt(game,region.id).length,0)
  const transit = game.crews.filter(crew=>crew.busy==='travel').length
  const resting = game.crews.filter(crew=>crew.busy==='rest').length
  const rows = [
    {key:'stock',name:'Готовые подарки',value:number(game.stock),detail:'≈ '+number(productionRate(game)*RULES.turnMinutes)+' / ход',icon:Package,color:'cyan'},
    {key:'transport',name:'Сани',value:ready+' / '+game.crews.length,detail:transit+' в пути · '+crewAt(game,'base').length+' на базе',icon:Truck,color:'cyan'},
    {key:'transport',name:'Олени',value:(ready*4)+' / '+(game.crews.length*4),detail:resting*4+' на отдыхе',icon:Snowflake,color:'sky'},
    {key:'elves',name:'Эльфы',value:number(game.elves.reduce((a,b)=>a+b,0)),detail:game.elves[4]+' в резерве',icon:UsersRound,color:'violet'},
    {key:'budget',name:'Бюджет',value:number(game.budget),detail:'кредиты',icon:Coins,color:'gold'},
    {key:'magic',name:'Магия',value:number(game.magic)+' / 100',detail:'заряд контура',icon:Bolt,color:'violet',bar:game.magic},
    {key:'morale',name:'Мораль',value:pct(game.morale/100),detail:'состояние смены',icon:AudioLines,color:'green',bar:game.morale},
    {key:'integrity',name:'Инфраструктура',value:pct(game.integrity/100),detail:'работоспособность',icon:Factory,color:'cyan',bar:game.integrity},
  ] as const
  return <section className="panel resource-panel">
    <header className="panel-heading"><div><span className="panel-emblem"><Bolt size={18}/></span><div><h2>Ресурсы</h2><p>Северная база</p></div></div></header>
    <div className="resource-rows">{rows.map(row=><button type="button" key={row.name} className="resource" onClick={()=>open(row.key)}>
      <span className={'resource-icon '+row.color}><row.icon size={17}/></span>
      <span className="resource-data"><span><small>{row.name}</small><strong>{row.value}</strong></span>
        {'bar' in row ? <span className={'mini-bar '+row.color}><i style={{width:row.bar+'%'}}/></span> : <small>{row.detail}</small>}</span>
      <ChevronRight size={13} className="resource-arrow"/>
    </button>)}</div>
  </section>
}

function IncidentFeed({game,send}:{game:Game;send:(value:Directive)=>boolean}) {
  const [by,setBy] = useState('severity')
  const items = [...game.incidents].sort((a,b)=>by==='time' ? a.deadline-b.deadline : catalog[b.template].severity-catalog[a.template].severity || a.deadline-b.deadline)
  return <section className="panel incident-panel" id="incident-feed" tabIndex={-1} aria-label="Входящие инциденты">
    <header className="panel-heading"><div><span className="panel-emblem incident-emblem"><Radio size={18}/></span><div><h2>Инциденты</h2><p>Входящий эфир</p></div></div><span className="incident-count">{items.length}</span></header>
    <label className="incident-sort"><ListFilter size={14}/><select aria-label="Сортировка инцидентов" value={by} onChange={event=>setBy(event.target.value)}><option value="severity">По критичности</option><option value="time">По сроку решения</option></select></label>
    <div className="incident-list">
      {!items.length && <div className="incident-empty"><span><Shield size={27}/></span><strong>Эфир чист</strong><p>Сигналы появятся здесь. Пока проверьте прогноз по регионам.</p></div>}
      {items.map(item=>{
        const event = catalog[item.template]
        return <motion.article layout="position" className={'incident-card severity-'+event.severity} key={item.id}>
          <div className="incident-meta"><span><i/>{severityName[event.severity]}</span><span><Clock3 size={12}/>{deadlineText(item.deadline-game.second)}</span></div>
          <h3>{event.title}</h3><p className="incident-place"><MapPin size={12}/>{event.scope==='region' ? regionName(item.region) : 'Северная база'}</p>
          <p>{event.description}</p><p className="expiry">Без решения · {consequences(event.expire)}</p>
          <div className="incident-choices">{event.choices.map((choice,index)=><button type="button" key={choice.label}
            onClick={()=>send({type:'resolve',id:item.id,choice:index})} disabled={!game.actionPoints || game.budget<(choice.cash??0) || game.magic<(choice.magic??0)}>
            <span><strong>{choice.label}</strong><small>{choice.detail}</small></span>
            <span className="choice-price">{costText(1,choice.cash,choice.magic)}</span>
          </button>)}</div>
        </motion.article>
      })}
    </div>
  </section>
}

function Journal({game}:{game:Game}) {
  const [expanded,setExpanded] = useState(false)
  return <section className="panel journal">
    <header className="panel-heading"><div><span className="panel-emblem"><MessageSquareText size={18}/></span><div><h2>Оперативный журнал</h2><p>Канал диспетчерской</p></div></div>
      <button type="button" className="icon-button compact" aria-expanded={expanded} aria-label={expanded?'Свернуть журнал':'Развернуть журнал'} onClick={()=>setExpanded(!expanded)}><ChevronDown size={17}/></button></header>
    <div className={'journal-log'+(expanded?' expanded':'')} tabIndex={0}>{game.log.slice(0,expanded?60:4).map(item=>
      <div className={'journal-row '+item.tone} key={item.id}><time>{gameTime(item.second)}</time><b>{item.sender}</b><span>{item.text}</span></div>)}</div>
  </section>
}

const lessons = [
  ['Цель смены','К полуночи доставьте минимум 95% подарков с долей ошибок не выше 3%.','К показателям'],
  ['Показатели','У вас 3 действия на ход. Игровые часы сдвигаются на 15 минут, когда вы завершаете ход.','Открыть карту'],
  ['Карта','Выберите Европу на карте. Статус и прогноз подскажут, где нужны экипажи.',''],
  ['Перевод экипажа','Переведите экипаж из Северной Америки в Европу за 1 действие.',''],
  ['Первый ход','Завершите ход. Экипаж прибудет, мастерская выпустит подарки, а запас действий восстановится.',''],
  ['Входящий инцидент','В Европе началась снежная буря. Проложите обход в правой панели, чтобы сохранить магию.',''],
  ['Магический контур','Откройте «Магию» в ресурсах и ускорьте доставку в Европе за 2 действия и 15 единиц заряда.',''],
  ['Отложенные решения','Завершите ход и посмотрите, сколько подарков доставили экипажи. Ускорение действует 24 игровых минуты.',''],
  ['Как начисляются баллы','Доставка даёт до 5 000 баллов, качество — до 2 000. Бюджет, мораль, инциденты и инфраструктура дают ещё до 3 000. За отличную работу начисляются бонусы.','Завершить обучение'],
]

export function GameScreen({onHome,onRestart,onLearn,motionEnabled}: {
  onHome:()=>void;onRestart:()=>void;onLearn:()=>void;motionEnabled:boolean
}) {
  const current = useSession(state=>state.current)!
  const {game,mode} = current
  const [region,setRegion] = useState<RegionId | null>(null)
  const [lastRegion,setLastRegion] = useState<RegionId>('eu')
  const [tool,setTool] = useState<Tool | null>(null)
  const [dialog,setDialog] = useState<'settings'|'leave'|'restart' | null>(null)
  const [lesson,setLesson] = useState(0)
  const [notice,setNotice] = useState('')
  const [lastDelivery,setLastDelivery] = useState<number|null>(null)
  const total = progress(game)
  const stage = stageAt(game.second)
  const turn = turnNumber(game)
  const due = game.incidents.filter(item=>item.deadline-game.second<=RULES.turnMinutes).length
  const tutorial = mode === 'tutorial'
  const allowEndTurn = !tutorial || lesson===4 || lesson===7

  function select(id:RegionId) {
    setRegion(id);setLastRegion(id)
    if (tutorial && lesson===2 && id==='eu') setLesson(3)
  }
  function send(action:Directive) {
    if (tutorial) {
      const expected = (lesson===3 && action.type==='move' && action.from==='na' && action.to==='eu') ||
        (lesson===5 && action.type==='resolve') ||
        (lesson===6 && action.type==='operate' && action.id==='boost' && action.region==='eu')
      if (!expected) {setNotice(lessons[lesson][1]);return false}
    }
    const error = useSession.getState().directive(action)
    if (error) {setNotice(error);sound('error');return false}
    setNotice('')
    if (action.type==='move') sound('move')
    else if (action.type==='operate' && ['boost','teleport','clear','restore','airlift'].includes(action.id)) sound('magic')
    else if (action.type==='resolve') sound('resolve')
    if (tutorial) {
      setRegion(null);setTool(null);setLesson(lesson+1)
    }
    return true
  }
  function endTurn() {
    if (!allowEndTurn) return
    const before = total.delivered
    const error = useSession.getState().directive({type:'endTurn'})
    if (error) {setNotice(error);return}
    setNotice('');setLastDelivery(progress(game).delivered-before)
    if (tutorial) setLesson(lesson+1)
  }
  const closeTools = () => {setTool(null);setRegion(null);setNotice('')}
  const lessonAction = () => {
    if (lesson===lessons.length-1) onLearn()
    else setLesson(lesson+1)
  }
  const lessonStrip = tutorial && <aside className="lesson-strip"><div><span>ИНСТРУКТАЖ {lesson+1} / {lessons.length}</span><strong>{lessons[lesson][0]}</strong><p>{lessons[lesson][1]}</p></div>
    {lessons[lesson][2] && <button type="button" className="primary" onClick={lessonAction}>{lessons[lesson][2]} <ArrowRight size={16}/></button>}</aside>

  return <main className="game-shell">
    <div className="game-chrome">
      <div className="game-mode"><button type="button" className="text-button" onClick={()=>tutorial?onHome():setDialog('leave')}><ArrowLeft size={15}/>{tutorial?'Пропустить':'В меню'}</button>
        <span><i/>{tutorial?'Обучение':mode==='practice'?'Тренировка':'Рейтинговая операция'}</span></div>
      <div className="game-controls">
        {mode==='practice' && <button type="button" className="icon-button" aria-label="Перезапуск" title="Перезапуск" onClick={()=>setDialog('restart')}><RotateCcw size={16}/></button>}
        <SoundButton/><button type="button" className="icon-button" aria-label="Настройки операции" title="Настройки" onClick={()=>setDialog('settings')}><Settings2 size={18}/></button>
      </div>
    </div>
    {lessonStrip}
    <div className="turn-hud">
    <div className="turn-toolbar panel">
      <div className="turn-actions" role="status"><Bolt size={18}/><strong>Действия {game.actionPoints} / {RULES.actionsPerTurn}</strong>
        <span className="action-slots" aria-hidden="true">{Array.from({length:RULES.actionsPerTurn},(_,i)=><i key={i} className={i<game.actionPoints?'available':''}/>)}</span></div>
      {due>0 ? <button type="button" className="turn-warning" onClick={()=>document.getElementById('incident-feed')?.focus()}><AlertTriangle size={15}/> Истекают в этом ходу · {due}</button>
        : <span className="turn-note">{lastDelivery===null ? 'Игровые часы продвигаются на 15 минут за ход' : 'За прошлый ход доставлено '+number(lastDelivery)}</span>}
      <button type="button" className="primary end-turn" disabled={!allowEndTurn} onClick={endTurn}>Завершить ход <ArrowRight size={17}/></button>
    </div>
    <div className="mission-header panel">
      <div className="mission-clock"><span className="metric-icon"><Clock3 size={23}/></span><div><small>ХОД</small><strong aria-label={'Ход '+turn+' из '+TOTAL_TURNS}>{turn}<em> / {TOTAL_TURNS}</em></strong></div></div>
      <div className="mission-time"><small>{stage.title}</small><strong>{gameTime(game.second)}</strong></div>
      <div className="mission-progress"><small><span className="plan-label"><Crosshair size={13}/> ВЫПОЛНЕНИЕ ПЛАНА</span><span className="plan-short">ПЛАН</span><b>{pct(total.rate,1)}</b></small>
        <div className="progress-track" role="progressbar" aria-label="Выполнение плана" aria-valuenow={Math.round(total.rate*100)}><i style={{width:(total.rate*100)+'%'}}/></div></div>
      <div className="mission-metric"><Gift size={18}/><div><small>ДОСТАВЛЕНО</small><strong key={total.delivered} className="counter-change">{number(total.delivered)} <em>/ {number(total.orders)}</em></strong></div></div>
      <div className={'mission-metric'+(total.errorRate>RULES.errorGoal?' red':'')}><SquareActivity size={18}/><div><small>ОШИБКИ</small><strong>{pct(total.errorRate,1)}</strong></div></div>
      <button type="button" className={'mission-metric incident-jump'+(game.incidents.length?' active':'')} aria-label={'К инцидентам · '+game.incidents.length}
        onClick={()=>document.getElementById('incident-feed')?.focus()}><AlertTriangle size={18}/><span><small>ИНЦИДЕНТЫ</small><strong>{game.incidents.length}</strong></span></button>
    </div>
    </div>
    <div className="ops-grid">
      <ResourcePanel game={game} open={value=>{setNotice('');setTool(value)}}/>
      <div className="map-column"><WorldMap game={game} selected={region ?? lastRegion} onSelect={select} animated={motionEnabled}/>
        <div className="compact-regions">{REGIONS.map(item=><button key={item.id} type="button" className="secondary" onClick={()=>select(item.id)}>{item.short}</button>)}</div>
        <Journal game={game}/></div>
      <IncidentFeed game={game} send={send}/>
    </div>
    {notice && !tool && !region && <div role="alert" className="toast error">{notice}</div>}
    {region && <Modal title={regionName(region)} close={closeTools}>
      {tutorial && lesson === 3 && <p className="form-note info">{lessons[3][1]}</p>}
      <p className="modal-actions-left">Действия {game.actionPoints} / {RULES.actionsPerTurn}</p>
      <RegionDetails key={region} id={region} game={game} send={send}/>
      {notice && <p className="form-note error" role="alert">{notice}</p>}
    </Modal>}
    {tool && <Modal title={toolTitles[tool]} close={closeTools}>
      {tutorial && lesson === 6 && <p className="form-note info">{lessons[6][1]}</p>}
      <p className="modal-actions-left">Действия {game.actionPoints} / {RULES.actionsPerTurn}</p>
      {(tool==='transport'||tool==='magic') && <label className="tool-region">Регион<select value={lastRegion} onChange={event=>setLastRegion(event.target.value as RegionId)}>{REGIONS.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
      {tool==='transport' && <RegionDetails key={lastRegion} id={lastRegion} game={game} send={send}/>}
      {tool==='elves' && <ElfControls game={game} send={send}/>}
      {(tool==='budget'||tool==='stock') && <StockControls game={game} send={send}/>}
      {tool==='magic' && <MagicControls key={lastRegion} game={game} id={lastRegion} send={send}/>}
      {tool==='morale' && <div className="operations-list"><p className="muted">Мораль влияет на выпуск, качество и время реакции на инциденты.</p><OperationButton game={game} id="bonus" send={send}/></div>}
      {tool==='integrity' && <div className="operations-list"><p className="muted"><Wrench size={14}/> Износ замедляет выпуск и повышает риск поломок.</p><OperationButton game={game} id="maintenance" send={send}/><OperationButton game={game} id="restore" send={send}/></div>}
      {notice && <p className="form-note error" role="alert">{notice}</p>}
    </Modal>}
    {dialog && <Modal title={dialog==='settings'?'Настройки':dialog==='leave'?'Выйти из операции?':'Перезапустить операцию?'} close={()=>setDialog(null)}>
      {dialog==='settings'?<SettingsFields/>:<><p className="muted">Текущий результат не сохранится.</p><div className="button-row"><button type="button" className="secondary" onClick={()=>setDialog(null)}>Продолжить игру</button>
        <button type="button" className="primary" onClick={dialog==='leave'?onHome:()=>{setDialog(null);closeTools();setLastDelivery(null);onRestart()}}><CheckCircle2 size={16}/> {dialog==='leave'?'Выйти':'Перезапустить'}</button></div></>}
    </Modal>}
  </main>
}
