import { REGIONS, RULES } from './config.ts'
import { act, createGame } from './engine.ts'
import type { Directive, RegionId } from './types.ts'

export const firstTransfer = {type:'move',from:'na',to:'eu'} as const satisfies Directive
export const firstReassignment = {type:'elves',from:4,to:2,count:3} as const satisfies Directive

function hasOpeningIncident(seed:number,region:RegionId) {
  const game=createGame(seed)
  act(game,firstTransfer)
  act(game,{type:'endTurn'})
  act(game,firstReassignment)
  act(game,{type:'operate',id:'boost',region})
  act(game,{type:'endTurn'})
  return game.incidents.some(item=>item.template==='navigation'&&item.region==='oc')
}

export function hasGuideOpening(seed:number) {
  return createGame(seed).nextIncident<=2*RULES.turnMinutes &&
    REGIONS.every(({id})=>hasOpeningIncident(seed,id))
}

// Choose a regular simulation seed so the client and server replay the same incident.
export function shiftSeed() {
  for (const seed of crypto.getRandomValues(new Uint32Array(2048))) {
    if (hasGuideOpening(seed)) return seed
  }
  return 51404587
}
