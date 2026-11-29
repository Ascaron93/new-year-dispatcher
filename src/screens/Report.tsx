import { ClipboardCopy, Download, Gift, RotateCcw, Send, Trophy } from 'lucide-react'
import { useState } from 'react'
import { REGIONS, RULES, gameTime } from '../../supabase/functions/_shared/config.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import { Modal, PageHead } from '../components/ui.tsx'
import { WorldMap } from '../components/Map.tsx'
import { RadioDialog } from '../components/RadioDialog.tsx'
import { number, pct } from '../format.ts'
import { useProfile } from '../services/profile.ts'
import { removePublication, sendResult } from '../services/ranking.ts'
import { useSession } from '../services/session.ts'
import { world } from '../story/world.config.ts'

const victoryPages = [
  'Все шесть регионов празднуют. Подарки доставлены, и по всему миру зажигаются огни. Спасибо за эту ночь, диспетчер!',
]
const lastTurnVictoryPages = [
  'Ровно шесть утра. Последние подарки уже под ёлками, и все шесть регионов празднуют. Вы успели в самый последний момент, диспетчер!',
]

export function ReportScreen({home,rankings,victory}: {home:()=>void;rankings:()=>void;victory?:()=>void}) {
  const {game,ranked} = useSession(state=>state.current)!
  const profile = useProfile()
  const result = score(game)
  const title = result.won ? 'Все регионы заполнены' : 'Смена завершена'
  const sent = profile.published.some(item=>item.session===ranked?.id)
  const [status,setStatus] = useState('')
  const [submitting,setSubmitting] = useState(false)
  const [confirm,setConfirm] = useState(false)
  const summary = [world.title, title, 'Счастье регионов · '+number(result.happiness)+' / '+number(RULES.totalMax)+' · '+pct(result.rate,1),
    ...REGIONS.map(({id,name})=>name+' · '+game.happinessByRegion[id]+' / '+RULES.regionMax)].join('\n')

  async function publish() {
    if (!ranked || submitting || sent) return
    setSubmitting(true);setConfirm(false)
    try {
      const response = await sendResult(ranked,game.orders)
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
    context.fillText(pct(result.rate,1),84,267)
    context.font='700 41px "Golos Text Variable", sans-serif';context.fillText(title,84,340)
    context.fillStyle='#f4c47c';context.font='600 28px "Golos Text Variable", sans-serif'
    context.fillText(number(result.happiness)+' / '+number(RULES.totalMax),84,406)
    context.fillStyle='#a7c5d9';context.font='500 26px "Golos Text Variable", sans-serif'
    context.fillText('Счастье регионов',84,511)
    const file = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
    if (!file) {setStatus('Не удалось создать карточку результата.');return}
    const link=document.createElement('a');const url=URL.createObjectURL(file)
    link.href=url;link.download='north-pole-2027-report.png';link.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  }


  const clock = game.turn * 15
  const graph = game.history.map((value,index)=>(index?'L':'M')+(12+index/game.turn*284)+' '+(82-value/RULES.totalMax*68)).join(' ')
  return <main className="page report"><PageHead title={world.report} detail={'Ход '+game.turn+' из '+RULES.turns+' · '+gameTime(clock)} back={home}/>
    <section className={'panel report-hero '+(result.won?'win':'loss')}>
      {result.won && <div className="fireworks" aria-hidden="true">{[0,1,2].map(i=><i key={i}/>)}</div>}
      <div className="report-insignia"><Trophy size={38}/></div>
      <div><h2>{title}</h2><p>{number(result.happiness)} / {number(RULES.totalMax)} счастья</p></div>
      <div className="points"><strong>{pct(result.rate,1)}</strong></div>
    </section>
    <div className="button-row report-actions">
      {ranked && <button type="button" className="primary" disabled={sent||submitting} onClick={()=>setConfirm(true)}><Send size={16}/>{sent?'Опубликовано':submitting?'Отправляем…':'Опубликовать результат'}</button>}
      <button type="button" className="secondary" onClick={rankings}><Trophy size={16}/> Общий рейтинг</button>
      <button type="button" className="secondary" onClick={download}><Download size={16}/> Скачать изображение</button>
      <button type="button" className="secondary" onClick={copy}><ClipboardCopy size={16}/> Скопировать результат</button>
      <button type="button" className="secondary" onClick={home}><RotateCcw size={16}/> Начать новую игру</button>
    </div>
    {status && <p className="form-note info" role="status">{status}</p>}
    <div className="report-grid">
      <section className="panel content-card"><h2><Gift size={20}/> Результаты регионов</h2><div className="score-breakdown">{REGIONS.map(({id,name})=>
        <span key={id}>{name}<b>{game.happinessByRegion[id]} / {RULES.regionMax} · {pct(game.happinessByRegion[id]/RULES.regionMax,1)}</b></span>)}</div></section>
      <section className="panel content-card"><h2>Счастье по ходам</h2><figure className="graph">
        <svg viewBox="0 0 308 96" role="img" aria-label="Рост счастья регионов от нуля до завершения смены">
          <path d="M12 14H296M12 48H296M12 82H296" stroke="var(--line)" strokeDasharray="4 4"/>
          <path d={graph} stroke="var(--cyan)" strokeWidth="2.2" fill="none"/>
        </svg><div><span>0</span><span>{game.turn}</span></div>
      </figure></section>
    </div>
    {result.won && <div className="ending-map"><WorldMap game={game} selected={null}/></div>}
    {victory && <RadioDialog speaker="santa" second={clock} title="Операция завершена успешно"
      pages={game.turn===RULES.turns?lastTurnVictoryPages:victoryPages}
      close={victory} closeLabel="К рейтингу"/>}
    {confirm && <Modal title="Опубликовать результат?" close={()=>setConfirm(false)}>
      <p>Сумма счастья и игровое имя появятся в общей таблице.</p>
      <div className="button-row"><button type="button" className="secondary" onClick={()=>setConfirm(false)}>Отмена</button>
        <button type="button" className="primary" onClick={publish}>Опубликовать</button></div>
    </Modal>}
  </main>
}
