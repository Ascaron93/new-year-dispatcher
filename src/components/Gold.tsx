import { number } from '../format.ts'

export function CoinStack({size=16}:{size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <ellipse cx="12" cy="5.5" rx="8" ry="3"/>
    <path d="M4 5.5v12c0 1.7 3.6 3 8 3s8-1.3 8-3v-12M4 9.5c0 1.7 3.6 3 8 3s8-1.3 8-3M4 13.5c0 1.7 3.6 3 8 3s8-1.3 8-3"/>
  </svg>
}

export function Gold({amount}:{amount:number}) {
  return <span className="gold-amount">{number(amount)} <span role="img" aria-label="золотых монет"><CoinStack size={13}/></span></span>
}
