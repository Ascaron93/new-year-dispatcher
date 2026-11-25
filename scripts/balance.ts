import { RULES } from '../supabase/functions/_shared/config.ts'
import { act, createGame, crewAt, forecast, progress } from '../supabase/functions/_shared/engine.ts'
import { catalog } from '../supabase/functions/_shared/events.ts'
import { score } from '../supabase/functions/_shared/scoring.ts'
import type { Directive, Game, Operation } from '../supabase/functions/_shared/types.ts'

const strategies = ['Бездействие','Экономия','Максимальный выпуск','Приоритет качества','Сбалансированное управление'] as const
type Strategy = typeof strategies[number]

function manage(game:Game,strategy:Strategy) {
  const t = game.second
  const total = progress(game)
  const remaining = game.regions.filter(r=>r.orders>r.delivered).sort((a,b)=>forecast(game,a)-forecast(game,b))
  const weak = remaining[0]
  const strong = [...game.regions].sort((a,b)=>forecast(game,b)-forecast(game,a)).find(region=>region.id!==weak?.id&&crewAt(game,region.id).length>1)
  const perform = (action:Directive) => !act(game,action)
  const use = (id:Operation) => weak && perform({type:'operate',id,region:weak.id})
  if (strategy==='Бездействие') return
  if (!t) {
    if (strategy==='Приоритет качества') {perform({type:'elves',from:4,to:2,count:3});perform({type:'elves',from:0,to:2,count:4})}
    if (strategy==='Максимальный выпуск') {
      perform({type:'elves',from:2,to:0,count:6});perform({type:'elves',from:3,to:1,count:3})
      perform({type:'elves',from:4,to:1,count:3});use('overtime');use('contract')
    }
    if (strategy==='Сбалансированное управление') perform({type:'elves',from:4,to:2,count:3})
  }
  const incidents = [...game.incidents].sort((a,b)=>catalog[b.template].severity-catalog[a.template].severity||a.deadline-b.deadline)
  for (const item of incidents) {
    const event = catalog[item.template]
    const choices = event.choices.map((choice,i)=>({choice,i})).filter(({choice})=>!choice.miss)
    const policy = strategy==='Экономия' ? 'cheap' : strategy==='Максимальный выпуск' ? 'first' :
      strategy==='Приоритет качества' ? 'quality' : 'mixed'
    const value = (i:number) => {
      const option=event.choices[i]
      const effect=option.effect
      const cash=(option.cash??0)+(option.magic??0)*280
      if (policy==='first') return i
      if (policy==='cheap') return cash
      const impact = (effect?.mod??[]).reduce((sum,m)=>sum + (m.key==='errors'?m.value*190000:-m.value*m.seconds*76),0)
      const benefit = (effect?.integrity??0)*110+(effect?.morale??0)*100+(effect?.magic??0)*152+
        (effect?.stock??0)*4+(effect?.cash??0)*.65-(effect?.orders??0)*6-(effect?.grounded??0)*1500
      return cash*(policy==='quality'?.78:.92)+impact-benefit
    }
    choices.sort((a,b)=>value(a.i)-value(b.i))
    for (const {i,choice} of choices) {
      if (strategy==='Экономия' && ((choice.cash??0)>2900||(choice.magic??0)>0)) continue
      if (perform({type:'resolve',id:item.id,choice:i})) break
    }
  }
  if (!weak) return
  const deficit = 1 - forecast(game,weak)
  if (strong && deficit > .07 && forecast(game,strong)>.99 && t<338 &&
    !game.crews.some(crew=>crew.busy==='travel'&&crew.target===weak.id)) perform({type:'move',from:strong.id,to:weak.id})
  if (strategy==='Экономия') {
    if (game.integrity<72&&t<275) use('maintenance')
    if (deficit>.17&&t>310&&game.stock>150&&game.magic>=30) use('airlift')
    return
  }
  if (strategy==='Максимальный выпуск') {
    if (t<315 && total.rate<.9) {use('overtime');use('contract');use('reserve')}
    if (game.morale<53) use('bonus')
    if (game.integrity<65) use('restore')
    if (deficit>.06) use('sprint')
    return
  }
  if (t<299 && game.budget>18500 && deficit>.035) use('reserve')
  if (game.integrity<83&&t<317&&game.budget>8000) use('maintenance')
  if (game.morale<79&&t>110&&game.budget>8500) use('bonus')
  if (game.stock<350&&t>60&&t<339&&game.budget>8700) {
    use('procure')
    if (strategy==='Сбалансированное управление'&&game.morale>82) use('contract')
  }
  if (strategy==='Сбалансированное управление'&&t===165&&game.budget>40000) use('hire')
  if (game.elves[4]>=2 && t>160) perform({type:'elves',from:4,to:strategy==='Приоритет качества'?2:0,count:Math.min(game.elves[4],5)})
  if (game.integrity<69&&game.magic>35) use('restore')
  if (t>=270 && remaining.length && deficit>.035 && game.stock>200 && game.magic>=30) use('airlift')
  if (t>=160 && deficit>.11 && game.magic>=45 && game.stock>350) use('boost')
  if (t>=238 && deficit>.07 && game.budget>8000 && game.stock>350) use('sprint')
}

const count = Number(process.argv[2] || 150)
for (const strategy of strategies) {
  const runs = []
  for (let i=0;i<count;i++) {
    const game=createGame(Math.imul(2027+i,2654435761)>>>0)
    while(game.second<RULES.duration) {
      manage(game,strategy)
      act(game,{type:'endTurn'})
    }
    runs.push(score(game))
  }
  const mean=(read:(item:typeof runs[number])=>number)=>runs.reduce((sum,run)=>sum+read(run),0)/runs.length
  const wins=runs.filter(run=>run.rate>=RULES.deliveryGoal&&run.errorRate<=RULES.errorGoal).length
  const scores=runs.map(run=>run.points).sort((a,b)=>a-b)
  console.log([strategy,(mean(r=>r.rate)*100).toFixed(1)+'%',(mean(r=>r.errorRate)*100).toFixed(2)+'%',
    Math.round(mean(r=>r.points)),scores[Math.floor(count*.1)],scores[Math.floor(count*.9)],wins+'/'+count].join(' | '))
}
