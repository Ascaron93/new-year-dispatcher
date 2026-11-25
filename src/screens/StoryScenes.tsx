import { ArrowLeft, ArrowRight, Radio, Snowflake } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Game } from '../../supabase/functions/_shared/types.ts'
import { briefing, blackout, characters, world } from '../story/world.config.ts'
import { finale } from '../story/situation.ts'
import { setMusicSilence, sound } from '../sound.ts'
import { WorldMap } from '../components/Map.tsx'

export function BriefingScreen({proceed,back,busy,error}:{
  proceed:()=>void;back:()=>void;busy:boolean;error:string
}) {
  const [scene,setScene]=useState(0)
  const [ready,setReady]=useState(false)
  useEffect(()=>{
    const timers=briefing.scenes.slice(1).map((entry,index)=>window.setTimeout(()=>{
      setScene(index+1)
      sound('radio')
    },entry.at))
    timers.push(window.setTimeout(()=>setReady(true),briefing.duration))
    return ()=>timers.forEach(timer=>window.clearTimeout(timer))
  },[])
  const santa=characters.santa
  return <main className="page story-page">
    <section className="briefing-scene" aria-label="Вступительный брифинг">
      <div className="briefing-scene-art" aria-hidden="true"/>
      <div className="briefing-scene-content">
        <button type="button" className="text-button" onClick={back} disabled={busy}><ArrowLeft size={16}/> В меню</button>
        <p className="scene-channel"><Radio size={16}/>{briefing.channel}</p>
        <h1>{briefing.title}</h1>
        <p className="scene-place">{world.location} · {world.command}<br/>{world.date} · <time>18:00</time></p>
        <div className="scene-signals" aria-hidden="true">{briefing.scenes.map((entry,index)=>
          <span key={entry.at} className={index<=scene?'received':''}/>)}</div>
        <div className="briefing-transmission" aria-live="polite">
          <p className="scene-speaker">{santa.name} <span>{santa.role}</span></p>
          <blockquote key={scene}>{briefing.scenes[scene].text}</blockquote>
        </div>
        <details className="briefing-transcript"><summary>{briefing.transcript}</summary>
          {briefing.scenes.map(entry=><p key={entry.at}>{entry.text}</p>)}
        </details>
        {error&&<p className="form-note error" role="alert">{error}</p>}
        <button type="button" className="primary" disabled={busy} onClick={proceed}>
          {busy?'Устанавливаем связь…':ready?briefing.accept:briefing.skip}<ArrowRight size={17}/>
        </button>
      </div>
    </section>
  </main>
}

export function BlackoutScreen({game,report,animated}:{game:Game;report:()=>void;animated:boolean}) {
  const [line,setLine]=useState(false)
  const {ending}=finale(game)
  useEffect(()=>{
    const reveal=window.setTimeout(()=>{
      setLine(true)
      setMusicSilence(true)
    },blackout.quoteAt)
    const finish=window.setTimeout(report,blackout.reportAt)
    return ()=>{window.clearTimeout(reveal);window.clearTimeout(finish)}
  },[report])
  const speaker=characters[ending.speaker]
  return <main className="page blackout-scene">
    <div className="blackout-map-frame" aria-hidden="true">
      <WorldMap game={game} selected={null} animated={animated} finalSignal/>
    </div>
    <section className="blackout-transmission">
      <p className="scene-channel"><Snowflake size={16}/>{blackout.label}</p>
      <p className="scene-place">{blackout.captions[line?2:0]}</p>
      <div aria-live="polite">
        {line?<><h1>{ending.title}</h1><blockquote>{ending.quote}</blockquote>
          <p className="scene-speaker">{speaker.name} <span>{speaker.role}</span></p></>:
          <p>{blackout.captions[1]}</p>}
      </div>
      <button type="button" className="secondary" onClick={report}>{blackout.reportButton}<ArrowRight size={17}/></button>
    </section>
  </main>
}
