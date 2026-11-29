import { useId } from 'react'
import type { CSSProperties } from 'react'

const dust = [
  [-30,-9,2,20],[-27,15,3,70],[-17,-28,2,85],[-13,24,2,145],
  [-4,-31,3,35],[4,29,3,30],[12,-25,2,120],[18,20,2,92],
  [25,-14,3,62],[31,3,2,5],[-25,-22,2,180],[29,17,2,155],
] as const
const hours = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'] as const

export function TurnClock({running,onClick}:{running:boolean;onClick:()=>void}) {
  const dial=useId()
  const enamel=dial+'-enamel'
  const patina=dial+'-patina'
  const metal=dial+'-metal'
  const cracks=dial+'-cracks'
  return <button type="button" className="primary end-turn" data-guide-target="end-turn" data-running={running||undefined}
    aria-label="Завершить ход" title="Завершить ход" disabled={running} onClick={event=>{if(event.detail<=1) onClick()}}>
    <svg viewBox="0 0 80 80" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <defs>
        <linearGradient id={enamel} x2="78%" y2="100%">
          <stop stopColor="#f1e1c5"/><stop offset=".38" stopColor="#cab495"/><stop offset=".66" stopColor="#e0c8ac"/>
          <stop offset="1" stopColor="#7c5f4c"/>
        </linearGradient>
        <radialGradient id={patina} cx="37%" cy="32%" r="73%">
          <stop stopColor="#55606a"/><stop offset=".48" stopColor="#282833"/><stop offset="1" stopColor="#21131f"/>
        </radialGradient>
        <linearGradient id={metal} x2="65%" y2="100%">
          <stop stopColor="#f3d598"/><stop offset=".36" stopColor="#715036"/><stop offset=".59" stopColor="#d3a878"/>
          <stop offset="1" stopColor="#53332a"/>
        </linearGradient>
        <clipPath id={cracks}>
          <path clipRule="evenodd" d="M40 4a36 36 0 1 0 0 72a36 36 0 1 0 0-72Z M40 14a26 26 0 1 0 0 52a26 26 0 1 0 0-52Z"/>
        </clipPath>
      </defs>
      <circle cx="40" cy="40" r="38" fill="#25191b" stroke={`url(#${metal})`} strokeWidth="2.4"/>
      <circle cx="40" cy="40" r="37.1" stroke="#e8c297" strokeWidth="1.25" strokeDasharray=".6 1.55"/>
      <circle cx="40" cy="40" r="30.4" fill="#594039" stroke={`url(#${enamel})`} strokeWidth="11.6"/>
      <g clipPath={`url(#${cracks})`} stroke="#472c2b" strokeOpacity=".78" strokeWidth=".77">
        <path d="M15 6l4 6-2 5 6 4-1 6M19 12l6 1 5-6 4 4-1 8m-8-6 3 5-3 6m11-20 2 6 6 2 5-4 3 5-4 6m-10-9 2 5-4 5m8-8 1 6m8-15 2 8 6 2 2 4-5 6m-3-12-5 3m11-1 4-5m2 8-2 5 3 5 7-1m-9-4-6 1"/>
        <path d="M3 23l7 3 4-3 6 3-3 5 5 3M8 15l2 11-3 5 7 3-1 6m1-6 6 2M3 39l6 4-3 7 5 3 1 6-3 3m0-19 6-1 5 5m-9 6 5-3 6 3m-8 13 3-8 7 1 3-5m-9 12 4 3-1 5m1-5 4-4 5 4 1 7"/>
        <path d="M74 22l-3 7 4 7-7 3-2 5 6 6 4-1m-5-20-6 5-6-2m9 7-6 3m8 15-6-1-2-5-6 4m8 1-1 6 5 4m-5-4-5 4 1 7m-9-3 4-6-3-6m-1 12-6 1-1 6m-6-4 2-5-4-5-5 3m2 8 5-1 7 4"/>
      </g>
      <circle cx="40" cy="40" r="24.6" fill={`url(#${patina})`} stroke={`url(#${metal})`} strokeWidth="2.45"/>
      <circle cx="40" cy="40" r="21.4" stroke="#d6ae75" strokeWidth=".95" strokeDasharray=".65 1.2"/>
      <circle cx="40" cy="40" r="16.8" stroke={`url(#${metal})`} strokeWidth="2.2"/>
      <circle cx="40" cy="40" r="13.5" stroke="#ceade6" strokeOpacity=".43" strokeWidth=".76" strokeDasharray=".8 1.8"/>
      {[0,90,180,270].map(angle=><g key={angle} transform={`rotate(${angle} 40 40)`} stroke={`url(#${metal})`}>
        <path strokeWidth="1.8" d="M40 17c-1.6 6-7.5 5.3-9.9 3.5-2.8-2.2.2-5.3 2.1-3.2 1 1-.1 2.4-1.2 1.8m9-2.1c1.6 6 7.5 5.3 9.9 3.5 2.8-2.2-.2-5.3-2.1-3.2-1 1 .1 2.4 1.2 1.8"/>
        <path d="M40 15.6l2.25 2.9L40 21.5l-2.25-3Z" fill="#c4a171"/>
      </g>)}
      <g fill="#372623" textAnchor="middle" fontFamily="Georgia,serif" fontSize="6.6" fontWeight="bold">
        {hours.map((hour,index)=><text key={hour} x="40" y="13" transform={`rotate(${index*30} 40 40)`}>{hour}</text>)}
      </g>
      <g className="turn-clock-hands">
        <g className="turn-clock-hand" data-hand="minute">
          <path d="M40 43V25c-5-1-5-7 0-9 5 2 5 8 0 9m0-9v-3m0 20 3-3m-3 5-3-3"
            transform="rotate(-43 40 40)" stroke="#fff0d2" strokeWidth="1.8"/>
        </g>
        <g className="turn-clock-hand" data-hand="hour">
          <path d="M40 43V29c-4-3-4-7 0-10 4 3 4 7 0 10m0-10v-1.3m0 16 3-2.9"
            transform="rotate(53 40 40)" stroke="#fce3b3" strokeWidth="2.1"/>
        </g>
        <circle cx="40" cy="40" r="3.5" fill="#d4a770" stroke="#342336" strokeWidth=".8"/>
        <circle cx="40" cy="40" r="1.55" fill="#efe3ff"/>
      </g>
    </svg>
    {running&&<span className="turn-clock-dust" aria-hidden="true">
      {dust.map(([x,y,size,delay],index)=><i key={index} style={{
        '--dust-x':x+'px','--dust-y':y+'px','--dust-size':size+'px','--dust-delay':delay+'ms',
      } as CSSProperties}/>)}
    </span>}
  </button>
}
