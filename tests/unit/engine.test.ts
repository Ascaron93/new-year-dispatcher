import { describe, expect, it } from 'vitest'
import { buy, createGame, endTurn, setPlan } from '../../supabase/functions/_shared/engine.ts'
import { RULES } from '../../supabase/functions/_shared/config.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import { replay } from '../../supabase/functions/_shared/replay.ts'
import type { Crew, Game, RegionId } from '../../supabase/functions/_shared/types.ts'

function fleet(game: Game, crews: Partial<Crew>[]) {
  game.crews = crews.map((crew,index)=>({id:index+1,region:null,idle:0,flight:null,...crew}))
  game.crystals = game.energy = crews.length
}

describe('Пошаговая смена', () => {
  it('стартует с 4+4, сохраняет прогресс обоих типов и накапливает партии', () => {
    const game = createGame()
    expect(game.plan.workers).toEqual({quality:4,basic:4})
    expect(game.crews[0].region).toBeNull()
    endTurn(game)
    expect(game.stock).toEqual({quality:0,basic:0})
    expect(game.progress).toEqual({quality:4,basic:4})
    game.elves = 12
    let plan = structuredClone(game.plan)
    plan.workers = {quality:12,basic:0}
    expect(setPlan(game,plan)).toBeNull()
    const batches = []
    for (let index=0;index<4;index++) {
      endTurn(game)
      batches.push(game.summary!.produced.quality)
    }
    expect(batches).toEqual([2,1,2,1])
    expect(game.stock).toEqual({quality:6,basic:0})
    expect(game.progress).toEqual({quality:4,basic:4})
    plan = structuredClone(game.plan)
    plan.workers = {quality:0,basic:12}
    setPlan(game,plan)
    endTurn(game)
    expect(game.progress).toEqual({quality:4,basic:0})
    expect(game.stock.basic).toBe(2)
  })

  it('заряжает новый кристалл в конце первого хода и использует новую упряжку на втором', () => {
    const game = createGame()
    expect(buy(game,'sled')).toMatch(/кристалл/)
    expect(buy(game,'crystal')).toBeNull()
    expect([game.happiness,game.actions,game.crystals,game.energy]).toEqual([35,2,2,1])
    const snapshot = structuredClone(game)
    expect(buy(game,'sled')).toMatch(/зарядятся/)
    expect(game).toEqual(snapshot)

    const plan = structuredClone(game.plan)
    plan.workers = {quality:0,basic:8}
    plan.routes.eu.target = 1
    expect(setPlan(game,plan)).toBeNull()
    endTurn(game)
    expect([game.happiness,game.happinessByRegion.eu,game.energy,game.stock.basic,game.actions]).toEqual([56,21,2,0,3])

    expect(buy(game,'sled')).toBeNull()
    expect(game.energy).toBe(2)
    plan.routes.eu.target = 2
    expect(setPlan(game,plan)).toBeNull()
    endTurn(game)
    expect([game.happiness,game.happinessByRegion.eu,game.energy]).toEqual([52,42,2])
    expect(game.crews.map(crew=>crew.idle)).toEqual([0,1])
  })

  it('нанятые эльфы работают сразу, правки плана бесплатны и не записываются в журнал', () => {
    const a = createGame()
    const b = createGame()
    for (const game of [a,b]) {
      for (let n=0;n<3;n++) expect(buy(game,'elf')).toBeNull()
      expect(buy(game,'elf')).toMatch(/действия/)
      expect(game.plan.workers.quality).toBe(7)
    }
    const plan = structuredClone(b.plan)
    plan.workers = {quality:0,basic:11}
    expect(setPlan(a,plan)).toBeNull()
    expect(setPlan(a,b.plan)).toBeNull()
    plan.workers = {quality:11,basic:0}
    expect(setPlan(a,plan)).toBeNull()
    expect(setPlan(b,plan)).toBeNull()
    endTurn(a);endTurn(b)
    expect(a).toEqual(b)
    expect(a.stock.quality).toBe(1)
    expect(a.progress.quality).toBe(3)
    expect(a.orders).toHaveLength(1)
  })

  it('переназначает упряжки в порядке хранения и сохраняет индивидуальный простой', () => {
    const game = createGame()
    fleet(game,[{region:'af',idle:0},{region:'af',idle:3},{idle:2}])
    for (const id of ['eu','as','af'] as const) game.plan.routes[id].target=1
    endTurn(game)
    expect(game.crews.map(crew=>[crew.region,crew.idle])).toEqual([['eu',1],['af',4],['as',3]])
    game.plan.routes.eu.target=0
    endTurn(game)
    expect(game.crews[0]).toMatchObject({region:null,idle:1})
  })

  it('отдаёт груз по простою, доходности и порядку, отдельно для каждого типа', () => {
    const game = createGame()
    fleet(game,[{region:'eu',idle:1},{region:'as',idle:2},{region:'af',idle:1},{region:'sa',idle:1},{region:'na'}])
    for (const id of ['eu','as','af','sa','na'] as const) game.plan.routes[id].target=1
    game.stock={quality:1,basic:2}
    endTurn(game)
    expect(game.crews.map(crew=>crew.flight?.gift)).toEqual([undefined,'basic','basic',undefined,'quality'])
    expect(game.crews.map(crew=>crew.idle)).toEqual([2,0,0,2,0])
    expect(game.summary?.energyUsed).toBe(3)
    expect(game.energy).toBe(5)
    game.plan.routes.af.gift='quality'
    endTurn(game)
    endTurn(game)
    expect(game.happinessByRegion.af).toBe(77)

    const tie = createGame()
    fleet(tie,[{region:'as',idle:1},{region:'as',idle:1}])
    tie.plan.routes.as.target=2
    tie.stock.basic=1
    endTurn(tie)
    expect(tie.crews.map(crew=>crew.flight?.remaining)).toEqual([1,undefined])
  })

  it('сохраняет рейсы при промежуточной правке цели и меняет только вернувшиеся упряжки', () => {
    const game = createGame()
    fleet(game,[{},{},{}])
    game.stock.basic=3
    game.plan.routes.af.target=3
    endTurn(game)
    const plan = structuredClone(game.plan)
    plan.routes.af.target=1
    plan.routes.eu.target=2
    expect(setPlan(game,plan)).toBeNull()
    expect(game.crews.map(crew=>crew.region)).toEqual(['af','af','af'])
    endTurn(game)
    expect(game.crews.every(crew=>crew.flight?.remaining===1)).toBe(true)
    plan.routes.af.target=3
    plan.routes.eu.target=0
    setPlan(game,plan)
    endTurn(game)
    expect(game.crews.map(crew=>crew.region)).toEqual(['af','af','af'])
    expect(game.happinessByRegion.af).toBe(231)
  })

  it('начисляет все одновременные прибытия и освобождает регион', () => {
    const game = createGame()
    fleet(game,[{},{},{}])
    game.stock.basic=3
    game.happinessByRegion.eu=260
    game.plan.routes.eu.target=3
    endTurn(game)
    expect([game.happinessByRegion.eu,game.happiness,game.plan.routes.eu.target]).toEqual([270,138,0])
    expect(game.summary).toMatchObject({arrived:3,income:63,closed:['eu']})
    expect(game.crews.every(crew=>crew.region===null)).toBe(true)
  })

  it('меняет маршрут вернувшихся по последнему плану и отправляет их лишь в следующий ход', () => {
    const game = createGame()
    fleet(game,[{},{},{}])
    game.stock.basic=7
    game.plan.routes.af.target=3
    endTurn(game)
    game.plan.routes.af.target=1
    game.plan.routes.eu.target=2
    endTurn(game)
    expect(game.crews.map(crew=>crew.region)).toEqual(['af','af','af'])
    endTurn(game)
    expect(game.crews.map(crew=>crew.region)).toEqual(['eu','eu','af'])
    expect(game.summary?.launched).toBe(0)
    expect(game.happinessByRegion.eu).toBe(0)
    endTurn(game)
    expect(game.happinessByRegion.eu).toBe(42)
  })

  it('возвращает груз закрытого региона после отправок и сохраняет общий учёт партий', () => {
    const game = createGame()
    fleet(game,[{region:'af',flight:{gift:'basic',remaining:1}},
      {region:'af',flight:{gift:'quality',remaining:2}}, {region:'na'}])
    game.plan.routes.af.target=2
    game.plan.routes.na.target=1
    game.happinessByRegion.af=250
    endTurn(game)
    expect(game.summary).toMatchObject({energyUsed:2,income:77,arrived:1,closed:['af'],returned:{quality:1,basic:0}})
    expect(game.stock.quality).toBe(1)
    expect(game.crews.map(crew=>crew.region)).toEqual([null,null,'na'])
    expect(game.crews[2].idle).toBe(1)
    endTurn(game)
    expect(game.crews[2].flight).toEqual({gift:'quality',remaining:1})
  })

  it.each([22,23])('учитывает только завершённые рейсы при отправке на ходу %s', turn => {
    const game = createGame()
    while(game.turn<turn) endTurn(game)
    game.plan.routes.af.target=1
    while(!game.finished) endTurn(game)
    expect(game.turn).toBe(24)
    expect(game.orders).toHaveLength(24)
    expect(game.happinessByRegion.af).toBe(turn===22?77:0)
    expect(endTurn(game)).toMatch(/завершена/)
  })

  it('воспроизводит тот же итог и отклоняет недопустимые планы и покупки', () => {
    const game = createGame()
    buy(game,'crystal')
    game.plan.routes.eu.target=1
    endTurn(game)
    buy(game,'sled')
    game.plan.routes.eu.target=2
    while(!game.finished) endTurn(game)
    expect(replay(game.orders).game).toEqual(game)
    expect(()=>replay(game.orders.slice(0,-1))).toThrow(/Завершите смену/)
    const invalid = structuredClone(game.orders)
    invalid[0].purchases.push('sled')
    expect(()=>replay(invalid)).toThrow(/кристалл/)
    invalid[0].purchases = []
    invalid[0].plan.routes.eu.target=2
    expect(()=>replay(invalid)).toThrow(/упряжек/)
    invalid[0].plan.routes.eu.target=0
    invalid[0].plan.workers.quality++
    expect(()=>replay(invalid)).toThrow(/эльфов/)
  })

  it('определяет полное прохождение по точной сумме и игнорирует другие запасы', () => {
    const game = createGame()
    for(const id of Object.keys(game.happinessByRegion) as RegionId[]) game.happinessByRegion[id]=270
    game.happinessByRegion.eu=269
    game.happiness=50000
    expect(score(game)).toEqual({happiness:1619,rate:1619/RULES.totalMax,won:false})
    game.happinessByRegion.eu=270
    expect(score(game)).toEqual({happiness:1620,rate:1,won:true})
    endTurn(game)
    expect(game.finished).toBe(true)
    expect(game.actions).toBe(0)
    expect(game.turn).toBe(1)
    expect(endTurn(game)).toMatch(/завершена/)
    expect(game.orders).toHaveLength(1)
  })
})
