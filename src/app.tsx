import { Play, Radio, Snowflake } from 'lucide-react'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RULES } from '../supabase/functions/_shared/config.ts'
import { catalog } from '../supabase/functions/_shared/events.ts'
import { Brand, SoundButton } from './components/ui.tsx'
import { GameScreen } from './screens/Game.tsx'
import { Menu } from './screens/Menu.tsx'
import type { Screen } from './screens/Menu.tsx'
import { AboutScreen, RankingScreen, SettingsScreen, StatsScreen } from './screens/Profiles.tsx'
import { ReportScreen } from './screens/Report.tsx'
import { BlackoutScreen } from './screens/StoryScenes.tsx'
import { playerName, useProfile } from './services/profile.ts'
import { openSession, rankingEnabled } from './services/ranking.ts'
import { interrupted, useSession } from './services/session.ts'
import { audioNeedsActivation, enableAudio, musicFor, prepareMapMusic, setMusicSilence, sound } from './sound.ts'
import { createRadio, incidentDispatch, observeRadio } from './story/communications.ts'
import type { Dispatch } from './story/communications.ts'
import { radioLimits, radioText } from './story/communications.config.ts'
import { finale, situation } from './story/situation.ts'
import { blackout } from './story/world.config.ts'

export function App() {
  const [launched,setLaunched] = useState(false)
  const launchDialog = useRef<HTMLDialogElement>(null)
  const [screen,setScreen] = useState<Screen>('menu')
  const [rankingBack,setRankingBack] = useState<'menu'|'report'>('menu')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState(interrupted?radioText.interruption:'')
  const [audioError,setAudioError] = useState(false)
  const prefersReducedMotion = useReducedMotion()
  const animated = useProfile(state=>state.settings.motion) && !prefersReducedMotion
  const sessionId = useSession(state=>state.current?.id)
  const game = useSession(state=>state.current?.game)
  const heard = useRef({session:'',message:0,second:0})
  const radio = useRef<ReturnType<typeof createRadio>|null>(null)
  const [dispatches,setDispatches] = useState<readonly Dispatch[]>([])
  const [incoming,setIncoming] = useState<readonly Dispatch[]>([])
  const [endingRead,setEndingRead] = useState(false)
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
    setMusicSilence(false)
    musicFor(finale(current.game).cue)
    setScreen('report')
  },[])

  useEffect(()=>{
    const unsubscribe = useSession.subscribe(({current},{current:previous})=>{
      if (!current) return
      if (current.id !== previous?.id) {
        heard.current = {session:current.id,message:current.game.log[0]?.id ?? 0,second:0}
        radio.current=createRadio(current.game)
        setDispatches([])
        setIncoming([])
        setEndingRead(false)
        musicFor('start')
        return
      }
      if (current.guiding!==previous.guiding) return
      const {game} = current
      const view=situation(game)
      const beforeRadio=radio.current??createRadio(game)
      const afterRadio=observeRadio(beforeRadio,game,view)
      radio.current=afterRadio
      const hasDispatch=afterRadio.dispatches!==beforeRadio.dispatches
      // The current and prior stores share the simulation. Compare observed outputs via snapshots.
      const old = heard.current
      const last = game.log[0]?.id ?? 0
      if (old.session === current.id) {
        const rows = game.log.filter(item=>item.id>old.message)
        const arrivals = game.incidents.filter(item=>item.id>old.message)
        if (game.second<RULES.duration) {
          const messages=arrivals.map(item=>incidentDispatch(game,item,current.guiding))
          const authored=hasDispatch?afterRadio.dispatches[0]:undefined
          if (authored&&!messages.some(item=>item.speaker===authored.speaker&&item.text===authored.text)) messages.push(authored)
          if (messages.length) {
            messages.sort((a,b)=>b.priority-a.priority||a.second-b.second)
            if (!current.guiding) setIncoming(queue=>[...queue,...messages])
            setDispatches(history=>[...messages,...history].slice(0,radioLimits.history))
          }
        }
        if (arrivals.some(item=>catalog[item.template].severity===3)) sound('critical')
        else if (arrivals.length) sound('incident')
        else if (rows.some(item=>item.sender==='Геоцентр')) sound('delivery')
        else if (hasDispatch) sound('radio')
        else if (rows.some(item=>['Эльф-аналитик','Дед Мороз','Контроль качества'].includes(item.sender))) sound('message')
        if (game.second>old.second && game.second===RULES.duration-RULES.turnMinutes) sound('countdown')
      }
      heard.current = {session:current.id,message:last,second:game.second}
      if (game.second>=RULES.duration) {
        const {ending,cue}=finale(game)
        sound('midnight');window.setTimeout(()=>{if(useSession.getState().current?.id===current.id)sound(cue==='win'?'victory':'failure')},510)
        if (ending.id==='lost') {musicFor(cue);setScreen('blackout')}
        else showReport()
      } else musicFor(view.chapter.cue)
    })
    return unsubscribe
  },[showReport])
  function home() {
    useSession.getState().stop();setMusicSilence(false);musicFor('menu');setError('');setScreen('menu')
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
  function finishBlackout() {
    setEndingRead(true)
    showReport()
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
    inGame?<GameScreen key={sessionId} onHome={home} onRestart={()=>void start()}
      motionEnabled={animated} dispatches={dispatches} incoming={incoming} dismissIncoming={()=>setIncoming(queue=>queue.slice(1))}/>:
    screen==='blackout' && game?<BlackoutScreen game={game} report={finishBlackout} animated={animated}/>:
    screen==='report'?<ReportScreen home={home} again={home} rankings={()=>navigate('ranking')} motionEnabled={animated}
      showEnding={!endingRead} dismissEnding={()=>setEndingRead(true)}/>:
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
        <div className="app-status"><span className={screen==='blackout'?'signal-weak':undefined}><Radio size={15}/>{screen==='blackout'?blackout.signal:'СВЯЗЬ УСТАНОВЛЕНА'}</span><SoundButton/></div>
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
