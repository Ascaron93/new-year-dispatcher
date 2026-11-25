import { RULES } from '../../supabase/functions/_shared/config.ts'
import { clamp, progress, regionStatus } from '../../supabase/functions/_shared/engine.ts'
import type { Game } from '../../supabase/functions/_shared/types.ts'
import { endingRules, endings } from './endings.config.ts'
import type { EndingFacts } from './endings.config.ts'
import { atmosphereRules, chapters } from './world.config.ts'

export function situation(game:Game) {
  const chapter=chapters.filter(item=>game.second>=item.from).at(-1)!
  const total=progress(game)
  const correctRate=(total.delivered-total.errors)/total.orders
  const critical=game.regions.filter(region=>regionStatus(game,region).key==='critical').length
  const rules=atmosphereRules
  const planned=game.second/RULES.duration*RULES.deliveryGoal
  const pressure=clamp(Math.max(0,planned-total.rate-rules.paceTolerance)*rules.paceWeight+
    (1-game.integrity/100)*rules.wearWeight+Math.max(0,.8-game.morale/100)*rules.moraleWeight+
    critical/game.regions.length*rules.criticalWeight,0,1)
  return {chapter,total,correctRate,critical,pressure}
}

export function endingFacts(game:Game):EndingFacts {
  const total=progress(game)
  return {
    deliveredRate:total.rate,correctRate:(total.delivered-total.errors)/total.orders,errorRate:total.errorRate,
    leastServedRegion:Math.min(...game.regions.map(region=>(region.delivered-region.errors)/region.orders)),
    infrastructure:game.integrity,morale:game.morale,budget:game.budget,magic:game.magic,
  }
}

export function selectEnding(facts:EndingFacts) {
  return endings.find(ending=>ending.match(facts))!
}

export function finale(game:Game) {
  const facts=endingFacts(game)
  const won=endingRules.onTarget(facts)
  return {ending:selectEnding(facts),won,cue:won?'win':'loss'} as const
}
