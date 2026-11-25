import { RULES } from '../../supabase/functions/_shared/config.ts'
import { catalog } from '../../supabase/functions/_shared/events.ts'
import type { Game, Incident, Message } from '../../supabase/functions/_shared/types.ts'
import { chapterLines, engineSpeakers, incidentVoices, radioLimits, radioText, radioThresholds, signals } from './communications.config.ts'
import type { RadioContext } from './communications.config.ts'
import { situation } from './situation.ts'
import type { Speaker } from './world.config.ts'

export type Dispatch = {id:string;second:number;speaker:Speaker;text:string;tone:Message['tone'];priority:number;title?:string}
type RadioState = {
  engineId:number;actionCount:number;completed:Set<string>;lastAt:number;
  history:Record<string,number>;dispatches:Dispatch[];
}
type Candidate = {id:string;speaker:Speaker;text:string;tone:Message['tone'];priority:number;cooldown:number}

const latestId = (game:Game)=>game.log[0]?.id??0
const completedRegions = (game:Game)=>new Set<string>(game.regions.filter(r=>r.delivered>=r.orders).map(r=>r.id))
const variant = (seed:number,stamp:number)=>((seed^Math.imul(stamp+37,0x9e3779b1))>>>16)%2

export function incidentVoice(seed:number,item:Incident) {
  const voice=incidentVoices[item.template]
  if (!voice) return undefined
  return {speaker:voice.speaker,text:voice.lines[variant(seed,item.id)]}
}

export function incidentDispatch(game:Game,item:Incident):Dispatch {
  const template=catalog[item.template]
  const voice=incidentVoice(game.seed,item)
  return {
    id:'incident-'+item.id,second:item.raised,speaker:voice?.speaker??'command',
    text:voice?.text??storyCopy(template.description),title:storyCopy(template.title),
    tone:template.severity===3?'critical':template.severity?'warn':'good',
    priority:70+template.severity*10,
  }
}

const sentences = new Intl.Segmenter('ru',{granularity:'sentence'})

export function radioPages(text:string) {
  return Array.from(sentences.segment(text),part=>part.segment.trim()).filter(Boolean)
}

export function createRadio(game:Game):RadioState {
  return {engineId:latestId(game),actionCount:game.actions.length,completed:completedRegions(game),
    lastAt:-radioLimits.cooldown,history:{},dispatches:[]}
}

export function observeRadio(previous:RadioState,game:Game,view:ReturnType<typeof situation>):RadioState {
  const current:RadioState={...previous,engineId:latestId(game),actionCount:game.actions.length,completed:completedRegions(game)}
  if (game.second>=RULES.duration || game.second===0 || game.second-previous.lastAt<radioLimits.cooldown) return current
  const completed=game.regions.find(region=>current.completed.has(region.id)&&!previous.completed.has(region.id))
  const action=previous.actionCount!==current.actionCount?game.actions.at(-1)?.action:undefined
  const context:RadioContext={game,view,action,completed}
  const tense=view.pressure>=radioThresholds.nervous
  const chapter=chapterLines[view.chapter.id]
  const pick=variant(game.seed,game.second+current.engineId)
  const candidates:Candidate[]=[{
    id:view.chapter.id,speaker:chapter.speaker,priority:58,cooldown:Infinity,tone:tense?'warn':'info',
    text:chapter[tense?'tense':'calm'][pick](context),
  }]
  for (const signal of signals) if (signal.when(context)) {
    candidates.push({id:signal.id,speaker:signal.speaker,priority:signal.priority,cooldown:signal.cooldown,
      text:signal.lines[pick](context),tone:signal.priority>=60&&signal.id!=='regional'?'warn':signal.id==='regional'?'good':'info'})
  }
  for (const item of game.incidents) {
    if (item.id<=previous.engineId || (item.template!=='grinch' && catalog[item.template]?.severity!==3)) continue
    const voice=incidentVoice(game.seed,item)
    if (voice) candidates.push({...voice,id:'incident-'+item.id,priority:radioLimits.urgent,cooldown:Infinity,tone:'critical'})
  }
  const dispatch=candidates.filter(item=>game.second-(previous.history[item.id]??-Infinity)>=item.cooldown)
    .sort((a,b)=>b.priority-a.priority)[0]
  if (!dispatch) return current
  const entry={...dispatch,id:'radio-'+game.second,second:game.second}
  return {...current,lastAt:game.second,history:{...previous.history,[dispatch.id]:game.second},
    dispatches:[entry,...previous.dispatches].slice(0,radioLimits.history)}
}

export const storyCopy = (text:string) => text.replace('Операция выполнена','План выполнен')
  .replace('Операционный кризис','Кризис в комплексе').replace(/операция/gi,m=>m[0]==='О'?'Смена':'смена')
  .replace(/операцию/gi,m=>m[0]==='О'?'Смену':'смену')
  .replace(/операции/gi,m=>m[0]==='О'?'Смены':'смены')
  .replace(/операцией/gi,m=>m[0]==='О'?'Сменой':'сменой')

export function engineDispatch(row:Message):Dispatch {
  const speaker=engineSpeakers[row.sender]??'command'
  const text=speaker==='santa'
    ? row.second===0?radioText.welcome:row.second===RULES.duration?radioText.midnight:storyCopy(row.text)
    : storyCopy(row.text)
  return {id:'engine-'+row.id,second:row.second,speaker,text,tone:row.tone,priority:row.tone==='critical'?95:40}
}

export function radioLog(game:Game,dispatches:readonly Dispatch[]) {
  return [...game.log.map(engineDispatch),...dispatches].sort((a,b)=>b.second-a.second || b.priority-a.priority)
}
