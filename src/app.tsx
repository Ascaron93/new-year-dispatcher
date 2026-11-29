import { Play, Radio, Snowflake } from 'lucide-react'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RULES } from '../supabase/functions/_shared/config.ts'
import { score } from '../supabase/functions/_shared/scoring.ts'
import { Brand, SoundButton } from './components/ui.tsx'
import { GameScreen } from './screens/Game.tsx'
import { Menu } from './screens/Menu.tsx'
import type { Screen } from './screens/Menu.tsx'
import { AboutScreen, RankingScreen, SettingsScreen, StatsScreen } from './screens/Profiles.tsx'
import { ReportScreen } from './screens/Report.tsx'
import { playerName, useProfile } from './services/profile.ts'
import { openSession, rankingEnabled } from './services/ranking.ts'
import { interrupted, useSession } from './services/session.ts'
import { audioNeedsActivation, enableAudio, musicFor, prepareMapMusic, sound } from './sound.ts'

export function App() {
  const [launched,setLaunched] = useState(false)
  const launchDialog = useRef<HTMLDialogElement>(null)
  const [screen,setScreen] = useState<Screen>('menu')
  const [rankingBack,setRankingBack] = useState<'menu'|'report'>('menu')
  const [showVictory,setShowVictory] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState(interrupted?'Прошлая смена прервана перезагрузкой.':'')
  const [audioError,setAudioError] = useState(false)
  const prefersReducedMotion = useReducedMotion()
  const animated = useProfile(state=>state.settings.motion) && !prefersReducedMotion
  const sessionId = useSession(state=>state.current?.id)
  const game = useSession(state=>state.current?.game)
  useLayoutEffect(()=>{window.scrollTo(0,0)},[screen])
  useLayoutEffect(()=>{
    const dialog = launchDialog.current
    if (!dialog) return
    dialog.showModal()
    return ()=>dialog.close()
  },[launched])

  const showReport = useCallback(()=>{
    const current=useSession.getState().current
    if (!current) return
    musicFor(score(current.game).won?'win':'loss')
    setScreen('report')
  },[])

  useEffect(()=>{
    const unsubscribe = useSession.subscribe(({current},{current:previous})=>{
      if (!current) return
      if (current.id !== previous?.id) {
        musicFor('start')
        return
      }
      if (current.game.finished && !previous.game.finished) {
        const won = score(current.game).won
        setShowVictory(won)
        sound(won?'victory':'failure')
        showReport()
      } else if (current.game.summary?.turn !== previous.game.summary?.turn && current.game.summary?.arrived) {
        sound('delivery')
      }
    })
    return unsubscribe
  },[showReport])
  function home() {
    setShowVictory(false)
    useSession.getState().stop();musicFor('menu');setError('');setScreen('menu')
  }
  function navigate(target:Screen) {
    if (busy) return
    if (target==='ranking' || target==='stats' || target==='about') musicFor('menu')
    if (target==='ranking') setRankingBack(screen==='report'?'report':'menu')
    setScreen(target)
  }
  function returnFromRanking() {
    if (rankingBack==='report' && game) showReport()
    else home()
  }
  function finishVictory() {
    setShowVictory(false)
    navigate('ranking')
  }
  async function start() {
    if (busy) return
    setError('')
    if (!rankingEnabled) {useSession.getState().start();setScreen('game');window.scrollTo(0,0);return}
    const name = playerName(useProfile.getState().name)||'Диспетчер'
    setBusy(true)
    const finishMusicPreparation = prepareMapMusic()
    try {
      const session = await openSession(name)
      if (session.version!==RULES.version) throw new Error('Версия игры изменилась. Обновите страницу и начните новую смену.')
      useSession.getState().start(session)
    } catch {
      useSession.getState().start()
    } finally {finishMusicPreparation();setBusy(false)}
    window.scrollTo(0,0)
    setScreen('game')
  }

  function unlockAudio(playClick = false) {
    void enableAudio().then(ok=>{
      // Let native inputs finish dispatching change before updating the warning in WebKit.
      window.setTimeout(()=>setAudioError(!ok),0)
      if (ok && playClick) sound('click')
    })
  }

  function launch() {
    unlockAudio()
    setLaunched(true)
  }

  const inGame = screen==='game'
  const openPage = screen==='menu'?<Menu navigate={navigate} start={()=>void start()} busy={busy} error={error}/>:
    inGame?<GameScreen key={sessionId} onHome={home} onRestart={()=>void start()} motionEnabled={animated}/>:
    screen==='report'?<ReportScreen home={home} rankings={()=>navigate('ranking')} victory={showVictory?finishVictory:undefined}/>:
    screen==='ranking'?<RankingScreen back={returnFromRanking}/>:
    screen==='stats'?<StatsScreen back={home}/>:screen==='settings'?<SettingsScreen back={home}/>:<AboutScreen back={home}/>

  return <MotionConfig reducedMotion={animated?'user':'always'}>
    <div className={'app'+(animated?'':' no-animation')}
      onClickCapture={event=>{
        if (!launched) return
        if(event.isTrusted && audioNeedsActivation()) unlockAudio(true)
        else if ((event.target as Element).closest('button:not([data-guide-target="end-turn"])')) sound('click')
      }}
      onKeyDownCapture={event=>{if(launched && event.isTrusted && !event.repeat && audioNeedsActivation()) unlockAudio()}}>
      {!inGame&&<header className="app-header"><div><Brand home={()=>{if(!busy)home()}}/>
        <div className="app-status"><span><Radio size={15}/>СВЯЗЬ УСТАНОВЛЕНА</span><SoundButton/></div>
      </div></header>}
      {audioError&&<div className="audio-warning" role="status"><Snowflake size={14}/> Звуковое устройство недоступно. <button type="button" className="text-button" onClick={()=>unlockAudio()}>Повторить</button></div>}
      <motion.div key={screen} data-screen={screen} initial={animated?{opacity:0,y:5}:false} animate={{opacity:1,y:0}} transition={{duration:.23}}>
        {openPage}
      </motion.div>
      {!launched&&<dialog ref={launchDialog} className="launch-dialog" aria-label="Запуск игры" onCancel={event=>event.preventDefault()}>
        <button type="button" className="primary launch-button" onClick={launch}><Play size={20} aria-hidden="true"/> Запустить</button>
      </dialog>}
    </div>
  </MotionConfig>
}
