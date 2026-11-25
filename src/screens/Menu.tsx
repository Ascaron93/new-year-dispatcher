import { ArrowDownRight, ArrowRight, AudioLines, ChartNoAxesCombined, ChevronRight, Clock3, Globe2, Maximize, Minimize, Radio, Settings2, Trophy, UserRound, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { RULES, TOTAL_TURNS } from '../../supabase/functions/_shared/config.ts'
import { useProfile, playerName } from '../services/profile.ts'
import { rankingEnabled } from '../services/ranking.ts'
import { world } from '../story/world.config.ts'
import { MenuSnow } from '../components/MenuSnow.tsx'

export type Screen = 'menu' | 'game' | 'settings' | 'blackout' | 'report' | 'ranking' | 'stats' | 'about'

export function Menu({navigate,start,busy,error}: {navigate:(value:Screen) => void;start:() => void;busy:boolean;error:string}) {
  const name = useProfile(state => state.name)
  const rename = useProfile(state => state.rename)
  const showSnow = useProfile(state => state.settings.motion)
  const [touched,setTouched] = useState(false)
  const [fullscreen,setFullscreen] = useState(()=>Boolean(document.fullscreenElement))
  const [fullscreenError,setFullscreenError] = useState('')
  const invalid = !!name.trim() && !playerName(name)
  useEffect(()=>{
    const sync=()=>setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange',sync)
    return ()=>document.removeEventListener('fullscreenchange',sync)
  },[])
  async function toggleFullscreen() {
    setFullscreenError('')
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {setFullscreenError('Полноэкранный режим недоступен в этом окне браузера.')}
  }
  const tiles = [
    {screen:'ranking',icon:Trophy,title:'Рейтинг игроков',detail:'Лучшие результаты смены'},
    {screen:'stats',icon:ChartNoAxesCombined,title:'Личная статистика',detail:'Рекорды и история игр'},
    {screen:'settings',icon:Settings2,title:'Настройки',detail:'Звук и анимации'},
  ] as const
  return <main className="menu">
    <section className="hero">
      <div className="hero-photo" aria-hidden="true"/>
      {showSnow&&<MenuSnow/>}
      <div className="hero-coordinate" aria-hidden="true"><div/><span>90° 00′ N</span><small>СЕВЕРНЫЙ ПОЛЮС</small></div>
      <div className="hero-content">
        <div className="hero-kicker"><i/> 1 ЯНВАРЯ 2027 <span>·</span> СЕВЕРНЫЙ КОНТУР</div>
        <h1>Новогодний<br/>диспетчер</h1>
        <p>Северный полюс передаёт вам командование. Доставьте подарки к шести утра, когда дети проснутся и пойдут искать их под ёлкой.</p>
        <div className="mission-facts"><span><Clock3 size={15}/> {TOTAL_TURNS} хода</span><span><Globe2 size={15}/> 6 регионов</span><span><Zap size={15}/> {RULES.actionsPerTurn} действия на ход</span></div>
      </div>
      <form className="briefing" onSubmit={event => {event.preventDefault();setTouched(true);if(!invalid)start()}}>
        <div className="brief-title"><span><Radio size={18}/></span><div><h2>Выход на смену</h2><p>{world.location} · 00:00</p></div></div>
        <label htmlFor="call-sign">Игровое имя</label>
        <div className="input-wrap"><UserRound size={16}/><input id="call-sign" name="callsign" placeholder="Ваш позывной" value={name} maxLength={48}
          autoComplete="off" onChange={event => rename([...event.target.value].slice(0,24).join(''))} aria-invalid={touched && invalid}/></div>
        <p className="brief-hint">{rankingEnabled?'Пустой позывной будет показан как «Диспетчер».':'База данных не подключена. Общий рейтинг недоступен.'}</p>
        {touched && invalid && <p className="form-note error" role="alert">Введите имя из 2–24 букв, цифр или символов . _ -</p>}
        {error && <p className="form-note error" role="alert">{error}</p>}
        <button type="submit" className="primary start-button" disabled={busy}>{busy ? 'Устанавливаем связь…' : 'Начать смену'} <ArrowRight size={19}/></button>
        <button type="button" className="secondary fullscreen-button" onClick={()=>void toggleFullscreen()}>
          {fullscreen?<Minimize size={18}/>:<Maximize size={18}/>} {fullscreen?'Выйти из полноэкранного режима':'На весь экран'}
        </button>
        {fullscreenError&&<p className="form-note error" role="status">{fullscreenError}</p>}
      </form>
    </section>
    <div className="menu-tools">{tiles.map(tile => <button key={tile.screen} type="button" className="menu-tile" onClick={() => navigate(tile.screen)}>
      <span className="tile-icon"><tile.icon size={21}/></span><span><strong>{tile.title}</strong><small>{tile.detail}</small></span><ChevronRight size={17} className="tile-arrow"/>
    </button>)}</div>
    <footer className="menu-footer"><span><AudioLines size={14}/> Оперативная частота 2027</span>
      <button type="button" className="text-button" onClick={() => navigate('about')}>Об игре <ArrowDownRight size={15}/></button></footer>
  </main>
}
