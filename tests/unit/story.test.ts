import { describe, expect, it } from 'vitest'
import { RULES } from '../../supabase/functions/_shared/config.ts'
import { act, createGame, raiseIncident } from '../../supabase/functions/_shared/engine.ts'
import { INCIDENTS } from '../../supabase/functions/_shared/events.ts'
import { replay } from '../../supabase/functions/_shared/replay.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import { createRadio, incidentDispatch, incidentVoice, observeRadio } from '../../src/story/communications.ts'
import { firstTransfer, firstReassignment, shiftSeed } from '../../supabase/functions/_shared/shift.ts'
import { endings } from '../../src/story/endings.config.ts'
import type { EndingFacts } from '../../src/story/endings.config.ts'
import { finale, selectEnding, situation } from '../../src/story/situation.ts'

const healthy:EndingFacts={
  deliveredRate:1,correctRate:1,errorRate:0,leastServedRegion:1,
  infrastructure:90,morale:90,budget:45000,magic:65,
}

describe('Повествование',()=>{
  it.each([
    ['wonder',{}],
    ['costly',{infrastructure:54}],
    ['costly',{budget:10000,magic:12}],
    ['imperfect',{leastServedRegion:.94}],
    ['imperfect',{deliveredRate:.94,correctRate:.92,errorRate:.02}],
    ['imperfect',{deliveredRate:1,correctRate:.96,errorRate:.04}],
    ['long-night',{deliveredRate:.84,correctRate:.81,errorRate:.03}],
    ['lost',{deliveredRate:.62,correctRate:.61,errorRate:.01,infrastructure:33,morale:37}],
    ['lost',{deliveredRate:.53,correctRate:.52,errorRate:.02}],
  ] satisfies [string,Partial<EndingFacts>][])('выбирает единственный финал %s по фактическим показателям',(id,changes)=>{
    const facts={...healthy,...changes}
    expect(endings.filter(ending=>ending.match(facts))).toHaveLength(1)
    expect(selectEnding(facts).id).toBe(id)
  })

  it('распознаёт исходные границы победы независимо от художественной развязки',()=>{
    const game=createGame(1)
    for (const region of game.regions) region.delivered=region.orders*RULES.deliveryGoal
    game.budget=0
    game.magic=0
    expect(finale(game)).toMatchObject({won:true,cue:'win',ending:{id:'costly'}})
    game.regions[0].errors=Math.ceil(score(game).delivered*RULES.errorGoal)+1
    expect(finale(game)).toMatchObject({won:false,cue:'loss',ending:{id:'imperfect'}})
  })

  it('у каждого события есть воспроизводимая реплика персонажа',()=>{
    for (const template of INCIDENTS) {
      const game=createGame(15)
      raiseIncident(game,template.id,'eu')
      const item=game.incidents[0]
      const voice=incidentVoice(game.seed,item)
      expect(voice?.text).toBeTruthy()
      expect(incidentVoice(game.seed,item)).toEqual(voice)
      if (template.severity>0) {
        const weather=['storm','airspace'].includes(template.id)
        expect(incidentDispatch(game,item).speaker).toBe(weather?'weather':'grinch')
      }
    }
  })

  it('первый учебный инцидент разрешается обычной директивой и проходит серверное воспроизведение',()=>{
    const game=createGame(shiftSeed())
    expect(act(game,firstTransfer)).toBeNull()
    expect(act(game,{type:'endTurn'})).toBeNull()
    expect(act(game,firstReassignment)).toBeNull()
    expect(act(game,{type:'operate',id:'boost',region:'oc'})).toBeNull()
    expect(act(game,{type:'endTurn'})).toBeNull()
    const item=game.incidents[0]
    expect(item).toMatchObject({template:'navigation',region:'oc'})
    expect(incidentDispatch(game,item,true).speaker).toBe('rudolph')
    expect(incidentDispatch(game,item,false).speaker).toBe('grinch')
    expect(act(game,{type:'resolve',id:item.id,choice:1})).toBeNull()
    while (game.second<RULES.duration) expect(act(game,{type:'endTurn'})).toBeNull()
    expect(replay(game.seed,game.actions).result).toEqual(score(game))
  })

  it('наблюдение за партией сохраняет состояние, события, RNG, очки и серверное воспроизведение',()=>{
    const game=createGame(33)
    const baseline=createGame(game.seed)
    let radio=createRadio(game)
    expect(act(game,{type:'elves',from:4,to:2,count:2})).toBeNull()
    expect(act(baseline,{type:'elves',from:4,to:2,count:2})).toBeNull()
    while (game.second<RULES.duration) {
      expect(act(game,{type:'endTurn'})).toBeNull()
      expect(act(baseline,{type:'endTurn'})).toBeNull()
      radio=observeRadio(radio,game,situation(game))
      for (const incident of game.incidents) incidentVoice(game.seed,incident)
      expect(game).toEqual(baseline)
    }
    expect(radio.dispatches.length).toBeGreaterThan(0)
    expect(new Set(radio.dispatches.map(row=>row.second)).size).toBe(radio.dispatches.length)
    expect(score(game)).toEqual(score(baseline))
    expect(replay(game.seed,game.actions).result).toEqual(score(baseline))
  })
})
