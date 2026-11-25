import { CircleAlert, CloudSnow, Gift, Navigation, Radar } from 'lucide-react'
import { REGIONS, RULES } from '../../supabase/functions/_shared/config.ts'
import { regionStatus, weatherAt } from '../../supabase/functions/_shared/engine.ts'
import type { Game, RegionId } from '../../supabase/functions/_shared/types.ts'
import { pct } from '../format.ts'
import { catalog } from '../../supabase/functions/_shared/events.ts'
import { cityLights, mapEffects } from '../story/map.config.ts'
import { world } from '../story/world.config.ts'
import continents from './continents.json'

const nodes: Record<RegionId,[number,number]> = {
  na:[193,134],sa:[297,262],eu:[496,111],af:[503,218],as:[699,126],oc:[808,298],
}
const base = [483,45]
const route = (x: number,y: number) => 'M ' + base.join(' ') + ' Q ' + ((base[0]+x)/2) + ' ' + (Math.min(base[1],y)-68) + ' ' + x + ' ' + y
const legend = [['ok','По плану'],['risk','Риск'],['behind','Отставание'],['critical','Критично'],['complete','Завершено']]

export function WorldMap({game,selected,onSelect,animated,finalSignal=false,trainingForecast=false}: {
  game:Game;selected:RegionId | null;onSelect?:(id:RegionId) => void;animated:boolean;finalSignal?:boolean;trainingForecast?:boolean
}) {
  const syncLost=game.incidents.some(item=>item.template==='server')
  const regions=game.regions.map(region=>{
    const events=game.incidents.filter(item=>item.region===region.id&&catalog[item.template]?.scope==='region')
    const status=trainingForecast&&region.id!=='eu'?{key:'ok',label:'По плану'}:regionStatus(game,region)
    return {region,status,front:events.some(item=>mapEffects.weather.some(id=>id===item.template)),
      weakSignal:syncLost||events.some(item=>mapEffects.disrupted.some(id=>id===item.template)),
      coverage:(region.delivered-region.errors)/region.orders}
  })
  return <section className={'map-panel panel'+(finalSignal?' last-signal':'')} aria-label={world.map} data-guide-target={onSelect?'map':undefined}>
    <header className="panel-heading"><div><span className="panel-emblem"><Radar size={19}/></span><div><h2>{world.map}</h2><p>Маршруты флота и сводки регионов</p></div></div><span className={'live'+(syncLost?' signal-weak':'')}><i/> {syncLost?'СБОЙ СИНХРОНИЗАЦИИ':'СВЯЗЬ АКТИВНА'}</span></header>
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
          {regions.map(({region,status,coverage,weakSignal})=><g key={region.id}
            className={status.key==='critical'||weakSignal?'city-signal-weak':undefined}>
            {cityLights[region.id].map(([lon,lat],index)=><circle key={lon+':'+lat}
              cx={12+(lon+180)*2.52} cy={24+(85-lat)*2.49} r={index%3===0?2.3:1.65}
              data-lit={(index+.35)/cityLights[region.id].length<=coverage?'yes':'no'}/>)}
          </g>)}
        </g>
        <g className="weather-fronts" aria-hidden="true">{regions.filter(item=>item.front).map(({region})=>{
          const [x,y]=nodes[region.id]
          return <g key={region.id} transform={'translate('+x+' '+y+') rotate(-24)'}>
            <ellipse rx={mapEffects.stormRadius[1]} ry={mapEffects.stormRadius[0]}/><ellipse rx="49" ry="27"/>
          </g>
        })}</g>
        <g className="routes" aria-hidden="true">
          {regions.map(({region,status,weakSignal}) => {
            const [x,y] = nodes[region.id]
            const weak = weakSignal||status.key==='critical'
            return <g key={region.id} className={status.key + (selected === region.id ? ' selected' : '')+(weak?' route-signal-weak':'')}>
              <path d={route(x,y)} fill="none" pathLength="100" strokeDasharray="1.1 1.85"/>
              {animated && status.key !== 'complete' && <circle r={weak?1.6:2.4} filter="url(#glow)">
                <animateMotion path={route(x,y)} dur={(mapEffects.signalSpeed[weak?1:0] + REGIONS.findIndex(r => r.id === region.id)) + 's'} repeatCount="indefinite"/>
              </circle>}
            </g>
          })}
          {game.crews.filter(crew => crew.busy === 'travel').map(crew => {
            const [x,y] = crew.location === 'base' ? base : nodes[crew.location]
            const [x2,y2] = crew.target === 'base' ? base : nodes[crew.target]
            const remaining = Math.max(0,crew.until-game.second)
            const ratio = 1 - Math.min(1,remaining / RULES.travel)
            return <path key={crew.slot} className="moving-crew"
              d="M 0 -5 L 4 5 0 3 -4 5Z" transform={'translate('+(x+(x2-x)*ratio)+' '+(y+(y2-y)*ratio)+')'}/>
          })}
        </g>
        <g transform={'translate('+base.join(' ')+')'} aria-hidden="true" className="north-base">
          <circle r="14"/><circle r="7"/><path d="M-6 0H6M0-6V6" strokeWidth="2"/>
          <text x="20" y="4">СЕВЕРНАЯ БАЗА</text>
        </g>
        {regions.map(({region,status}) => {
          const [x,y] = nodes[region.id]
          const meta = REGIONS.find(item => item.id === region.id)!
          const weather = weatherAt(game,region.id) === 'Снежная буря'
          return <g key={region.id} transform={'translate('+x+' '+y+')'}
            className={'map-node ' + status.key + (selected===region.id ? ' selected' : '')}
            data-guide-target={onSelect&&region.id==='eu'?'europe':undefined}
            tabIndex={onSelect?0:undefined} role={onSelect?'button':undefined} aria-label={meta.name + ', ' + status.label} aria-pressed={onSelect?selected === region.id:undefined}
            onClick={onSelect?()=>onSelect(region.id):undefined} onKeyDown={onSelect?event => {
              if (event.key === 'Enter' || event.key === ' ') {event.preventDefault();onSelect(region.id)}
            }:undefined}>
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
    <div className="map-footer"><div className="legend">{legend.map(([key,label])=><span className={key} key={key}><i/>{label}</span>)}</div>{onSelect&&<span className="map-help"><Navigation size={12}/> Выберите регион</span>}</div>
  </section>
}
