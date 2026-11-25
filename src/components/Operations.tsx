import { ArrowRight, ChevronDown, CloudSnow, Compass, Gift, Settings2, Snowflake, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { DEPARTMENTS, OPERATIONS, REGIONS, RULES, turnsFor } from '../../supabase/functions/_shared/config.ts'
import { crewAt, deliveryRate, directiveCost, findRegion, forecast, regionName, regionStatus, weatherAt } from '../../supabase/functions/_shared/engine.ts'
import { catalog } from '../../supabase/functions/_shared/events.ts'
import type { Directive, Game, Location, Operation, RegionId } from '../../supabase/functions/_shared/types.ts'
import { decimal, number, pct } from '../format.ts'
import { Gold } from './Gold.tsx'

export function Cost({actions,cash=0,magic=0}:{actions:number;cash?:number;magic?:number}) {
  return <>{actions}{actions===1?' действие':' действия'}{cash!==0&&<> · <Gold amount={cash}/></>}{magic!==0&&' · '+magic+' ⚡'}</>
}

export const deadlineText = (minutes: number) => {
  const remaining = turnsFor(minutes)
  return remaining <= 1 ? 'До конца хода' : 'Осталось ' + remaining + ' хода'
}

export function OperationButton({game,id,region,from,send}: {
  game: Game; id: Operation; region?: RegionId; from?: Location; send:(action:Directive) => boolean
}) {
  const operation = OPERATIONS[id]
  const action = {type:'operate',id,region,from} as const
  const cost = directiveCost(action)
  const wait = turnsFor((game.cooldown[id] ?? 0) - game.second)
  const insufficient = game.budget < operation.cash || game.magic < operation.magic || game.actionPoints < cost
  return <button type="button" className="operation-button" data-guide-target={id==='boost'?'boost':undefined} disabled={wait > 0 || insufficient}
    onClick={() => send(action)}>
    <span><strong>{operation.label}</strong><small>{operation.detail}</small></span>
    <span className={operation.magic ? 'operation-cost magic' : 'operation-cost'}>{wait > 0 ? 'Через '+wait+(wait===1?' ход':' хода') : <Cost actions={cost} cash={operation.cash} magic={operation.magic}/>}</span>
  </button>
}

export function ElfControls({game,send}: {game:Game;send:(action:Directive) => boolean}) {
  const [from,setFrom] = useState(4)
  const [to,setTo] = useState(2)
  const [count,setCount] = useState(3)
  return <div className="operations-list">
    <div className="elf-list">{DEPARTMENTS.map((name,i)=><span key={name}>{name}<b>{game.elves[i]}</b></span>)}</div>
    <div className="form-grid">
      <label>Откуда<select value={from} onChange={event=>setFrom(Number(event.target.value))}>
        {DEPARTMENTS.map((item,i)=><option value={i} key={item}>{item}</option>)}
      </select></label>
      <label>Куда<select value={to} onChange={event=>setTo(Number(event.target.value))}>
        {DEPARTMENTS.map((item,i)=><option value={i} key={item}>{item}</option>)}
      </select></label>
      <label>Работников<input type="number" min="1" max="25" value={count || ''} onChange={event=>setCount(Number(event.target.value))}/></label>
    </div>
    <button type="button" className="secondary" data-guide-target="elf-transfer" disabled={!game.actionPoints || from===to || count < 1 || count > Math.min(25,game.elves[from])}
      onClick={() => send({type:'elves',from,to,count})}>Перераспределить эльфов <small>1 действие</small></button>
    <OperationButton game={game} id="hire" send={send}/>
  </div>
}

const locations = [...REGIONS,{id:'base',name:'Северная база'}] as const
const options = (game:Game) => locations.map(({id,name}) => <option value={id} key={id}>{name} · {crewAt(game,id).length}</option>)

export function Transfer({game,id,send}: {game:Game;id:RegionId;send:(action:Directive) => boolean}) {
  const [from,setFrom] = useState<Location>(id === 'na' ? 'eu' : 'na')
  const [to,setTo] = useState<Location>('base')
  return <div className="operations-list">
    <div className="operations-list" data-guide-target="transfer-block">
      <h3><Compass size={16}/> Перевод экипажей</h3>
      <div className="transfer">
        <label>Откуда<select value={from} onChange={event=>setFrom(event.target.value as Location)}>{options(game)}</select></label>
        <button type="button" className="secondary" data-guide-target="crew-transfer" disabled={!game.actionPoints || from===id || !crewAt(game,from).length}
          onClick={()=>send({type:'move',from,to:id})}>Перевести сюда <ArrowRight size={15}/></button>
      </div>
    </div>
    <div className="transfer">
      <label>Куда<select value={to} onChange={event=>setTo(event.target.value as Location)}>{options(game)}</select></label>
      <button type="button" className="secondary" disabled={!game.actionPoints || to===id || !crewAt(game,id).length}
        onClick={()=>send({type:'move',from:id,to})}>{to==='base' ? 'Вернуть на базу' : 'Отправить из региона'} <ArrowRight size={15}/></button>
    </div>
    <p className="muted">Один перевод расходует 1 действие. Экипаж прибудет за {RULES.travel} игровых минут.</p>
  </div>
}

export function RegionDetails({game,id,send}: {game:Game;id:RegionId;send:(action:Directive) => boolean}) {
  const region = findRegion(game,id)
  const status = regionStatus(game,region)
  const active = crewAt(game,id)
  const fatigue = active.length ? active.reduce((sum,crew)=>sum+crew.fatigue,0)/active.length : 0
  const inbound = game.crews.filter(crew => crew.busy === 'travel' && crew.target === id)
  const busy = game.crews.filter(crew=>crew.location===id && ['rest','repair'].includes(crew.busy))
  const incidents = game.incidents.filter(item=>item.region===id && catalog[item.template].scope==='region')
  return <div className="region-details">
    <div className="region-top"><span className={'status-pill '+status.key}><i/>{status.label}</span>
      <span><CloudSnow size={15}/>{weatherAt(game,id)}</span></div>
    <div className="region-metrics">
      <span><small>Доставлено</small><strong>{number(region.delivered)} / {number(region.orders)}</strong></span>
      <span><small>Прогноз</small><strong>{pct(forecast(game,region))}</strong></span>
      <span><small>Ошибки</small><strong>{number(region.errors)}</strong></span>
      <span><small>Темп доставки</small><strong>≈ {decimal(deliveryRate(game,id)*RULES.turnMinutes)} / ход</strong></span>
    </div>
    <p className="region-fleet"><UsersRound size={16}/> {active.length} экип. в рейсе · {inbound.length} в пути · {busy.length} на обслуживании<br/>
      {active.length*4} оленей · средняя усталость {pct(fatigue/100)}</p>
    {!!incidents.length && <ul className="region-incidents">{incidents.map(item=><li key={item.id}>{catalog[item.template].title} · {deadlineText(item.deadline-game.second).toLowerCase()}</li>)}</ul>}
    <Transfer game={game} id={id} send={send}/>
    <details className="op-details" open><summary><Settings2 size={15}/> Сани и олени <ChevronDown size={14}/></summary>
      <div className="operations-list">{(['reserve','rest','replace','repair','sprint'] as const).map(idOp=><OperationButton key={idOp} game={game} id={idOp} region={id} send={send}/>)}</div></details>
    <details className="op-details"><summary><Snowflake size={15}/> Магический контур <ChevronDown size={14}/></summary>
      <MagicControls game={game} id={id} send={send}/></details>
  </div>
}

export function MagicControls({game,id,send}: {game:Game;id:RegionId;send:(action:Directive) => boolean}) {
  const [from,setFrom] = useState<Location>(id === 'eu' ? 'na' : 'eu')
  return <div className="operations-list">
    <p className="muted">Регион · {regionName(id)}</p>
    {(['boost','clear','restore','airlift'] as const).map(op=><OperationButton key={op} game={game} id={op}
      region={op === 'restore' ? undefined : id} send={send}/>)}
    <label>Пункт отправления для перевода<select value={from} onChange={event=>setFrom(event.target.value as Location)}>{options(game)}</select></label>
    <OperationButton game={game} id="teleport" region={id} from={from} send={send}/>
  </div>
}

export function StockControls({game,send}: {game:Game;send:(action:Directive) => boolean}) {
  return <div className="operations-list"><h3><Gift size={16}/> Производство и снабжение</h3>
    {(['procure','contract','overtime','bonus','maintenance'] as const).map(id=>
      <OperationButton key={id} game={game} id={id} send={send}/>)}</div>
}
