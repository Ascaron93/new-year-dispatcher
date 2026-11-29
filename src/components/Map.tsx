import { Gift, Navigation, Radar } from 'lucide-react'
import { REGIONS, RULES } from '../../supabase/functions/_shared/config.ts'
import { isClosed, regionConfig } from '../../supabase/functions/_shared/engine.ts'
import type { Game, RegionId } from '../../supabase/functions/_shared/types.ts'
import { pct } from '../format.ts'
import { cityLights } from '../story/map.config.ts'
import { world } from '../story/world.config.ts'
import continents from './continents.json'

const nodes: Record<RegionId,[number,number]> = {
  na:[193,134],sa:[297,262],eu:[496,111],af:[503,218],as:[699,126],oc:[808,298],
}
const base = [483,45]
const legend = [['ok','Открыто'],['complete','Заполнено']]

export function WorldMap({game,selected,onSelect}: {
  game:Game;selected:RegionId | null;onSelect?:(id:RegionId) => void
}) {
  const regions = REGIONS.map(region => ({
    region, status: isClosed(game, region.id) ? { key: 'complete', label: 'Заполнено' } : { key: 'ok', label: 'Открыто' },
    coverage: game.happinessByRegion[region.id] / RULES.regionMax,
  }))
  return <section className="map-panel panel" aria-label={world.map} data-guide-target={onSelect?'map':undefined}>
    <header className="panel-heading"><div><span className="panel-emblem"><Radar size={19}/></span><div><h2>{world.map}</h2><p>Счастье регионов и маршруты упряжек</p></div></div></header>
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
        {regions.map(({region,status}) => <g key={region.id} className={'land ' + status.key + (selected === region.id ? ' selected' : '')}
          aria-hidden="true" onClick={onSelect?()=>onSelect(region.id):undefined}>
          {continents[region.id].map(path => <path key={path} d={path}/>)}
        </g>)}
        <g className="map-city-lights" aria-hidden="true">
          {regions.map(({region,coverage})=><g key={region.id}>
            {cityLights[region.id].map(([lon,lat],index)=><circle key={lon+':'+lat}
              cx={12+(lon+180)*2.52} cy={24+(85-lat)*2.49} r={index%3===0?2.3:1.65}
              data-lit={(index+.35)/cityLights[region.id].length<=coverage?'yes':'no'}/>)}
          </g>)}
        </g>
        <g className="routes" aria-hidden="true">
          {regions.map(({region,status}) => <g key={region.id} className={status.key+(selected===region.id?' selected':'')}>
            <path d={'M '+base.join(' ')+' L '+nodes[region.id].join(' ')} fill="none" pathLength="100" strokeDasharray="1.1 1.85"/>
          </g>)}
          {game.crews.map(crew => {
            if (!crew.region || !crew.flight) return null
            const [x,y] = nodes[crew.region]
            const ratio = 1 - crew.flight.remaining / regionConfig[crew.region].turns
            return <path key={crew.id} className="moving-crew" d="M 0 -5 L 4 5 0 3 -4 5Z"
              transform={'translate('+(base[0]+(x-base[0])*ratio)+' '+(base[1]+(y-base[1])*ratio)+')'}/>
          })}
        </g>
        <g transform={'translate('+base.join(' ')+')'} aria-hidden="true" className="north-base">
          <circle r="14"/><circle r="7"/><path d="M-6 0H6M0-6V6" strokeWidth="2"/>
          <text x="20" y="4">СЕВЕРНАЯ БАЗА</text>
        </g>
        {regions.map(({region,status,coverage}) => {
          const [x,y] = nodes[region.id]
          const meta = REGIONS.find(item => item.id === region.id)!
          return <g key={region.id} transform={'translate('+x+' '+y+')'}
            className={'map-node ' + status.key + (selected===region.id ? ' selected' : '')}
            tabIndex={onSelect?0:undefined} role={onSelect?'button':undefined} aria-label={meta.name + ', ' + status.label} aria-pressed={onSelect?selected === region.id:undefined}
            onClick={onSelect?()=>onSelect(region.id):undefined} onKeyDown={onSelect?event => {
              if (event.key === 'Enter' || event.key === ' ') {event.preventDefault();onSelect(region.id)}
            }:undefined}>
            <circle className="node-ring" r="12"/><circle className="node-core" r="4"/>
            {status.key === 'complete' && <Gift x="-7" y="-7" width="14" height="14" className="gift-mark"/>}
            <rect x="-67" y="16" width="134" height="41" rx="6"/>
            <text textAnchor="middle" y="33">{meta.short}</text>
            <text className="node-progress" textAnchor="middle" y="49">{pct(coverage,1)} · {status.label}</text>
          </g>
        })}
      </svg>
    </div>
    <div className="map-footer"><div className="legend">{legend.map(([key,label])=><span className={key} key={key}><i/>{label}</span>)}</div>{onSelect&&<span className="map-help"><Navigation size={12}/> Выберите регион</span>}</div>
  </section>
}
