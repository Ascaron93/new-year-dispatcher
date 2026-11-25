import { ArrowRight, ClipboardCopy, Download, Gift, Medal, RotateCcw, Send, Sparkles, Trophy } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { gameTime, REGIONS, RULES } from '../../supabase/functions/_shared/config.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import type { Sample } from '../../supabase/functions/_shared/types.ts'
import { Modal, PageHead } from '../components/ui.tsx'
import { number, pct } from '../format.ts'
import { useProfile } from '../services/profile.ts'
import { removePublication, sendResult } from '../services/ranking.ts'
import { useSession } from '../services/session.ts'
import { finale } from '../story/situation.ts'
import { characters, world } from '../story/world.config.ts'
import { radioPages, storyCopy } from '../story/communications.ts'
import { WorldMap } from '../components/Map.tsx'
import { RadioDialog, RadioPortrait } from '../components/RadioDialog.tsx'
import { Gold } from '../components/Gold.tsx'

function Graph({label,history,value,max,color}:{
  label:string;history:Sample[];value:'delivered'|'morale'|'budget';max:number;color:string
}) {
  const path = history.map((item,index)=>(index?'L':'M')+(12+item.second/RULES.duration*284)+' '+(82-Math.min(1,item[value]/max)*68)).join(' ')
  return <figure className="graph"><figcaption><span>{label}</span><strong>{number(history.at(-1)?.[value]??0)}{value==='morale'?'%':''}</strong></figcaption>
    <svg viewBox="0 0 308 96" role="img" aria-label={'График · '+label}>
      <path d="M12 14H296M12 48H296M12 82H296" stroke="var(--line)" strokeDasharray="4 4"/>
      <path d={path+' L296 82H12Z'} fill={color} opacity=".12"/>
      <path d={path} stroke={color} strokeWidth="2.2" fill="none" vectorEffect="non-scaling-stroke"/>
    </svg><div><time>{gameTime(0)}</time><time>{gameTime(RULES.duration/2)}</time><time>{gameTime(RULES.duration)}</time></div></figure>
}

