export const number = (value: number) => new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(value)
export const pct = (value: number, digits = 0) => new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:digits,minimumFractionDigits:digits}).format(value)
export const decimal = (value: number) => new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(value)
export const counter = (seconds: number) => [Math.floor(seconds/60),seconds%60].map(value => String(value).padStart(2,'0')).join(':')
export const dateText = (date: string) => {
  const parsed = new Date(date)
  return Number.isNaN(+parsed) ? '—' : new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short'}).format(parsed)
}
