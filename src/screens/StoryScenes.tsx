import { ArrowLeft, Radio, Snowflake } from 'lucide-react'
import { useEffect, useState } from 'react'
import { RULES } from '../../supabase/functions/_shared/config.ts'
import type { Game } from '../../supabase/functions/_shared/types.ts'
import { WorldMap } from '../components/Map.tsx'
import { RadioDialog } from '../components/RadioDialog.tsx'
import { briefing, blackout, world } from '../story/world.config.ts'
import { radioPages } from '../story/communications.ts'
import { finale } from '../story/situation.ts'
import { setMusicSilence } from '../sound.ts'

export function BriefingScreen({proceed,back,busy,error}:{
  proceed:()=>void;back:()=>void;busy:boolean;error:string
}) {
  return <main className="page story-page">
    <section className="briefing-scene" aria-label="Вступительный брифинг">
      <div className="briefing-scene-art" aria-hidden="true"/>
      <div className="briefing-scene-content">
        <p className="scene-channel"><Radio size={16}/>{briefing.channel}</p>
        <h1>{briefing.title}</h1>
        <p className="scene-place">{world.location} · {world.command}<br/>{world.date} · <time>18:00</time></p>
      </div>
    </section>
    <RadioDialog speaker="santa" second={0} pages={briefing.pages} close={proceed} disabled={busy} error={error} actions={<>
      <button type="button" className="text-button" onClick={back} disabled={busy}><ArrowLeft size={16}/> В меню</button>
      <button type="button" className="text-button" onClick={proceed} disabled={busy}>{busy?'Устанавливаем связь…':briefing.skip}</button>
    </>}/>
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
    const resume=window.setTimeout(()=>setMusicSilence(false),blackout.musicReturnsAt)
    return ()=>{window.clearTimeout(reveal);window.clearTimeout(resume)}
  },[])
  return <main className="page blackout-scene">
    <div className="blackout-map-frame" aria-hidden="true">
      <WorldMap game={game} selected={null} animated={animated} finalSignal/>
    </div>
    <section className="blackout-transmission">
      <p className="scene-channel"><Snowflake size={16}/>{blackout.label}</p>
      <p className="scene-place">{blackout.captions[line?2:0]}</p>
      {line?<h1>{ending.title}</h1>:<p>{blackout.captions[1]}</p>}
    </section>
    {line&&<RadioDialog speaker={ending.speaker} second={RULES.duration}
      title={ending.title} pages={radioPages(ending.quote)} close={report}/>}
  </main>
}
