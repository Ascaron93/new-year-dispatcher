import { describe, expect, it } from 'vitest'
import { RULES, TOTAL_TURNS, playerName } from '../../supabase/functions/_shared/config.ts'
import { act, createGame, crewAt, deliveryRate, errorRate, findRegion, productionRate, progress, raiseIncident, tick } from '../../supabase/functions/_shared/engine.ts'
import { INCIDENTS } from '../../supabase/functions/_shared/events.ts'
import { replay } from '../../supabase/functions/_shared/replay.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import type { Game } from '../../supabase/functions/_shared/types.ts'

function to(game:Game,second:number) {while(game.second<second)tick(game)}

describe('Симуляция',()=>{
  it('использует исходные параметры и рассчитывает выпуск и доставку',()=>{
    const game=createGame(1)
    expect(progress(game).orders).toBe(12000)
    expect(game.crews).toHaveLength(24)
    expect(game.elves.reduce((a,b)=>a+b)).toBe(100)
    expect(productionRate(game)).toBeCloseTo(34)
    expect(deliveryRate(game,'eu')).toBeCloseTo(5.8)
    tick(game)
    expect(progress(game).delivered).toBeGreaterThan(0)
    expect(progress(game).errors).toBe(0)
  })
  it('переводит работников сразу, а экипаж после продвижения игровых минут',()=>{
    const game=createGame(1)
    expect(act(game,{type:'elves',from:4,to:2,count:3})).toBeNull()
    expect(game.elves.slice(2)).toEqual([18,12,0])
    expect(errorRate(game,'eu')).toBeLessThan(.011)
    expect(act(game,{type:'move',from:'na',to:'eu'})).toBeNull()
    expect(crewAt(game,'na')).toHaveLength(3)
    to(game,11);expect(crewAt(game,'eu')).toHaveLength(4)
    to(game,12);expect(crewAt(game,'eu')).toHaveLength(5)
  })
  it('применяет и завершает ускорение, а закупку поставляет с задержкой',()=>{
    const game=createGame(1)
    expect(act(game,{type:'operate',id:'boost',region:'eu'})).toBeNull()
    expect(deliveryRate(game,'eu')).toBeGreaterThan(9)
    expect(act(game,{type:'operate',id:'boost',region:'eu'})).toMatch(/не хватает действий/i)
    expect(act(game,{type:'operate',id:'procure'})).toBeNull()
    to(game,8);const stock=game.stock
    to(game,9);expect(game.stock).toBeGreaterThan(stock+450)
    to(game,24);expect(game.modifiers.some(mod=>mod.key==='delivery')).toBe(false)
  })
  it('учитывает непосредственный и отложенный эффект инцидентов',()=>{
    const game=createGame(1)
    raiseIncident(game,'belt','eu')
    expect(productionRate(game)).toBeLessThan(30)
    expect(act(game,{type:'resolve',id:game.incidents[0].id,choice:0})).toBeNull()
    expect(productionRate(game)).toBeCloseTo(34)
    raiseIncident(game,'deficit','eu')
    expect(act(game,{type:'resolve',id:game.incidents[0].id,choice:0})).toBeNull()
    const budget=game.budget
    to(game,24);expect(game.budget).toBe(budget-4500)
    expect(game.resolved).toBe(2)
    expect(game.log[0].text).toMatch(/бюджет/)
  })
  it('выбирает из 31 события и закрывает дедлайны',()=>{
    expect(new Set(INCIDENTS.map(item=>item.id)).size).toBeGreaterThanOrEqual(30)
    expect(INCIDENTS.every(item=>item.choices.length>=2&&item.choices.length<=4)).toBe(true)
    const game=createGame(5)
    raiseIncident(game,'storm','eu');to(game,30)
    expect(game.missed).toBe(1)
    expect(deliveryRate(game,'eu')).toBeLessThan(4)
    to(game,360)
    expect(Object.keys(game.lastEvents).length).toBeGreaterThan(8)
    expect(game.negatives).toBe(game.resolved+game.missed)
  })
  it('предотвращает отрицательный бюджет, повторные заказы и действия после конца',()=>{
    const game=createGame(0)
    game.budget=0
    expect(act(game,{type:'operate',id:'reserve',region:'eu'})).toMatch(/ресурсов/)
    expect(game.budget).toBe(0)
    const europe=findRegion(game,'eu')
    europe.delivered=europe.orders-2
    expect(act(game,{type:'operate',id:'airlift',region:'eu'})).toBeNull()
    expect(europe.delivered).toBe(europe.orders)
    to(game,360)
    expect(europe.delivered).toBeLessThanOrEqual(europe.orders)
    expect(act(game,{type:'operate',id:'bonus'})).toMatch(/завершена/)
  })
  it('точно повторяет сессию и исключает неверные журналы',()=>{
    const original=createGame(2027)
    act(original,{type:'move',from:'na',to:'eu'})
    for(let i=0;i<3;i++) expect(act(original,{type:'endTurn'})).toBeNull()
    act(original,{type:'operate',id:'airlift',region:'oc'})
    for(let i=3;i<TOTAL_TURNS;i++) expect(act(original,{type:'endTurn'})).toBeNull()
    const copy=replay(original.seed,JSON.parse(JSON.stringify(original.actions)))
    expect(copy.result).toEqual(score(original))
    expect(copy.game.regions).toEqual(original.regions)
    expect(()=>replay(original.seed,original.actions.slice(0,-1))).toThrow(/все ходы/)
    expect(()=>replay(original.seed,[{turn:2,action:{type:'endTurn'}}])).toThrow(/порядок/)
    expect(()=>replay(original.seed,[{turn:1,action:{type:'operate',id:'constructor'}}])).toThrow()
    expect(()=>replay(original.seed,[{turn:1,action:{type:'elves',from:4,to:0,count:7}}])).toThrow()
  })
  it('ограничивает распоряжения, сохраняет очки при отказе и восстанавливает лимит на следующем ходу',()=>{
    const game=createGame(40)
    expect(act(game,{type:'move',from:'na',to:'na'})).toMatch(/другой/)
    expect(game.actionPoints).toBe(3)
    expect(act(game,{type:'operate',id:'boost',region:'eu'})).toBeNull()
    expect(game.actionPoints).toBe(1)
    expect(act(game,{type:'operate',id:'reserve',region:'eu'})).toMatch(/не хватает действий/i)
    expect(game.budget).toBe(RULES.budget)
    expect(act(game,{type:'move',from:'na',to:'eu'})).toBeNull()
    expect(game.actionPoints).toBe(0)
    expect(act(game,{type:'operate',id:'bonus'})).toMatch(/не хватает действий/i)
    expect(game.second).toBe(0)
    expect(act(game,{type:'endTurn'})).toBeNull()
    expect(game.second).toBe(RULES.turnMinutes)
    expect(game.actionPoints).toBe(3)
    expect(act(game,{type:'operate',id:'boost',region:'eu'})).toMatch(/восстанавливается/)
    expect(game.actionPoints).toBe(3)
  })
  it('даёт возможность ответить на инцидент, появившийся между ходами',()=>{
    const game=createGame(40)
    game.nextIncident=Infinity
    to(game,26)
    raiseIncident(game,'fire','eu')
    to(game,30)
    expect(game.incidents[0].deadline).toBe(45)
    expect(game.modifiers.some(mod=>mod.incident===game.incidents[0].id)).toBe(true)
    expect(act(game,{type:'resolve',id:game.incidents[0].id,choice:0})).toBeNull()
  })
  it('считает качество от уникальных заказов и применяет верхнюю границу',()=>{
    const game=createGame(20)
    expect(score(game).breakdown[1].value).toBe(0)
    game.morale=100
    game.regions.forEach(region=>{region.delivered=region.orders})
    expect(score(game).points).toBe(11500)
    game.regions[0].errors=1200
    expect(score(game).errorRate).toBe(.1)
    expect(score(game).breakdown[1].value).toBe(0)
    expect(RULES.duration).toBe(360)
  })
  it('нормализует имя и отклоняет управляющие символы и разметку',()=>{
    expect(playerName('  Север   27  ')).toBe('Север 27')
    expect(playerName('<svg>')).toBeNull()
    expect(playerName('Я')).toBeNull()
    expect(playerName('я'.repeat(25))).toBeNull()
  })
})
