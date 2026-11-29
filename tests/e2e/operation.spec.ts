import { expect, test } from '@playwright/test'
import { beginShift, openMenu, openRegion } from './helpers.ts'
import { quickEurope, simulate } from '../../scripts/balance.ts'
import { buy, createGame, endTurn, setPlan } from '../../supabase/functions/_shared/engine.ts'

test('полноэкранное меню занимает всю высоту и возвращается к прежнему размеру',async({page})=>{
  await openMenu(page)
  test.skip(!await page.evaluate(()=>document.fullscreenEnabled),'Полноэкранный режим недоступен')
  await page.getByRole('button',{name:'На весь экран'}).click()
  const exit=page.getByRole('button',{name:'Выйти из полноэкранного режима'})
  await expect(exit).toBeVisible()
  const footer=await page.locator('.menu-footer').boundingBox()
  const height=await page.evaluate(()=>window.innerHeight)
  expect(height-(footer!.y+footer!.height)).toBeLessThan(60)
  await exit.click()
  await expect(page.getByRole('button',{name:'На весь экран'})).toBeVisible()
})

test('вступление, старт 4+4 и полный ход с кристаллом и европейским рейсом',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await openMenu(page)
  await beginShift(page)
  const bar=page.getByRole('progressbar',{name:'Счастье регионов'})
  await expect(bar).toHaveAttribute('aria-valuenow','0')
  const quality=page.getByRole('spinbutton',{name:'Дорогие',exact:true})
  const basic=page.getByRole('spinbutton',{name:'Дешевые',exact:true})
  await expect(quality).toHaveValue('4')
  await expect(basic).toHaveValue('4')
  await expect(page.getByRole('button',{name:/Купить упряжку/})).toBeDisabled()
  await page.getByRole('button',{name:/Купить кристалл/}).click()
  await expect(page.getByText('Новые кристаллы зарядятся после хода.')).toBeVisible()
  await basic.fill('8')
  await openRegion(page,'Европа',1,'basic')
  await page.getByRole('button',{name:'Завершить ход'}).dblclick()
  await expect(page.getByText('Ход 2 / 24')).toBeVisible()
  await expect(bar).toHaveAttribute('aria-valuenow','21')
  await expect(page.locator('.economy-wallet strong')).toHaveText('56')

  await page.getByRole('button',{name:/Купить упряжку/}).click()
  await page.getByRole('button',{name:/Нанять эльфа/}).click()
  await page.getByRole('button',{name:/Нанять эльфа/}).click()
  await expect(page.getByText('Действия 0 / 3')).toBeVisible()
  await basic.fill('10')
  await openRegion(page,'Европа',2,'basic')
  await page.getByRole('button',{name:'Завершить ход'}).click()
  await expect(bar).toHaveAttribute('aria-valuenow','42')
})

test('часы блокируют правки на время анимации и применяют один план',async({page})=>{
  await openMenu(page)
  await beginShift(page)
  await page.getByRole('spinbutton',{name:'Дешевые',exact:true}).fill('8')
  await openRegion(page,'Азия',1,'basic')
  const clock=page.getByRole('button',{name:'Завершить ход'})
  await clock.click()
  await expect(clock).toBeDisabled()
  await expect(page.locator('.ops-grid')).toHaveAttribute('inert','')
  await expect(page.getByText('Ход 1 / 24')).toBeVisible()
  await expect(page.getByText('Ход 2 / 24')).toBeVisible({timeout:5000})
  await page.getByRole('button',{name:/^Азия,/}).click()
  await expect(page.getByRole('dialog',{name:'Азия'})).toContainText('ходов до прибытия 1')
})

test('рейтинговая смена публикует сумму счастья после 24 ходов',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await openMenu(page)
  await page.getByRole('textbox',{name:'Игровое имя'}).fill('Северный штурман')
  await beginShift(page)
  await page.getByRole('spinbutton',{name:'Дешевые',exact:true}).fill('8')
  await openRegion(page,'Европа',1,'basic')
  for(let turn=1;turn<=24;turn++) await page.getByRole('button',{name:'Завершить ход'}).click()
  await expect(page.getByRole('heading',{name:'Итоговый доклад'})).toBeVisible()
  await expect(page.locator('.report-hero')).toContainText('16,7')
  await page.getByRole('button',{name:'Опубликовать результат'}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Опубликовать',exact:true}).click()
  await expect(page.getByText('Результат опубликован.')).toBeVisible()
  await page.getByRole('button',{name:'Общий рейтинг'}).click()
  await expect(page.getByRole('row',{name:/Северный штурман/})).toContainText('270')
})

