import type { CSSProperties } from 'react'

const dust = [
  [-30,-9,2,20],[-27,15,3,70],[-17,-28,2,85],[-13,24,2,145],
  [-4,-31,3,35],[4,29,3,30],[12,-25,2,120],[18,20,2,92],
  [25,-14,3,62],[31,3,2,5],[-25,-22,2,180],[29,17,2,155],
] as const

export function TurnClock({running,onClick}:{running:boolean;onClick:()=>void}) {
  return <button type="button" className="primary end-turn" data-guide-target="end-turn" data-running={running||undefined}
    aria-label="Завершить ход" title="Завершить ход" disabled={running} onClick={onClick}>
    <svg viewBox="0 0 40 40" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="20" cy="20" r="18.5" stroke="#f0ca83" strokeOpacity=".78" strokeWidth=".75"/>
      <circle cx="20" cy="20" r="16.2" stroke="#8a5d54" strokeWidth="1.55"/>
      <circle cx="20" cy="20" r="11" stroke="#d5a8ff" strokeOpacity=".38" strokeWidth=".6" strokeDasharray=".5 2"/>
      {Array.from({length:12},(_,index)=>{
        const cardinal=index%3===0
        return <path key={index} d={cardinal?'M20 3.8l1.2 1.7L20 7l-1.2-1.5Z':'M20 5.3v1.7'}
          transform={'rotate('+(30*index)+' 20 20)'} fill={cardinal?'#ffe2a6':'none'}
          stroke={cardinal?'none':'#f6d9a2'} strokeWidth=".75"/>
      })}
      <g fill="#f7dba8" textAnchor="middle" fontFamily="Georgia,serif" fontSize="4.3">
        <text x="20" y="12">XII</text><text x="29.7" y="21.5">III</text>
        <text x="20" y="31.2">VI</text><text x="10.3" y="21.5">IX</text>
      </g>
      <g className="turn-clock-hands">
        <path d="M20 12.3l1.25 3.35L20 21.7l-1.25-6.05Z" fill="#fff0c6"/>
        <path d="M19 20.4l6.2 1.8 2 3-3.55-.2L19 20.4Z" fill="#d5adff"/>
        <circle cx="20" cy="20" r="1.8" fill="#eac17f"/>
        <circle cx="20" cy="20" r=".7" fill="#fff1dd"/>
      </g>
    </svg>
    {running&&<span className="turn-clock-dust" aria-hidden="true">
      {dust.map(([x,y,size,delay],index)=><i key={index} style={{
        '--dust-x':x+'px','--dust-y':y+'px','--dust-size':size+'px','--dust-delay':delay+'ms',
      } as CSSProperties}/>)}
    </span>}
  </button>
}
