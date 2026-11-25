import { Radio, Snowflake } from 'lucide-react'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RULES } from '../supabase/functions/_shared/config.ts'
import { catalog } from '../supabase/functions/_shared/events.ts'
import { score } from '../supabase/functions/_shared/scoring.ts'
import type { Game } from '../supabase/functions/_shared/types.ts'
import { Brand, SoundButton } from './components/ui.tsx'
import { GameScreen } from './screens/Game.tsx'
import { Menu } from './screens/Menu.tsx'
import type { Screen } from './screens/Menu.tsx'
import { AboutScreen, RankingScreen, SettingsScreen, StatsScreen } from './screens/Profiles.tsx'
import { ReportScreen } from './screens/Report.tsx'
import { playerName, useProfile } from './services/profile.ts'
import { openSession } from './services/ranking.ts'
import { interrupted, useSession } from './services/session.ts'
import { enableAudio, musicFor, prepareMapMusic, sound } from './sound.ts'

function reportMusic(game:Game) {
  const result=score(game)
  return result.rate>=RULES.deliveryGoal && result.errorRate<=RULES.errorGoal ? 'win' : 'loss'
}

export function App() {
  const [screen,setScreen] = useState<Screen>('menu')
  const [rankingBack,setRankingBack] = useState<'menu'|'report'>('menu')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState(interrupted?'Прошлая операция прервана перезагрузкой. Можно начать новую смену.':'')
  const [audioError,setAudioError] = useState(false)
  const audioAttempted = useRef(false)
  const prefersReducedMotion = useReducedMotion()
  const animated = useProfile(state=>state.settings.motion) && !prefersReducedMotion
  const sessionId = useSession(state=>state.current?.id)
  const heard = useRef({session:'',message:0,second:0})
  useLayoutEffect(()=>{window.scrollTo(0,0)},[screen])

  useEffect(()=>{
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
        if (game.second>old.second && game.second===RULES.duration-RULES.turnMinutes) sound('countdown')
      }
      heard.current = {session:current.id,message:last,second:game.second}
      if (game.second>=RULES.duration) {
        const cue = reportMusic(game)
        sound('midnight');window.setTimeout(()=>{if(useSession.getState().current?.id===current.id)sound(cue==='win'?'victory':'failure')},510)
        musicFor(cue);setScreen('report')
      } else musicFor(game.second>=300?'final':game.second>=210?'peak':'start')
    })
    return unsubscribe
  },[])
  function home() {
    useSession.getState().stop();musicFor('menu');setError('');setScreen('menu')
  }
  function navigate(target:Screen) {
    if (busy) return
    if (target==='ranking' || target==='stats' || target==='about') musicFor('menu')
    if (target==='ranking') setRankingBack(screen==='report'?'report':'menu')
    setScreen(target)
  }
  function returnFromRanking() {
    const game = useSession.getState().current?.game
    if (rankingBack!=='report' || !game) {home();return}
    musicFor(reportMusic(game));setScreen('report')
  }
  async function start(ranked:boolean,guide:boolean) {
    if (busy) return
    setError('')
    if (!ranked) {useSession.getState().start('practice',{guide});setScreen('game');return}
    const name = playerName(useProfile.getState().name)
    if (!name) {setError('Проверьте игровое имя.');return}
    setBusy(true)
    const finishMusicPreparation = prepareMapMusic()
    try {
      const session = await openSession(name)
      if (session.version!==RULES.version) throw new Error('Версия игры изменилась. Обновите страницу и начните новую операцию.')
      useProfile.getState().rename(name)
      useSession.getState().start('ranked',{ranked:session,guide});setScreen('game')
    } catch (reason) {setError(reason instanceof Error?reason.message:'Не удалось начать рейтинговую игру.')}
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
  const openPage = screen==='menu'?<Menu navigate={navigate} start={start} busy={busy} error={error}/>:
    inGame?<GameScreen key={sessionId} onHome={home} onRestart={guide=>{
      window.scrollTo(0,0)
      useSession.getState().start('practice',{guide})
    }} motionEnabled={animated}/>:
    screen==='report'?<ReportScreen home={home} again={home} rankings={()=>navigate('ranking')} motionEnabled={animated}/>:
    screen==='ranking'?<RankingScreen back={returnFromRanking}/>:
    screen==='stats'?<StatsScreen back={home}/>:screen==='settings'?<SettingsScreen back={home}/>:<AboutScreen back={home}/>

  return <MotionConfig reducedMotion={animated?'user':'always'}>
    <div className={'app'+(animated?'':' no-animation')}
      onClickCapture={event=>{
        if(!audioAttempted.current){audioAttempted.current=true;unlockAudio(true)}
        else if ((event.target as Element).closest('button')) sound('click')
      }}
      onKeyDownCapture={event=>{if(!audioAttempted.current && ['Enter',' '].includes(event.key)){audioAttempted.current=true;unlockAudio()}}}>
      {!inGame&&<header className="app-header"><div><Brand home={()=>{if(!busy)home()}}/><div className="app-status"><span><Radio size={15}/> СВЯЗЬ УСТАНОВЛЕНА</span><SoundButton/></div></div></header>}
      {audioError&&<div className="audio-warning" role="status"><Snowflake size={14}/> Звуковое устройство недоступно. <button type="button" className="text-button" onClick={()=>unlockAudio()}>Повторить</button></div>}
      <motion.div key={screen} initial={animated?{opacity:0,y:5}:false} animate={{opacity:1,y:0}} transition={{duration:.23}}>
        {openPage}
      </motion.div>
    </div>
  </MotionConfig>
}