export function ReportScreen({home,again,rankings,motionEnabled,showEnding,dismissEnding}:{
  home:()=>void;again:()=>void;rankings:()=>void;motionEnabled:boolean;showEnding:boolean;dismissEnding:()=>void
}) {
  const session = useSession(state=>state.current)!
  const {game,ranked} = session
  const result = score(game)
  const profile = useProfile()
  const [status,setStatus] = useState('')
  const sent = profile.published.some(item=>item.session===ranked?.id)
  const [submitting,setSubmitting] = useState(false)
  const [confirm,setConfirm] = useState(false)
  const [reading,setReading] = useState(false)
  const {ending,won}=finale(game)
  const speaker=characters[ending.speaker]
  const summary = world.title+'\n'+ending.title+' · '+number(result.points)+' баллов\nДоставка '+pct(result.rate,1)+' · Ошибки '+pct(result.errorRate,1)+'\n'+storyCopy(result.rank)+' · '+result.title

  async function publish() {
    if (!ranked) return
    setSubmitting(true);setConfirm(false)
    try {
      const response = await sendResult(ranked,game.actions)
      profile.publish(ranked.id,response.id);removePublication(ranked.id);setStatus('Результат опубликован.')
    } catch (error) {
      setStatus(error instanceof Error?error.message:'Не удалось опубликовать результат.')
    } finally {setSubmitting(false)}
  }

  async function copy() {
    try {await navigator.clipboard.writeText(summary);setStatus('Результат скопирован.')}
    catch {setStatus('Буфер обмена недоступен. Скачайте карточку результата.')}
  }

  async function download() {
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    canvas.width=1200;canvas.height=630
    const context=canvas.getContext('2d')
    if (!context) {setStatus('Этот браузер не смог создать изображение.');return}
    const gradient=context.createLinearGradient(0,0,1200,630)
    gradient.addColorStop(0,'#071522');gradient.addColorStop(1,'#15384d')
    context.fillStyle=gradient;context.fillRect(0,0,1200,630)
    context.strokeStyle='#33566c';context.lineWidth=2;context.strokeRect(38,38,1124,554)
    context.fillStyle='#7bd9ee';context.font='700 25px "Golos Text Variable", sans-serif'
    context.fillText(world.title.toUpperCase(),84,127)
    context.fillStyle='#ecf7ff';context.font='800 102px "Manrope Variable", sans-serif'
    context.fillText(number(result.points),84,267)
    context.font='700 41px "Golos Text Variable", sans-serif';context.fillText(ending.title,84,340)
    context.fillStyle='#f4c47c';context.font='600 28px "Golos Text Variable", sans-serif'
    context.fillText(result.title,84,406)
    context.fillStyle='#a7c5d9';context.font='500 26px "Golos Text Variable", sans-serif'
    context.fillText('Доставка '+pct(result.rate,1)+'   ·   Ошибки '+pct(result.errorRate,1),84,511)
    const file = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
    if (!file) {setStatus('Не удалось создать карточку результата.');return}
    const link=document.createElement('a');const url=URL.createObjectURL(file)
    link.href=url;link.download='north-pole-2027-report.png';link.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  }

  const stats:readonly [string,ReactNode][] = [
    ['Заказы',number(result.orders)],['Доставлено',number(result.delivered)],['Правильно',number(result.correct)],
    ['Не доставлено',number(result.orders-result.delivered)],['Ошибки',pct(result.errorRate,1)],['Устранено',number(game.resolved)],
    ['Пропущено',number(game.missed)],['Бюджет',<Gold amount={game.budget}/>],['Магия',number(game.magic)],
    ['Мораль',pct(game.morale/100)],['Инфраструктура',pct(game.integrity/100)],
  ]
  return <main className="page report"><PageHead title={world.report} detail={'Смена завершена · '+world.date+', '+gameTime(RULES.duration)} back={home}/>
    <motion.section initial={motionEnabled?{opacity:0,y:10}:false} animate={{opacity:1,y:0}} className={'panel report-hero '+(won?'win':'loss')} data-ending={ending.id} data-look={ending.look}>
      {ending.id==='wonder'&&<div className="fireworks" aria-hidden="true">{[0,1,2].map(i=><i key={i}/>)}</div>}
      <div className="report-insignia"><Trophy size={38}/></div>
      <div><span className="report-state">{won?'ЦЕЛЬ ДОСТИГНУТА':'ИТОГ СМЕНЫ'}</span><h2>{ending.title}</h2><p><Medal size={17}/>{storyCopy(result.rank)} · {result.title}</p></div>
      <div className="points"><strong>{number(result.points)}</strong><span>БАЛЛОВ</span></div>
    </motion.section>
    <button type="button" className="panel ending-transmission" onClick={()=>setReading(true)}>
      <span className="radio-avatar-mini"><RadioPortrait speaker={ending.speaker}/></span>
      <span><strong>Обращение Санта-Клауса</strong><small>{speaker.role} · {gameTime(RULES.duration)}</small></span><ArrowRight size={17}/>
    </button>
    <div className="button-row report-actions">
      {ranked && <button type="button" className="primary" disabled={sent||submitting} onClick={()=>setConfirm(true)}><Send size={16}/>{sent?'Опубликовано':submitting?'Отправляем…':'Опубликовать результат'}</button>}
      <button type="button" className="secondary" onClick={rankings}><Trophy size={16}/> Общий рейтинг</button>
      <button type="button" className="secondary" onClick={download}><Download size={16}/> Скачать изображение</button>
      <button type="button" className="secondary" onClick={copy}><ClipboardCopy size={16}/> Скопировать результат</button>
      <button type="button" className="secondary" onClick={again}><RotateCcw size={16}/> Начать новую игру</button>
    </div>
    {status&&<p className="form-note info" role="status">{status}</p>}
    <div className="report-grid">
      <section className="panel content-card"><h2><Gift size={20}/> Показатели смены</h2><div className="report-stats">{stats.map(([label,value])=><span key={label}><small>{label}</small><b>{value}</b></span>)}</div></section>
      <section className="panel content-card"><h2><Sparkles size={20}/> Начисление баллов</h2><div className="score-breakdown">
        {[...result.breakdown,...result.bonuses].map(item=><span key={item.label}>{item.label}<b>{number(Math.round(item.value))}</b></span>)}</div></section>
    </div>
    {ending.id==='wonder'&&<div className="ending-map"><WorldMap game={game} selected={null} animated={motionEnabled}/></div>}
    <section className="panel content-card"><h2>Динамика смены</h2><div className="graphs">
      <Graph label="Доставка" history={game.history} value="delivered" max={result.orders} color="#76e0f2"/>
      <Graph label="Мораль" history={game.history} value="morale" max={100} color="#70e1aa"/>
      <Graph label="Бюджет" history={game.history} value="budget" max={Math.max(100000,...game.history.map(s=>s.budget))} color="#f6bf76"/>
    </div></section>
    <div className="report-grid">
      <section className="panel content-card"><h2>Результаты регионов</h2><div className="score-breakdown">{game.regions.map((region,i)=><span key={region.id}>{REGIONS[i].name}<b>{pct(region.delivered/region.orders)} · {number(region.errors)} ошиб.</b></span>)}</div></section>
      <section className="panel content-card"><h2>{world.directives}</h2>{game.decisions.length?<ul className="decision-list">{game.decisions.slice(-8).reverse().map((item,i)=><li key={i}>{storyCopy(item)}</li>)}</ul>:<p className="muted">Распоряжений за смену не поступило.</p>}</section>
    </div>
    <button type="button" className="text-button" onClick={home}>В главное меню <ArrowRight size={16}/></button>
    {confirm&&<Modal title="Опубликовать результат?" close={()=>setConfirm(false)}><p>Результат и игровое имя появятся в общей таблице.</p>
      <div className="button-row"><button type="button" className="secondary" onClick={()=>setConfirm(false)}>Отмена</button><button type="button" className="primary" onClick={publish}>Опубликовать</button></div></Modal>}
    {(showEnding||reading)&&<RadioDialog speaker={ending.speaker} second={RULES.duration}
      pages={[...radioPages(ending.quote),ending.detail]} close={()=>{setReading(false);dismissEnding()}}/>}
  </main>
}
