import { CircleAlert, CloudSnow, Gift, Navigation, Radar } from 'lucide-react'
import { REGIONS } from '../../supabase/functions/_shared/config.ts'
import { regionStatus, weatherAt } from '../../supabase/functions/_shared/engine.ts'
import type { Game, RegionId } from '../../supabase/functions/_shared/types.ts'
import { pct } from '../format.ts'
import continents from './continents.json'

const nodes: Record<RegionId,[number,number]> = {
  na:[193,134],sa:[297,262],eu:[496,111],af:[503,218],as:[699,126],oc:[808,298],
}
const base = [483,45]
const route = (x: number,y: number) => 'M ' + base.join(' ') + ' Q ' + ((base[0]+x)/2) + ' ' + (Math.min(base[1],y)-68) + ' ' + x + ' ' + y
const legend = [['ok','По плану'],['risk','Риск'],['behind','Отставание'],['critical','Критично'],['complete','Завершено']]

export function WorldMap({game,selected,onSelect,animated}: {game:Game;selected:RegionId | null;onSelect:(id:RegionId) => void;animated:boolean}) {
  return <section className="map-panel panel" aria-label="Интерактивная карта мира">
    <header className="panel-heading"><div><span className="panel-emblem"><Radar size={19}/></span><div><h2>Карта операции</h2><p>Глобальный мониторинг доставки</p></div></div><span className="live"><i/> СВЯЗЬ АКТИВНА</span></header>
    <div className="map-viewport">
      <svg viewBox="0 0 932 394" className="world-map" role="group" aria-label="Шесть регионов доставки">
        <defs>
          <pattern id="grid" width="46" height="44" patternUnits="userSpaceOnUse"><path d="M 46 0 L 0 0 0 44" fill="none" stroke="#263c55" strokeWidth=".65"/></pattern>
          <radialGradient id="water"><stop stopColor="#122b44"/><stop offset="1" stopColor="#0b1829"/></radialGradient>
          <filter id="glow"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <rect width="932" height="394" fill="url(#water)"/>
        <rect width="932" height="394" fill="url(#grid)"/>
        <path d="M0 213H932 M466 0V394" stroke="#46657d" strokeWidth=".7" opacity=".36" strokeDasharray="4 7"/>
        <text className="ocean" x="42" y="223">ТИХИЙ ОКЕАН</text><text className="ocean" x="321" y="198">АТЛАНТИКА</text><text className="ocean" x="570" y="275">ИНДИЙСКИЙ ОКЕАН</text>
        {game.regions.map(region => <g key={region.id} className={'land ' + regionStatus(game,region).key + (selected === region.id ? ' selected' : '')}
          aria-hidden="true" onClick={() => onSelect(region.id)}>
          {continents[region.id].map(path => <path key={path} d={path}/>)}
        </g>)}
        <g className="routes" aria-hidden="true">
          {game.regions.map(region => {
            const [x,y] = nodes[region.id]
            const status = regionStatus(game,region).key
            return <g key={region.id} className={status + (selected === region.id ? ' selected' : '')}>
              <path d={route(x,y)} fill="none" pathLength="100" strokeDasharray="1.1 1.85"/>
              {animated && status !== 'complete' && <circle r="2.4" filter="url(#glow)">
                <animateMotion path={route(x,y)} dur={(7 + REGIONS.findIndex(r => r.id === region.id)) + 's'} repeatCount="indefinite"/>
              </circle>}
            </g>
          })}
          {game.crews.filter(crew => crew.busy === 'travel').map(crew => {
            const [x,y] = crew.location === 'base' ? base : nodes[crew.location]
            const [x2,y2] = crew.target === 'base' ? base : nodes[crew.target]
            const remaining = Math.max(0,crew.until-game.second)
            const ratio = 1 - Math.min(1,remaining / 12)
            return <path key={crew.slot} className="moving-crew"
              d="M 0 -5 L 4 5 0 3 -4 5Z" transform={'translate('+(x+(x2-x)*ratio)+' '+(y+(y2-y)*ratio)+')'}/>
          })}
        </g>
        <g transform={'translate('+base.join(' ')+')'} aria-hidden="true" className="north-base">
          <circle r="14"/><circle r="7"/><path d="M-6 0H6M0-6V6" strokeWidth="2"/>
          <text x="20" y="4">СЕВЕРНАЯ БАЗА</text>
        </g>
        {game.regions.map(region => {
          const [x,y] = nodes[region.id]
          const status = regionStatus(game,region)
          const meta = REGIONS.find(item => item.id === region.id)!
          const weather = weatherAt(game,region.id) === 'Снежная буря'
          return <g key={region.id} transform={'translate('+x+' '+y+')'}
            className={'map-node ' + status.key + (selected===region.id ? ' selected' : '')}
            data-guide-target={region.id==='eu'?'europe':undefined}
            tabIndex={0} role="button" aria-label={meta.name + ', ' + status.label} aria-pressed={selected === region.id}
            onClick={() => onSelect(region.id)} onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {event.preventDefault();onSelect(region.id)}
            }}>
            {weather && <g className="storm-cloud"><circle r="28"/><CloudSnow x="-9" y="-37" width="18" height="18"/></g>}
            <circle className="node-ring" r="12"/><circle className="node-core" r="4"/>
            {status.key === 'critical' && <CircleAlert x="12" y="-20" width="16" height="16"/>}
            {status.key === 'complete' && <Gift x="-7" y="-7" width="14" height="14" className="gift-mark"/>}
            <rect x="-67" y="16" width="134" height="41" rx="6"/>
            <text textAnchor="middle" y="33">{meta.short}</text>
            <text className="node-progress" textAnchor="middle" y="49">{pct(region.delivered / region.orders)} · {status.label}</text>
          </g>
        })}
      </svg>
    </div>
    <div className="map-footer"><div className="legend">{legend.map(([key,label])=><span className={key} key={key}><i/>{label}</span>)}</div><span className="map-help"><Navigation size={12}/> Выберите регион</span></div>
  </section>
}
