import { ArrowLeft, Bolt, Gift, Radio, RotateCcw, Settings2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { REGIONS, RULES, gameTime } from '../../supabase/functions/_shared/config.ts'
import { regionConfig } from '../../supabase/functions/_shared/engine.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import type { RegionId } from '../../supabase/functions/_shared/types.ts'
import { GameGuide } from '../components/GameGuide.tsx'
import { WorldMap } from '../components/Map.tsx'
import { RegionDetails, ResourcePanel } from '../components/Operations.tsx'
import { RadioDialog } from '../components/RadioDialog.tsx'
import { TurnClock } from '../components/TurnClock.tsx'
import { Modal, SettingsFields, SoundButton } from '../components/ui.tsx'
import { pct } from '../format.ts'
import { useSession } from '../services/session.ts'
import { playTurnClockSound, sound } from '../sound.ts'
import { guideCues } from '../story/guide.config.ts'
import { advisorStages } from '../story/advisor.config.ts'

export function GameScreen({onHome,onRestart,motionEnabled}: {onHome:()=>void;onRestart:()=>void;motionEnabled:boolean}) {
  const {game,ranked} = useSession(state => state.current)!
  const updatePlan = useSession(state => state.plan)
  const purchase = useSession(state => state.buy)
  const [region,setRegion] = useState<RegionId | null>(null)
  const [dialog,setDialog] = useState<'settings'|'leave'|'restart'|null>(null)
  const [guide,setGuide] = useState(-1)
  const [notice,setNotice] = useState('')
  const [advancing,setAdvancing] = useState(false)
  const [readAdvice,setReadAdvice] = useState<number>()
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const result = score(game)
  const cue = guideCues[guide]
  function advanceGuide() {
    if (guide === guideCues.length - 1) window.scrollTo(0,0)
    setGuide(guide+1)
  }

  function endTurn() {
    if (timer.current !== undefined || cue || guide === -1 || advice || game.finished) return
    playTurnClockSound()
    function complete() {
      timer.current = undefined
      setAdvancing(false)
      setNotice(useSession.getState().endTurn(game.turn) ?? '')
    }
    if (motionEnabled) {
      setAdvancing(true)
      timer.current = window.setTimeout(complete, 2000)
    } else complete()
  }

  const summary = game.summary
  const advice = summary && readAdvice !== summary.turn ? advisorStages.find(stage =>
    game.crystals >= stage.crystals && stage.afterTurns.includes(summary.turn)) : undefined
  return <main className="game-shell">
    <div className="game-chrome" inert={advancing}>
      <div className="game-mode"><button type="button" className="text-button" onClick={()=>setDialog('leave')}><ArrowLeft size={15}/>В меню</button>
        <span><i/>Рейтинговая смена{!ranked?' · Без публикации':''}</span></div>
      <div className="game-controls">
        {!ranked && <button type="button" className="icon-button" aria-label="Перезапуск" onClick={()=>setDialog('restart')}><RotateCcw size={16}/></button>}
        <SoundButton/><button type="button" className="icon-button" aria-label="Настройки смены" onClick={()=>setDialog('settings')}><Settings2 size={18}/></button>
      </div>
    </div>
    <div className="turn-hud">
      <div className="turn-toolbar panel">
        <div className="shift-clock">
          <div className="turn-actions"><Bolt size={18}/><strong>Действия {game.actions} / {RULES.actionsPerTurn}</strong>
            <span className="action-slots" aria-hidden="true">{Array.from({length:RULES.actionsPerTurn},(_,i)=><i key={i} className={i<game.actions?'available':''}/>)}</span></div>
          <div className="mission-clock"><strong>Ход {game.turn} <em>/ {RULES.turns}</em></strong></div>
          <div className="mission-time"><div className="timeline-heading"><small>Планирование</small><strong>{gameTime((game.turn-1)*15)}</strong></div>
            <div className="timeline-track" aria-hidden="true"><i style={{width:(game.turn-1)/RULES.turns*100+'%'}}/></div>
            <div className="timeline-hours">{Array.from({length:7},(_,hour)=><time key={hour}>{gameTime(hour*60)}</time>)}</div>
          </div>
        </div>
        <TurnClock running={advancing} onClick={endTurn}/>
      </div>
      <div className="mission-header panel economy-progress">
        <div className="mission-progress"><small><span><Gift size={14}/> Счастье регионов</span><b>{result.happiness} / {RULES.totalMax} · {pct(result.rate,1)}</b></small>
          <div className="progress-track" role="progressbar" aria-label="Счастье регионов" aria-valuenow={result.happiness} aria-valuemax={RULES.totalMax}><i style={{width:result.rate*100+'%'}}/></div></div>
      </div>
    </div>
    <div className="ops-grid" inert={advancing}>
      <ResourcePanel game={game} plan={value=>setNotice(updatePlan(value) ?? '')} buy={value=>{
        const error = purchase(value)
        setNotice(error ?? '')
        if (!error && value === 'crystal') sound('magic')
      }}/>
      <div className="map-column">
        <WorldMap game={game} selected={region} onSelect={setRegion}/>
        <div className="compact-regions" data-guide-target="compact-regions">{REGIONS.map(item=><button key={item.id} type="button" className="secondary" onClick={()=>setRegion(item.id)}>{item.short}</button>)}</div>
      </div>
      <section className="panel economy-summary">
        <header className="panel-heading"><div><span className="panel-emblem"><Radio size={18}/></span><div><h2>Сводка хода</h2><p>{summary?'Ход '+summary.turn:'Поставки ещё не начались'}</p></div></div></header>
        {summary && <dl className="economy-body">
          <div><dt>Партий выпущено</dt><dd>{summary.produced.quality + summary.produced.basic}</dd></div>
          <div><dt>Рейсы отправлены / завершены</dt><dd>{summary.launched} / {summary.arrived}</dd></div>
          <div><dt>Энергии потрачено</dt><dd>{summary.energyUsed}</dd></div>
          <div><dt>Получено счастья</dt><dd>+{summary.income}</dd></div>
          {summary.returned.quality + summary.returned.basic > 0 && <div><dt>Партий вернулось на склад</dt><dd>{summary.returned.quality+summary.returned.basic}</dd></div>}
          {summary.closed.length > 0 && <div><dt>Заполнены</dt><dd>{summary.closed.map(id=>regionConfig[id].name).join(', ')}</dd></div>}
        </dl>}
      </section>
    </div>
    {notice && !region && <p role="alert" className="toast error">{notice}</p>}
    {region && <Modal title={regionConfig[region].name} close={()=>{setRegion(null);setNotice('')}}>
      <RegionDetails game={game} id={region} plan={value=>setNotice(updatePlan(value) ?? '')}/>
      {notice && <p role="alert" className="form-note error">{notice}</p>}
    </Modal>}
    {dialog && <Modal title={dialog==='settings'?'Настройки':dialog==='leave'?'Покинуть смену?':'Начать смену заново?'} close={()=>setDialog(null)}>
      {dialog==='settings'?<SettingsFields/>:<><p className="muted">Текущая смена завершится без результата.</p><div className="button-row">
        <button type="button" className="secondary" onClick={()=>setDialog(null)}>Продолжить игру</button>
        <button type="button" className="primary" onClick={dialog==='leave'?onHome:onRestart}>{dialog==='leave'?'Выйти':'Перезапустить'}</button>
      </div></>}
    </Modal>}
    {guide === -1 && <Modal title="Добро пожаловать в Центральный командный пункт" close={advanceGuide}>
      <p>Северный полюс. 1 января 2027 года. 00:00.</p>
      <p>Руководите мастерской и воздушным флотом. Доставляйте подарки, развивайте инфраструктуру и заполните счастьем все шесть регионов к шести утра.</p>
      <div className="button-row welcome-actions"><button type="button" className="primary" onClick={advanceGuide}>Далее</button></div>
    </Modal>}
    {cue && <GameGuide key={cue.id} cue={cue} second={0} advance={advanceGuide} hasNext={guide+1<guideCues.length}/>}
    {advice && <RadioDialog speaker="keeper" second={(game.turn-1)*15} pages={advice.pages}
      portraitBackground={advice.portraitBackground} close={()=>setReadAdvice(summary?.turn)}/>}
  </main>
}