for (const ending of [
  {turn:18, time:'04:30', idleOpeningTurns:0, name:'Диспетчер рассвета', message:'Спасибо за эту ночь'},
  {turn:24, time:'06:00', idleOpeningTurns:5, name:'Диспетчер финиша', message:'Вы успели в самый последний момент'},
]) test('победа на '+ending.turn+'-м ходу открывает нужный финал, затем лидерборд',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await openMenu(page)
  await page.getByRole('textbox',{name:'Игровое имя'}).fill(ending.name)
  await beginShift(page)

  const {game:{orders}}=simulate({...quickEurope,idleOpeningTurns:ending.idleOpeningTurns})
  expect(orders).toHaveLength(ending.turn)
  const beforeVictory=createGame()
  for (const [index,order] of orders.entries()) {
    for (const purchase of order.purchases) expect(buy(beforeVictory,purchase)).toBeNull()
    expect(setPlan(beforeVictory,order.plan)).toBeNull()
    if (index<orders.length-1) expect(endTurn(beforeVictory)).toBeNull()
  }
  await page.evaluate(async ({game,modulePath})=>{
    const {useSession}=await import(modulePath)
    useSession.setState(({current}: {current:object})=>({current:{...current,game}}))
  },{game:beforeVictory,modulePath:'/src/services/session.ts'})
  await expect(page.getByText('Ход '+ending.turn+' / 24')).toBeVisible()
  await page.getByRole('button',{name:'Завершить ход'}).click()

  const finale=page.getByRole('dialog',{name:'Сообщение · Санта-Клаус'})
  await expect(finale).toContainText(ending.message)
  await finale.getByRole('button',{name:'К рейтингу'}).click()
  await expect(page.getByRole('heading',{name:'Рейтинг игроков'})).toBeVisible()
  const row=page.getByRole('row',{name:new RegExp(ending.name)})
  await expect(row).toHaveCount(0)
  await page.getByRole('button',{name:'Опубликовать результат'}).click()
  await expect(row).toContainText('100,0')
  await page.getByRole('button',{name:'Назад',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Все регионы заполнены'})).toBeVisible()
  await expect(page.getByText('Ход '+ending.turn+' из 24 · '+ending.time)).toBeVisible()
  await expect(finale).toHaveCount(0)
})

test('смена без соединения сохраняет локальный итог и прежние настройки',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('op2027.profile.v1',JSON.stringify({name:'Локальный диспетчер',settings:{master:.42,muted:true,motion:false},games:5,best:9999}))
  })
  await page.route('**/functions/v1/operation',route=>route.abort())
  await openMenu(page)
  await expect(page.getByRole('textbox',{name:'Игровое имя'})).toHaveValue('Локальный диспетчер')
  await beginShift(page)
  await expect(page.getByText(/Без публикации/)).toBeVisible()
  await page.getByRole('button',{name:'Настройки смены'}).click()
  const settings=page.getByRole('dialog',{name:'Настройки'})
  await expect(settings.getByRole('slider',{name:/Общая громкость/})).toHaveValue('42')
  await expect(settings.getByRole('checkbox',{name:'Отключить звук'})).toBeChecked()
  await settings.getByRole('button',{name:'Закрыть',exact:true}).click()
  for(let turn=1;turn<=24;turn++) await page.getByRole('button',{name:'Завершить ход'}).click()
  await expect(page.getByRole('heading',{name:'Итоговый доклад'})).toBeVisible()
  const card=page.waitForEvent('download')
  await page.getByRole('button',{name:'Скачать изображение'}).click()
  expect((await card).suggestedFilename()).toBe('north-pole-2027-report.png')
  await page.getByRole('button',{name:'Начать новую игру'}).click()
  await page.getByRole('button',{name:/Личная статистика/}).click()
  await expect(page.getByRole('row',{name:/Без публикации/})).toHaveCount(1)
  await expect(page.getByRole('row',{name:/Без публикации/})).toContainText('0,0')
})

test('настройки продолжают музыку карты',async({page})=>{
  await page.addInitScript(()=>{
    const items:string[]=[]
    const play=HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play=function(){items.push(this.src);return play.call(this)}
    Object.assign(window,{playedTracks:items})
  })
  await openMenu(page)
  await beginShift(page)
  const getTracks=()=>page.evaluate(()=>(window as Window&{playedTracks:string[]}).playedTracks)
  await expect.poll(async()=> (await getTracks()).some(value=>value.includes('strategic-silence'))).toBe(true)
  await page.getByRole('button',{name:'Настройки смены'}).click()
  const tracks=await getTracks()
  expect(tracks.at(-1)).toContain('strategic-silence')
  await page.getByRole('dialog',{name:'Настройки'}).getByRole('button',{name:'Закрыть',exact:true}).click()
  expect(await getTracks()).toEqual(tracks)
})
