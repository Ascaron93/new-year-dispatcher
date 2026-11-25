import { Activity, ArrowUpRight, Medal, Search, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Modal, PageHead, SettingsFields } from '../components/ui.tsx'
import { dateText, number, pct } from '../format.ts'
import { world } from '../story/world.config.ts'
import { useProfile } from '../services/profile.ts'
import { loadPublications, rankingEnabled, readRanking, removePublication, sendResult } from '../services/ranking.ts'
import type { Ranking } from '../services/ranking.ts'

export function RankingScreen({back}:{back:()=>void}) {
  const profile = useProfile()
  const [search,setSearch] = useState('')
  const [best,setBest] = useState(false)
  const [order,setOrder] = useState('score')
  const [refresh,setRefresh] = useState(0)
  const [ranking,setRanking] = useState<Ranking | null>(null)
  const [error,setError] = useState('')
  const [publishing,setPublishing] = useState<string|null>(null)
  const [status,setStatus] = useState('')
  const pending = loadPublications()
  const own = new Set(profile.published.map(item=>item.result))
  useEffect(()=>{
    if (!rankingEnabled) return
    const controller = new AbortController()
    const timer = window.setTimeout(()=>{
      setError('');setRanking(null)
      readRanking(search,best,order,controller.signal).then(result=>{
        if (!controller.signal.aborted) setRanking(result)
      },reason=>{ if (!controller.signal.aborted) setError(reason.message) })
    },180)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[search,best,order,refresh])
  async function publish(entry:typeof pending[number]) {
    setPublishing(entry.session.id)
    try {
      const result = await sendResult(entry.session,entry.actions)
      useProfile.getState().publish(entry.session.id,result.id);removePublication(entry.session.id)
      setStatus('Результат опубликован.');setRefresh(value=>value+1)
    } catch (reason) {setStatus(reason instanceof Error?reason.message:'Не удалось отправить результат.')}
    finally {setPublishing(null)}
  }
  return <main className="page"><PageHead title="Рейтинг игроков" detail="Лучшие результаты новогодней смены." back={back}/>
    <div className="summary-grid">
      <div className="panel summary-box"><Trophy size={21}/><div><small>Ваш личный рекорд</small><strong>{profile.games?number(profile.best):'—'}</strong></div></div>
      <div className="panel summary-box"><Activity size={21}/><div><small>Опубликованных прохождений</small><strong>{ranking?number(ranking.total):'—'}</strong></div></div>
    </div>
    <section className="panel rankings">
      <div className="ranking-controls">
        <label className="input-wrap"><Search size={17}/><input aria-label="Поиск по имени" placeholder="Поиск по имени" maxLength={48} value={search} onChange={event=>setSearch(event.target.value)}/></label>
        <select aria-label="Порядок рейтинга" value={order} onChange={event=>setOrder(event.target.value)}>
          <option value="score">По баллам</option><option value="delivery">По доставке</option><option value="quality">По качеству</option><option value="recent">Сначала новые</option>
        </select>
        <label className="check-label"><input type="checkbox" checked={best} onChange={event=>setBest(event.target.checked)}/> Лучший результат по имени</label>
      </div>
      {pending.map(entry=><div className="publication-row" key={entry.session.id}><p>Смена от {dateText(new Date(entry.session.startedAt).toISOString())}</p><button className="secondary" type="button" disabled={!!publishing} onClick={()=>void publish(entry)}>{publishing===entry.session.id?'Отправляем…':'Опубликовать результат'}</button></div>)}
      {status && <p className="form-note info" role="status">{status}</p>}
      {!rankingEnabled && <div className="empty-page"><Medal size={27}/><strong>Общий рейтинг недоступен</strong><p>Подключите Supabase, чтобы открыть общий рейтинг и рейтинговые смены.</p></div>}
      {error && <div className="empty-page" role="alert"><p>{error}</p><button className="secondary" type="button" onClick={()=>setRefresh(value=>value+1)}>Повторить</button></div>}
      {rankingEnabled && !error && !ranking && <div className="empty-page" role="status">Загружаем таблицу…</div>}
      {ranking && !ranking.entries.length && <div className="empty-page"><Medal size={27}/><strong>Результатов пока нет</strong><p>{search?'Попробуйте другое имя.':'Первый опубликованный результат появится здесь.'}</p></div>}
      {!!ranking?.entries.length && <div className="table-wrap"><table><thead><tr><th>Место</th><th>Игрок</th><th>Баллы</th><th>Доставка</th><th>Ошибки</th><th>Звание</th><th>Дата</th></tr></thead>
        <tbody>{ranking.entries.map(row=><tr key={row.id} className={own.has(row.id)?'own-result':''}><td>{row.place}</td><td>{row.player_name}{own.has(row.id)&& <span className="own-label"> Вы</span>}</td>
          <td><strong>{number(row.score)}</strong></td><td>{pct(row.delivery_rate,1)}</td><td>{pct(row.error_rate,1)}</td><td>{row.manager_title}</td><td>{dateText(row.created_at)}</td></tr>)}</tbody></table></div>}
      {best&&<p className="ranking-note">Одинаковое имя может принадлежать разным игрокам.</p>}
    </section>
  </main>
}

export function StatsScreen({back}:{back:()=>void}) {
  const profile = useProfile()
  const [confirm,setConfirm] = useState(false)
  return <main className="page"><PageHead title="Личная статистика" detail="Итоги смен в этом браузере." back={back}/>
    <div className="summary-grid">{[['Прохождений',profile.games],['Лучший результат',profile.best],['Средний результат',profile.games?profile.points/profile.games:0]].map(([label,value])=>
      <div className="panel summary-box" key={label}><Activity size={20}/><div><small>{label}</small><strong>{number(Number(value))}</strong></div></div>)}</div>
    <section className="panel content-card"><h2>Последние смены</h2>
      {profile.history.length ? <div className="table-wrap"><table><thead><tr><th>Дата</th><th>Режим</th><th>Баллы</th><th>Доставка</th><th>Ошибки</th><th>Звание</th></tr></thead>
      <tbody>{profile.history.map(item=><tr key={item.id}><td>{dateText(item.date)}</td><td>{item.mode==='ranked'?'Рейтинг':'Без публикации'}</td>
      <td>{number(item.points)}</td><td>{pct(item.rate,1)}</td><td>{pct(item.errors,1)}</td><td>{item.title}</td></tr>)}</tbody></table></div> : <p className="muted">Завершите первую смену, чтобы увидеть результат.</p>}
    </section>
    <section className="panel content-card"><h2>Управленческие звания</h2>
      {profile.titles.length?<div className="title-list">{profile.titles.map(title=><span key={title}><Medal size={15}/>{title}</span>)}</div>:<p className="muted">Звания начисляются по итогам смен.</p>}
      <p className="muted">Обучение {profile.tutorial?'пройдено':'ещё не пройдено'}.</p>
      <button type="button" className="secondary" disabled={!profile.games && !profile.history.length} onClick={()=>setConfirm(true)}>Очистить статистику</button>
    </section>
    {confirm && <Modal title="Очистить личную статистику?" close={()=>setConfirm(false)}><p className="muted">История, рекорды и звания будут удалены из этого браузера.</p>
      <div className="button-row"><button className="secondary" type="button" onClick={()=>setConfirm(false)}>Отмена</button><button className="danger" type="button" onClick={()=>{profile.clear();setConfirm(false)}}>Очистить</button></div></Modal>}
  </main>
}

export function SettingsScreen({back}:{back:()=>void}) {
  return <main className="page narrow"><PageHead title="Настройки" back={back}/><section className="panel content-card"><SettingsFields/></section></main>
}

export function AboutScreen({back}:{back:()=>void}) {
  const author = import.meta.env.VITE_GAME_AUTHOR?.trim()
  return <main className="page narrow"><PageHead title="Об игре" back={back}/>
    <section className="panel content-card"><h2>{world.title}</h2>
    <p>Пошаговая стратегия о последней рабочей смене года. Доставьте подарки по всему миру за 24 хода.</p>
    <p>Северный контур объединяет мастерские, ангары, метеостанции, магические узлы и региональные представительства. В новогоднюю ночь их координирует главный диспетчер.</p>
    <p className="muted">В меню звучит Global Map Christmas, на карте — Strategic Silence. У успешного финала своя тема Sleigh Bells &amp; Fireflies, у неудачного — The Final Bell. Геоданные карты — Natural Earth.</p>
    <p className="muted">Автор проекта · {author || 'имя не указано'}</p>
    <a className="text-button" href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">Лицензия геоданных <ArrowUpRight size={15}/></a></section>
  </main>
}
