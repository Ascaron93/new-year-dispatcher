import { Radio, Snowflake } from 'lucide-react'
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
import { BlackoutScreen, BriefingScreen } from './screens/StoryScenes.tsx'
import { playerName, useProfile } from './services/profile.ts'
import { openSession } from './services/ranking.ts'
import { interrupted, useSession } from './services/session.ts'
import { enableAudio, musicFor, prepareMapMusic, setMusicSilence, sound } from './sound.ts'
import { createRadio, incidentDispatch, observeRadio, storyCopy } from './story/communications.ts'
import type { Dispatch } from './story/communications.ts'
import { radioLimits, radioText } from './story/communications.config.ts'
import { finale, situation } from './story/situation.ts'
import { blackout } from './story/world.config.ts'

export function App() {
  const [screen,setScreen] = useState<Screen>('menu')
  const [request,setRequest] = useState<{ranked:boolean;guide:boolean}|null>(null)
  const [rankingBack,setRankingBack] = useState<'menu'|'report'>('menu')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState(interrupted?radioText.interruption:'')
  const [audioError,setAudioError] = useState(false)
  const audioAttempted = useRef(false)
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
          const messages=arrivals.map(item=>incidentDispatch(game,item))
          const authored=hasDispatch?afterRadio.dispatches[0]:undefined
          if (authored&&!messages.some(item=>item.speaker===authored.speaker&&item.text===authored.text)) messages.push(authored)
          if (messages.length) {
            messages.sort((a,b)=>b.priority-a.priority||a.second-b.second)
            setIncoming(queue=>[...queue,...messages])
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
    useSession.getState().stop();setMusicSilence(false);musicFor('menu');setRequest(null);setError('');setScreen('menu')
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
  function openBriefing(ranked:boolean,guide:boolean) {
    setRequest({ranked,guide});setError('');setScreen('briefing')
  }
  async function start() {
    if (busy || !request) return
    const {ranked,guide}=request
    setError('')
    if (!ranked) {useSession.getState().start('practice',{guide});setScreen('game');return}
    const name = playerName(useProfile.getState().name)
    if (!name) {setError('Проверьте игровое имя.');return}
    setBusy(true)
    const finishMusicPreparation = prepareMapMusic()
    try {
      const session = await openSession(name)
      if (session.version!==RULES.version) throw new Error('Версия игры изменилась. Обновите страницу и начните новую смену.')
      useProfile.getState().rename(name)
      useSession.getState().start('ranked',{ranked:session,guide});setScreen('game')
    } catch (reason) {setError(reason instanceof Error?storyCopy(reason.message):'Не удалось начать рейтинговую смену.')}
    finally {finishMusicPreparation();setBusy(false)}
  }

  function unlockAudio(playClick = false) {
    void enableAudio().then(ok=>{
      // Let native inputs finish dispatching change before updating the warning in WebKit.
      window.setTimeout(()=>setAudioError(!ok),0)
      if (ok && playClick) sound('click')
    })
  }

  const inGame = screen==='game'
  const openPage = screen==='menu'?<Menu navigate={navigate} start={openBriefing} busy={busy} error={error}/>:
    screen==='briefing'?<BriefingScreen proceed={()=>void start()} back={home} busy={busy} error={error}/>:
    inGame?<GameScreen key={sessionId} onHome={home} onRestart={guide=>{
      window.scrollTo(0,0)
      useSession.getState().start('practice',{guide})
    }} motionEnabled={animated} dispatches={dispatches} incoming={incoming[0]} dismissIncoming={()=>setIncoming(queue=>queue.slice(1))}/>:
    screen==='blackout' && game?<BlackoutScreen game={game} report={finishBlackout} animated={animated}/>:
    screen==='report'?<ReportScreen home={home} again={home} rankings={()=>navigate('ranking')} motionEnabled={animated}
      showEnding={!endingRead} dismissEnding={()=>setEndingRead(true)}/>:
    screen==='ranking'?<RankingScreen back={returnFromRanking}/>:
    screen==='stats'?<StatsScreen back={home}/>:screen==='settings'?<SettingsScreen back={home}/>:<AboutScreen back={home}/>

  return <MotionConfig reducedMotion={animated?'user':'always'}>
    <div className={'app'+(animated?'':' no-animation')}
      onClickCapture={event=>{
        if(!audioAttempted.current){audioAttempted.current=true;unlockAudio(true)}
        else if ((event.target as Element).closest('button')) sound('click')
      }}
      onKeyDownCapture={event=>{if(!audioAttempted.current && ['Enter',' '].includes(event.key)){audioAttempted.current=true;unlockAudio()}}}>
      {!inGame&&<header className="app-header"><div><Brand home={()=>{if(!busy)home()}}/>
        <div className="app-status"><span className={screen==='blackout'?'signal-weak':undefined}><Radio size={15}/>{screen==='blackout'?blackout.signal:'СВЯЗЬ УСТАНОВЛЕНА'}</span><SoundButton/></div>
      </div></header>}
      {audioError&&<div className="audio-warning" role="status"><Snowflake size={14}/> Звуковое устройство недоступно. <button type="button" className="text-button" onClick={()=>unlockAudio()}>Повторить</button></div>}
      <motion.div key={screen} initial={animated?{opacity:0,y:5}:false} animate={{opacity:1,y:0}} transition={{duration:.23}}>
        {openPage}
      </motion.div>
    </div>
  </MotionConfig>
}
