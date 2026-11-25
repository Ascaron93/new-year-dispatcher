import { Radio, Snowflake } from 'lucide-react'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RULES } from '../supabase/functions/_shared/config.ts'
import { catalog } from '../supabase/functions/_shared/events.ts'
import { score } from '../supabase/functions/_shared/scoring.ts'
import { Brand, SoundButton } from './components/ui.tsx'
import { GameScreen } from './screens/Game.tsx'
import { Menu } from './screens/Menu.tsx'
import type { Screen } from './screens/Menu.tsx'
import { AboutScreen, RankingScreen, SettingsScreen, StatsScreen } from './screens/Profiles.tsx'
import { ReportScreen } from './screens/Report.tsx'
import { playerName, useProfile } from './services/profile.ts'
import { openSession } from './services/ranking.ts'
import { interrupted, useSession } from './services/session.ts'
import { enableAudio, musicFor, sound } from './sound.ts'

export function App() {
  const [screen,setScreen] = useState<Screen>('menu')
  const [rankingBack,setRankingBack] = useState<'menu'|'report'>('menu')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState(interrupted?'Прошлая операция прервана перезагрузкой. Можно начать новую смену.':'')
  const [audioError,setAudioError] = useState(false)
  const audioAttempted = useRef(false)
  const prefersReducedMotion = useReducedMotion()
  const animated = useProfile(state=>state.settings.motion) && !prefersReducedMotion
  const heard = useRef({session:'',message:0,second:0})
  useLayoutEffect(()=>{window.scrollTo(0,0)},[screen])

  useEffect(()=>{
    const update = () => useSession.getState().update()
    const interval = window.setInterval(update,120)
    window.addEventListener('focus',update)
    document.addEventListener('visibilitychange',update)
    const unsubscribe = useSession.subscribe(({current},{current:previous})=>{
      if (!current) return
      if (current.id !== previous?.id) {
        heard.current = {session:current.id,message:current.game.log[0]?.id ?? 0,second:0}
        musicFor('start')
        return
      }
      const {game} = current
      // The current and prior stores share the simulation. Compare observed outputs via snapshots.
      const old = heard.current
      const last = game.log[0]?.id ?? 0
      if (old.session === current.id) {
        const rows = game.log.filter(item=>item.id>old.message)
        const arrivals = game.incidents.filter(item=>item.id>old.message)
        if (arrivals.some(item=>catalog[item.template].severity===3)) sound('critical')
        else if (arrivals.length) sound('incident')
        else if (rows.some(item=>item.sender==='Геоцентр')) sound('delivery')
        else if (rows.some(item=>['Эльф-аналитик','Дед Мороз','Контроль качества'].includes(item.sender))) sound('message')
        if (game.second>old.second && game.second>=350 && game.second<360) sound('countdown')
      }
      heard.current = {session:current.id,message:last,second:game.second}
      if (game.second>=RULES.duration && current.mode!=='tutorial') {
        const final = score(game)
        const good = final.rate>=RULES.deliveryGoal&&final.errorRate<=RULES.errorGoal
        sound('midnight');window.setTimeout(()=>{if(useSession.getState().current?.id===current.id)sound(good?'victory':'failure')},510)
        musicFor(good?'win':'loss');setScreen('report')
      } else musicFor(game.second>=300?'final':game.second>=210?'peak':'start')
    })
    return ()=>{window.clearInterval(interval);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update);unsubscribe()}
  },[])
  function home() {
    useSession.getState().stop();musicFor('menu');setError('');setScreen('menu')
  }
  function navigate(target:Screen) {
    if (busy) return
    if (target==='tutorial') useSession.getState().start('tutorial')
    if (target==='ranking') setRankingBack(screen==='report'?'report':'menu')
    setScreen(target)
  }
  async function start(ranked:boolean) {
    if (busy) return
    setError('')
    if (!ranked) {useSession.getState().start('practice');setScreen('game');return}
    const name = playerName(useProfile.getState().name)
    if (!name) {setError('Проверьте игровое имя.');return}
    setBusy(true)
    try {
      const session = await openSession(name)
      if (session.version!==RULES.version) throw new Error('Версия игры изменилась. Обновите страницу и начните новую операцию.')
      useProfile.getState().rename(name)
      useSession.getState().start('ranked',session);setScreen('game')
    } catch (reason) {setError(reason instanceof Error?reason.message:'Не удалось начать рейтинговую игру.')}
    finally {setBusy(false)}
  }
  function tutorialComplete() {useProfile.getState().learn();home()}

  const inGame = screen==='game'||screen==='tutorial'
  const openPage = screen==='menu'?<Menu navigate={navigate} start={start} busy={busy} error={error}/>:
    inGame?<GameScreen onHome={home} onRestart={()=>useSession.getState().start('practice')} onLearn={tutorialComplete} motionEnabled={animated}/>:
    screen==='report'?<ReportScreen home={home} again={home} rankings={()=>navigate('ranking')} motionEnabled={animated}/>:
    screen==='ranking'?<RankingScreen back={()=>rankingBack==='report'?setScreen('report'):home()}/>:
    screen==='stats'?<StatsScreen back={home}/>:screen==='settings'?<SettingsScreen back={home}/>:<AboutScreen back={home}/>

  return <MotionConfig reducedMotion={animated?'user':'always'}>
    <div className={'app'+(animated?'':' no-animation')}
      onClickCapture={event=>{
        if(!audioAttempted.current){audioAttempted.current=true;void enableAudio().then(ok=>{setAudioError(!ok);if(ok)sound('click')})}
        else if ((event.target as Element).closest('button')) sound('click')
      }}
      onKeyDownCapture={event=>{if(!audioAttempted.current && ['Enter',' '].includes(event.key)){audioAttempted.current=true;void enableAudio().then(ok=>setAudioError(!ok))}}}>
      {!inGame&&<header className="app-header"><div><Brand home={()=>{if(!busy)home()}}/><div className="app-status"><span><Radio size={15}/> СВЯЗЬ УСТАНОВЛЕНА</span><SoundButton/></div></div></header>}
      {audioError&&<div className="audio-warning" role="status"><Snowflake size={14}/> Звуковое устройство недоступно. <button type="button" className="text-button" onClick={()=>void enableAudio().then(ok=>setAudioError(!ok))}>Повторить</button></div>}
      <motion.div key={screen} initial={animated?{opacity:0,y:5}:false} animate={{opacity:1,y:0}} transition={{duration:.23}}>
        {openPage}
      </motion.div>
    </div>
  </MotionConfig>
}
