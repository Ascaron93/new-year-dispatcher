import { Gem, Heart, Package, Truck, UsersRound } from 'lucide-react'
import { GIFTS, GIFT_TYPES, PURCHASES, RULES } from '../../supabase/functions/_shared/config.ts'
import { isClosed, purchaseError, regionConfig } from '../../supabase/functions/_shared/engine.ts'
import type { Game, GiftType, Plan, Purchase, RegionId } from '../../supabase/functions/_shared/types.ts'
import { number, pct } from '../format.ts'

const purchaseIcons = { elf: UsersRound, sled: Truck, crystal: Gem }

export function ResourcePanel({game, plan, buy}: {
  game: Game; plan: (value: Plan) => void; buy: (purchase: Purchase) => void
}) {
  const free = game.crews.filter(crew => !crew.region).length
  const quality = game.plan.workers.quality
  function assignWorkers(gift: GiftType, value: number) {
    if (!Number.isSafeInteger(value) || value < 0 || value > game.elves) return
    plan({...game.plan, workers: {
      quality: gift === 'quality' ? value : game.elves - value,
      basic: gift === 'basic' ? value : game.elves - value,
    }})
  }
  return <section className="panel resource-panel economy-resources">
    <header className="panel-heading"><div><span className="panel-emblem"><Package size={18}/></span><div><h2>Ресурсы</h2><p>Северный полюс</p></div></div></header>
    <div className="economy-body">
      <div className="economy-wallet"><Heart size={18}/><span>Счастье игрока</span><strong>{number(game.happiness)}</strong></div>
      <section className="economy-group" data-guide-target="production">
        <h3>Производство · {number(game.elves)} эльфов</h3>
        {GIFT_TYPES.map(gift => <div className="production-line" key={gift}>
          <label>{GIFTS[gift].label}<input type="number" min={0} max={game.elves} step={1}
            value={gift === 'quality' ? quality : game.plan.workers.basic}
            onChange={event => assignWorkers(gift, Number(event.target.value))}/></label>
          <small>Склад · {number(game.stock[gift]*GIFTS[gift].perBatch)} подарков ({game.stock[gift]} парт.)</small>
          <small>Следующая партия · {game.progress[gift]} / {RULES.progressPerBatch}</small>
        </div>)}
      </section>
      <section className="economy-group">
        <h3>Флот и энергия</h3>
        <div className="economy-key-value"><span>Упряжки / свободно</span><strong>{game.crews.length} / {free}</strong></div>
        <div className="economy-key-value"><span>Энергия / кристаллы</span><strong>{game.energy} / {game.crystals}</strong></div>
        {game.crystals > game.energy && <small>Новых к зарядке после хода · {game.crystals - game.energy}</small>}
      </section>
      <section className="economy-group" data-guide-target="purchases">
        <h3>Расширение</h3>
        {(Object.keys(PURCHASES) as Purchase[]).map(purchase => {
          const {label, price} = PURCHASES[purchase]
          const Icon = purchaseIcons[purchase]
          const error = purchaseError(game, purchase)
          return <div className="purchase-row" key={purchase}>
            <button type="button" className="operation-button" disabled={!!error} onClick={() => buy(purchase)}>
              <strong><Icon size={15}/> {label}</strong><span className="operation-cost">{price} <Heart size={12}/></span>
            </button>
            <small>{error ?? '1 действие'}</small>
          </div>
        })}
      </section>
    </div>
  </section>
}

export function RegionDetails({game,id,plan}: {game: Game; id: RegionId; plan: (value: Plan) => void}) {
  const region = regionConfig[id]
  const route = game.plan.routes[id]
  const crews = game.crews.filter(crew => crew.region === id)
  const flying = crews.filter(crew => crew.flight)
  const closed = isClosed(game, id)
  const happiness = game.happinessByRegion[id]
  const max = game.crews.length - Object.values(game.plan.routes).reduce((sum,value) => sum + value.target,0) + route.target
  return <div className="region-details">
    <div className="region-top"><span className={'status-pill '+(closed?'complete':'ok')}><i/>{closed?'Заполнено':'Открыто'}</span>
      <span>Доставка · {region.turns} {region.turns===1?'ход':'хода'}</span></div>
    <div className="region-metrics">
      <span><small>Счастье региона</small><strong>{happiness} / {RULES.regionMax} · {pct(happiness/RULES.regionMax,1)}</strong></span>
      <span><small>Назначено / в рейсе</small><strong>{crews.length} / {flying.length}</strong></span>
      {GIFT_TYPES.map(gift => <span key={gift}><small>{GIFTS[gift].label} · за партию</small><strong>+{region[gift]}</strong></span>)}
    </div>
    <div className="form-grid economy-form">
      <label>Цель упряжек<select aria-label="Цель упряжек" value={route.target} disabled={closed} onChange={event =>
        plan({...game.plan,routes:{...game.plan.routes,[id]:{...route,target:Number(event.target.value)}}})}>
        {Array.from({length:max+1},(_,target)=><option key={target} value={target}>{target}</option>)}
      </select></label>
      <label>Груз новых рейсов<select aria-label="Груз новых рейсов" value={route.gift} disabled={closed} onChange={event =>
        plan({...game.plan,routes:{...game.plan.routes,[id]:{...route,gift:event.target.value as GiftType}}})}>
        {GIFT_TYPES.map(gift => <option key={gift} value={gift}>{GIFTS[gift].label}</option>)}
      </select></label>
    </div>
    {!closed && <p className="muted">Летящие упряжки сохраняют груз и маршрут до прибытия. Цель применяется к свободным упряжкам при исполнении хода.</p>}
    {flying.length > 0 && <ul className="flight-list">{flying.map(crew => crew.flight && <li key={crew.id}>
      Упряжка {crew.id} · {GIFTS[crew.flight.gift].label.toLowerCase()} · ходов до прибытия {crew.flight.remaining}
    </li>)}</ul>}
  </div>
}
