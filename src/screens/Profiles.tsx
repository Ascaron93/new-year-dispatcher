import { Activity, ArrowUpRight, Medal, Search, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { RULES } from '../../supabase/functions/_shared/config.ts'
import { Modal, PageHead, SettingsFields } from '../components/ui.tsx'
import { dateText, number, pct } from '../format.ts'
import { world } from '../story/world.config.ts'
import { useProfile } from '../services/profile.ts'
import { loadPublications, rankingEnabled, readRanking, removePublication, sendResult } from '../services/ranking.ts'
import type { Ranking } from '../services/ranking.ts'

const rate = (happiness: number) => pct(happiness / RULES.totalMax,1)

export function RankingScreen({back}: {back:()=>void}) {
  const profile = useProfile()
  const [search,setSearch] = useState('')
  const [refresh,setRefresh] = useState(0)
  const [ranking,setRanking] = useState<Ranking | null>(null)
  const [error,setError] = useState('')
  const [publishing,setPublishing] = useState<string|null>(null)
  const [status,setStatus] = useState('')
  const pending = rankingEnabled ? loadPublications() : []
  const own = new Set(profile.published.map(item=>item.result))

  useEffect(()=>{
    if (!rankingEnabled) return
    const controller = new AbortController()
    const timer = window.setTimeout(()=>{
      setError('');setRanking(null)
      readRanking(search,controller.signal).then(result=>{
        if (!controller.signal.aborted) setRanking(result)
      },reason=>{ if (!controller.signal.aborted) setError(reason.message) })
    },180)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[search,refresh])

  async function publish(entry:typeof pending[number]) {
    setPublishing(entry.session.id)
    try {
      const result = await sendResult(entry.session,entry.orders)
      profile.publish(entry.session.id,result.id);removePublication(entry.session.id)
      setStatus('Результат опубликован.');setRefresh(value=>value+1)
    } catch (reason) {setStatus(reason instanceof Error?reason.message:'Не удалось отправить результат.')}
    finally {setPublishing(null)}
  }

  return <main className="page"><PageHead title="Рейтинг игроков" detail="Сумма счастья шести регионов за смену." back={back}/>
    <div className="summary-grid">
      <div className="panel summary-box"><Trophy size={21}/><div><small>Ваш личный рекорд</small><strong>{profile.games?rate(profile.best):'—'}</strong></div></div>
      <div className="panel summary-box"><Activity size={21}/><div><small>Опубликованных прохождений</small><strong>{ranking?number(ranking.total):'—'}</strong></div></div>
    </div>
    <section className="panel rankings">
      <div className="ranking-controls"><label className="input-wrap"><Search size={17}/><input aria-label="Поиск по имени" placeholder="Поиск по имени" maxLength={48} value={search} onChange={event=>setSearch(event.target.value)}/></label></div>
      {pending.map(entry=><div className="publication-row" key={entry.session.id}><p>Смена от {dateText(new Date(entry.session.startedAt).toISOString())}</p><button className="secondary" type="button" disabled={!!publishing} onClick={()=>void publish(entry)}>{publishing===entry.session.id?'Отправляем…':'Опубликовать результат'}</button></div>)}
      {status && <p className="form-note info" role="status">{status}</p>}
      {!rankingEnabled && <div className="empty-page"><Medal size={27}/><strong>Общий рейтинг недоступен</strong><p>Личные результаты сохраняются в этом браузере.</p></div>}
      {error && <div className="empty-page" role="alert"><p>{error}</p><button className="secondary" type="button" onClick={()=>setRefresh(value=>value+1)}>Повторить</button></div>}
      {rankingEnabled && !error && !ranking && <div className="empty-page" role="status">Загружаем таблицу…</div>}
      {ranking && !ranking.entries.length && <div className="empty-page"><strong>{search?'Игроки не найдены':'Результатов пока нет'}</strong></div>}
      {!!ranking?.entries.length && <div className="table-wrap"><table><thead><tr><th>Место</th><th>Игрок</th><th>Счастье регионов</th><th>Заполнение</th><th>Дата</th></tr></thead>
        <tbody>{ranking.entries.map(row=><tr key={row.id} className={own.has(row.id)?'own-result':''}><td>{row.place}</td><td>{row.player_name}{own.has(row.id)&&<span className="own-label"> Вы</span>}</td>
          <td><strong>{number(row.happiness)} / {number(RULES.totalMax)}</strong></td><td>{rate(row.happiness)}</td><td>{dateText(row.created_at)}</td></tr>)}</tbody></table></div>}
    </section>
  </main>
}

export function StatsScreen({back}: {back:()=>void}) {
  const profile = useProfile()
  const [confirm,setConfirm] = useState(false)
  const aggregates = [
    ['Прохождений',number(profile.games)], ['Лучший результат',profile.games?rate(profile.best):'—'],
    ['Средний результат',profile.games?rate(profile.total/profile.games):'—'],
  ]
  return <main className="page"><PageHead title="Личная статистика" detail="Итоги смен в этом браузере." back={back}/>
    <div className="summary-grid">{aggregates.map(([label,value])=><div className="panel summary-box" key={label}><Activity size={20}/><div><small>{label}</small><strong>{value}</strong></div></div>)}</div>
    <section className="panel content-card"><h2>Последние смены</h2>
      {profile.history.length ? <div className="table-wrap"><table><thead><tr><th>Дата</th><th>Режим</th><th>Счастье регионов</th><th>Заполнение</th></tr></thead>
        <tbody>{profile.history.map(item=><tr key={item.id}><td>{dateText(item.date)}</td><td>{item.mode==='ranked'?'Рейтинг':'Без публикации'}</td>
          <td>{number(item.happiness)} / {number(RULES.totalMax)}</td><td>{rate(item.happiness)}</td></tr>)}</tbody></table></div> :
        <p className="muted">Завершите первую смену, чтобы увидеть результат.</p>}
      <button type="button" className="secondary" disabled={!profile.games} onClick={()=>setConfirm(true)}>Очистить статистику</button>
    </section>
    {confirm && <Modal title="Очистить личную статистику?" close={()=>setConfirm(false)}><p>История и рекорды новой экономики будут удалены из этого браузера.</p>
      <div className="button-row"><button className="secondary" type="button" onClick={()=>setConfirm(false)}>Отмена</button>
        <button className="danger" type="button" onClick={()=>{profile.clear();setConfirm(false)}}>Очистить</button></div></Modal>}
  </main>
}

export function SettingsScreen({back}: {back:()=>void}) {
  return <main className="page narrow"><PageHead title="Настройки" back={back}/><section className="panel content-card"><SettingsFields/></section></main>
}

export function AboutScreen({back}: {back:()=>void}) {
  const author = import.meta.env.VITE_GAME_AUTHOR?.trim()
  return <main className="page narrow"><PageHead title="Об игре" back={back}/>
    <section className="panel content-card"><h2>{world.title}</h2>
      <p>Пошаговая стратегия о новогодней смене. Управляйте мастерской и упряжками, чтобы за 24 хода наполнить счастьем шесть регионов.</p>
      <p className="muted">В меню звучит Global Map Christmas, на карте — Strategic Silence. У успешного финала своя тема Sleigh Bells &amp; Fireflies, у неудачного — The Final Bell. Геоданные карты — Natural Earth.</p>
      <p className="muted">Автор проекта · {author || 'имя не указано'}</p>
      <a className="text-button" href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">Лицензия геоданных <ArrowUpRight size={15}/></a>
    </section></main>
}
