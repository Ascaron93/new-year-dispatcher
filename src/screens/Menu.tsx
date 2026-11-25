import { ArrowDownRight, ArrowRight, AudioLines, ChartNoAxesCombined, ChevronRight, Clock3, Globe2, Radio, Settings2, Trophy, UserRound, Zap } from 'lucide-react'
import { useState } from 'react'
import { RULES, TOTAL_TURNS } from '../../supabase/functions/_shared/config.ts'
import { useProfile, playerName } from '../services/profile.ts'
import { rankingEnabled } from '../services/ranking.ts'
import { world } from '../story/world.config.ts'

export type Screen = 'menu' | 'briefing' | 'game' | 'settings' | 'blackout' | 'report' | 'ranking' | 'stats' | 'about'

export function Menu({navigate,start,busy,error}: {navigate:(value:Screen) => void;start:(ranked:boolean,guide:boolean) => void;busy:boolean;error:string}) {
  const name = useProfile(state => state.name)
  const rename = useProfile(state => state.rename)
  const guideSeen = useProfile(state => state.guideSeen)
  const [mode,setMode] = useState<'practice'|'ranked'>('practice')
  const [touched,setTouched] = useState(false)
  const [guide,setGuide] = useState(!guideSeen)
  const invalid = mode === 'ranked' && !playerName(name)
  const tiles = [
    {screen:'ranking',icon:Trophy,title:'Рейтинг игроков',detail:'Лучшие результаты смены'},
    {screen:'stats',icon:ChartNoAxesCombined,title:'Личная статистика',detail:'Рекорды и история игр'},
    {screen:'settings',icon:Settings2,title:'Настройки',detail:'Звук и анимации'},
  ] as const
  return <main className="menu">
    <section className="hero">
      <div className="hero-photo" aria-hidden="true"/>
      <div className="snow" aria-hidden="true"><i/><i/><i/></div>
      <div className="hero-coordinate" aria-hidden="true"><div/><span>90° 00′ N</span><small>СЕВЕРНЫЙ ПОЛЮС</small></div>
      <div className="hero-content">
        <div className="hero-kicker"><i/> 31 ДЕКАБРЯ 2026 <span>·</span> СЕВЕРНЫЙ КОНТУР</div>
        <h1>Новогодний<br/>диспетчер<span>.</span></h1>
        <p>Северный полюс передаёт вам командование. Удержите мастерскую и воздушный флот в строю до полуночи. За каждой отметкой на карте кто-то ждёт подарка.</p>
        <div className="mission-facts"><span><Clock3 size={15}/> {TOTAL_TURNS} хода</span><span><Globe2 size={15}/> 6 регионов</span><span><Zap size={15}/> {RULES.actionsPerTurn} действия на ход</span></div>
      </div>
      <form className="briefing" onSubmit={event => {event.preventDefault();setTouched(true);if(!invalid)start(mode==='ranked',guide)}}>
        <div className="brief-title"><span><Radio size={18}/></span><div><h2>Выход на смену</h2><p>{world.location} · 18:00</p></div></div>
        <label htmlFor="call-sign">Игровое имя</label>
        <div className="input-wrap"><UserRound size={16}/><input id="call-sign" name="callsign" placeholder="Ваш позывной" value={name} maxLength={48}
          autoComplete="off" onChange={event => rename([...event.target.value].slice(0,24).join(''))} aria-invalid={touched && invalid}/></div>
        <div className="mode-selector" role="group" aria-label="Режим смены">
          <button type="button" aria-pressed={mode==='practice'} onClick={() => setMode('practice')}>Тренировка</button>
          <button type="button" aria-pressed={mode==='ranked'} onClick={() => setMode('ranked')}>В рейтинг</button>
        </div>
        <p className="brief-hint">{mode === 'practice' ? 'Играйте без имени в своём темпе.' : rankingEnabled
          ? 'Имя от 2 до 24 символов. Публикация после последнего хода.' : 'Для рейтинговой игры требуется подключение Supabase.'}</p>
        <label className="check-label guide-option"><input type="checkbox" checked={guide} disabled={busy} onChange={event=>setGuide(event.target.checked)}/> Подсказки в начале игры</label>
        {touched && invalid && <p className="form-note error" role="alert">Введите имя из 2–24 букв, цифр или символов . _ -</p>}
        {error && <p className="form-note error" role="alert">{error}</p>}
        <button type="submit" className="primary start-button" disabled={busy}>{busy ? 'Устанавливаем связь…' : 'Начать смену'} <ArrowRight size={19}/></button>
      </form>
    </section>
    <div className="menu-tools">{tiles.map(tile => <button key={tile.screen} type="button" className="menu-tile" onClick={() => navigate(tile.screen)}>
      <span className="tile-icon"><tile.icon size={21}/></span><span><strong>{tile.title}</strong><small>{tile.detail}</small></span><ChevronRight size={17} className="tile-arrow"/>
    </button>)}</div>
    <footer className="menu-footer"><span><AudioLines size={14}/> Оперативная частота 2027</span>
      <button type="button" className="text-button" onClick={() => navigate('about')}>Об игре <ArrowDownRight size={15}/></button></footer>
  </main>
}
