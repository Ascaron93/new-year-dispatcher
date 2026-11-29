import { pathToFileURL } from 'node:url'
import { GIFT_TYPES, REGIONS, RULES } from '../supabase/functions/_shared/config.ts'
import { buy, createGame, endTurn, setPlan } from '../supabase/functions/_shared/engine.ts'
import { score } from '../supabase/functions/_shared/scoring.ts'
import { replay } from '../supabase/functions/_shared/replay.ts'
import type { GiftType, RegionId } from '../supabase/functions/_shared/types.ts'

type Strategy = {
  label: string
  start: 'eu' | 'af'
  maxFleet: number
  maxWorkers: number
  workersPerCrew: number
  investmentEnds: number
  dispatchEarlyUntil: number
  parallel: number
  idleOpeningTurns?: number
  expectedWin: number
}

export function simulate(strategy: Strategy) {
  const game = createGame()
  const trace = []
  for (let turn = 0; turn < (strategy.idleOpeningTurns ?? 0); turn++) endTurn(game)
  const firstPlanningTurn = game.turn
  while (!game.finished) {
    const remaining = RULES.turns - game.turn + 1
    if (game.turn <= strategy.investmentEnds) {
      while (game.actions > 0) {
        if (game.crews.length < game.energy && buy(game,'sled') === null) continue
        if (game.crystals === game.crews.length && game.crystals < strategy.maxFleet &&
          game.elves >= strategy.workersPerCrew * game.crews.length && buy(game,'crystal') === null) continue
        if (game.elves < strategy.maxWorkers && buy(game,'elf') === null) continue
        break
      }
    }

    const plan = structuredClone(game.plan)
    const need = new Map<RegionId, number>()
    const priority = new Map<RegionId, number>()
    const assignments = { quality: 0, basic: 0 }
    let free = game.crews.length
    for (const region of REGIONS) {
      const id = region.id
      const inbound = game.crews.filter(crew=>crew.region===id&&crew.flight)
      const incoming = inbound.reduce((sum,crew)=>sum+region[crew.flight!.gift],0)
      const missing = Math.max(0,RULES.regionMax-game.happinessByRegion[id]-incoming)
      const gift = plan.routes[id].gift
      const units = remaining >= region.turns ? Math.ceil(missing/region[gift]) : 0
      need.set(id, units)
      priority.set(id, game.turn-firstPlanningTurn<strategy.dispatchEarlyUntil && id===strategy.start ? 100 :
        region[gift]/region.turns + strategy.parallel * region.turns/remaining)
      plan.routes[id].target = inbound.length
      free -= inbound.length
    }
    const ranked = [...REGIONS].sort((a,b)=>priority.get(b.id)!-priority.get(a.id)!)
    for (const region of ranked) {
      const id=region.id
      const target=Math.min(free,need.get(id)!)
      plan.routes[id].target += target
      assignments[plan.routes[id].gift] += target
      free-=target
    }
    // Produce for departures this turn, then favor the type with remaining demand and least stock.
    const workers = { quality: 0, basic: 0 }
    const demand = { quality: 0, basic: 0 }
    for (const {id} of REGIONS) demand[plan.routes[id].gift] += need.get(id)!
    for (const gift of GIFT_TYPES) {
      const shortage = Math.max(0, assignments[gift]-game.stock[gift])
      const work = Math.max(0,shortage*RULES.progressPerBatch-game.progress[gift])
      workers[gift]=Math.min(game.elves-workers.quality-workers.basic,work)
    }
    const extra: GiftType = demand.quality-game.stock.quality > demand.basic-game.stock.basic ? 'quality' : 'basic'
    workers[extra] += game.elves-workers.quality-workers.basic
    plan.workers=workers
    const error=setPlan(game,plan)
    if (error) throw new Error(error)
    endTurn(game)
    trace.push({turn:game.summary!.turn, elves:game.elves, sleds:game.crews.length, crystals:game.crystals,
      happiness:game.happiness, regional:score(game).happiness, stock:{...game.stock}})
  }
  return { game, trace, result: score(game), winTurn: game.history.indexOf(RULES.totalMax) }
}

const shared = {maxFleet:10,maxWorkers:32,workersPerCrew:2,dispatchEarlyUntil:1,parallel:25}
export const quickEurope: Strategy = {
  ...shared,label:'Быстрый старт в Европе',start:'eu',maxWorkers:36,workersPerCrew:1,investmentEnds:18,parallel:150,expectedWin:18,
}
const strategies: Strategy[] = [
  quickEurope,
  {...shared,label:'Старт в Африке',start:'af',workersPerCrew:3,investmentEnds:18,parallel:75,expectedWin:19},
  {...shared,label:'Старт в Европе с двумя пропущенными ходами',start:'eu',investmentEnds:18,idleOpeningTurns:2,expectedWin:22},
]

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const lowerBound = REGIONS.reduce((sum, region)=>{
    const reward = Math.max(region.quality, region.basic)
    const trips = Math.ceil(RULES.regionMax/reward)
    return { batches: sum.batches+trips, progress: sum.progress+trips*RULES.progressPerBatch,
      steps: sum.steps+trips*region.turns, income: sum.income+trips*reward }
  },{batches:0,progress:0,steps:0,income:0})
  console.log('Теоретический минимум', lowerBound)
  for (const strategy of strategies) {
    const run=simulate(strategy)
    const repeated = replay(run.game.orders)
    if (repeated.game.history.some((value,index)=>value!==run.game.history[index])) throw new Error('Повтор смены дал другой результат.')
    if (run.winTurn !== strategy.expectedWin) throw new Error(strategy.label + ' · фактический ход полного заполнения ' + run.winTurn)
    console.log(strategy.label, { winTurn:run.winTurn, ...run.result })
    console.table(run.trace.filter(row=>[8,12,17,18,20,run.winTurn].includes(row.turn)))
    if (process.argv.includes('--orders')) console.log(JSON.stringify(run.game.orders))
  }
}
