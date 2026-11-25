import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { RULES, TOTAL_TURNS } from '../../supabase/functions/_shared/config.ts'
import { beginShift, finishGuideFixture, introduction, pages, readRadio } from './helpers.ts'

const endTurn = (page:Page) => page.getByRole('button',{name:'Завершить ход',exact:true})

async function finish(page:Page,remaining = TOTAL_TURNS) {
  for(let i=0;i<remaining;i++) {
    await endTurn(page).click()
    if (await page.locator('.blackout-scene').count()) await page.locator('.radio-dialog[open]').waitFor()
    await readRadio(page)
  }
}

test('полноэкранное меню занимает всю высоту и возвращается к прежнему размеру',async({page},testInfo)=>{
  await page.setViewportSize({width:1707,height:1067})
  await page.goto('/')
  const hero=page.locator('.hero')
  const original=await hero.evaluate(element=>element.clientHeight)
  await page.getByRole('button',{name:'На весь экран',exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>document.fullscreenElement===document.documentElement)).toBe(true)
  await expect.poll(()=>hero.evaluate(element=>element.clientHeight)).toBeGreaterThan(original+100)
  await expect.poll(()=>page.locator('.menu-footer').evaluate(element=>innerHeight-element.getBoundingClientRect().bottom)).toBeLessThanOrEqual(22)
  if(process.env.QA_SCREENSHOTS&&testInfo.project.name==='chromium') await page.screenshot({path:'.tools/menu-fullscreen.png',animations:'disabled'})
  await page.getByRole('button',{name:'Выйти из полноэкранного режима'}).click()
  await expect.poll(()=>page.evaluate(()=>document.fullscreenElement)).toBeNull()
  await expect.poll(()=>hero.evaluate(element=>element.clientHeight)).toBe(original)
})

test('игра открывается сразу и показывает вступление, Санта-Клауса и Гринча',async({page},testInfo)=>{
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Новогодний диспетчер',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'На весь экран'})).toBeVisible()
  await expect(page.getByRole('button',{name:'В рейтинг',exact:true})).toHaveCount(0)
  await expect(page.getByRole('checkbox',{name:'Подсказки в начале игры'})).toHaveCount(0)
  await page.getByRole('button',{name:'Начать смену',exact:true}).click()
  const welcome=page.getByRole('dialog',{name:'Добро пожаловать в Центральный командный пункт'})
  await expect(welcome).toContainText('1 января 2027 года. 00:00.')
  await expect(page.locator('.game-shell')).toBeVisible()
  const next=await welcome.getByRole('button',{name:'Далее'}).boundingBox()
  const container=await welcome.boundingBox()
  expect(container!.x+container!.width-next!.x-next!.width).toBeLessThan(24)
  await welcome.getByRole('button',{name:'Далее'}).click()
  const santa=page.getByRole('dialog',{name:'Сообщение · Санта-Клаус'})
  await expect(santa).toContainText('Шесть часов до рассвета.')
  await expect(santa).toHaveCSS('animation-name','radio-arrival')
  const size=await santa.evaluate(element=>[element.clientWidth,element.clientHeight])
  const portrait=await santa.locator('.radio-card-portrait').evaluate(element=>[element.clientWidth,element.clientHeight])
  await pages(page,2)
  await expect(santa).toContainText('Не подведите их.')
  expect(await santa.evaluate(element=>[element.clientWidth,element.clientHeight])).toEqual(size)
  expect(await santa.locator('.radio-card-portrait').evaluate(element=>[element.clientWidth,element.clientHeight])).toEqual(portrait)
  await expect(santa.getByRole('button',{name:'Закрыть'})).toHaveCount(0)
  await santa.getByRole('button',{name:'Далее'}).click()
  const grinch=page.getByRole('dialog',{name:'Сообщение · Гринч'})
  await expect(grinch).toHaveClass(/radio-intrusion/)
  await expect(grinch.locator('time')).toHaveText('00:00')
  if(process.env.QA_SCREENSHOTS&&testInfo.project.name==='chromium') await page.screenshot({path:'.tools/shift-grinch.png',animations:'disabled'})
  await pages(page,2)
  await expect(grinch).toContainText('С наступающим!')
  await grinch.getByRole('button',{name:'Далее'}).click()
  await expect(page.getByRole('dialog',{name:'Сообщение · Региональный координатор'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Скрыть подсказки'})).toHaveCount(0)
  await finishGuideFixture(page)
  await expect(page.getByLabel('Ход 1 из 24')).toBeVisible()
  await expect(page.locator('.mission-time strong')).toHaveText('00:00')
  await expect(page.locator('.timeline-hours')).toContainText('06:00')
})

test('донесение появляется внизу, смена ждёт прочтения, реплику можно открыть из журнала',async({page},testInfo)=>{
  await page.addInitScript(()=>{
    type GainPoint={value:number;time:number}
    type Clip={start:number;offset:number;length:number;ended:boolean;gainPoints:GainPoint[]}
    const playback=window as Window&{turnClip?:Clip}
    const levels=new WeakMap<AudioParam,GainPoint[]>()
    let gainPoints:GainPoint[]=[]
    const setValue=AudioParam.prototype.setValueAtTime
    AudioParam.prototype.setValueAtTime=function(value,time) {
      levels.set(this,[...(levels.get(this)??[]),{value,time}])
      return setValue.call(this,value,time)
    }
    const linearRamp=AudioParam.prototype.linearRampToValueAtTime
    AudioParam.prototype.linearRampToValueAtTime=function(value,time) {
      if (value===0) gainPoints=[...(levels.get(this)??[]),{value,time}]
      return linearRamp.call(this,value,time)
    }
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args:Parameters<typeof start>) {
      const [startTime,offset,length]=args
      if (startTime!==undefined&&offset!==undefined&&length!==undefined) {
        const clip:Clip={start:startTime,offset,length,ended:false,gainPoints}
        playback.turnClip=clip
        this.addEventListener('ended',()=>{clip.ended=true},{once:true})
      }
      return Reflect.apply(start,this,args)
    }
  })
  const currentClip=()=>page.evaluate(()=>(window as Window&{
    turnClip?:{start:number;offset:number;length:number;ended:boolean;gainPoints:{value:number;time:number}[]}
  }).turnClip)
  await page.goto('/')
  await beginShift(page)
  await expect(page.locator('.end-turn .turn-clock-dust')).toHaveCount(0)
  await endTurn(page).click()
  await expect(endTurn(page)).toBeDisabled()
  const hourHand=endTurn(page).locator('[data-hand=hour]')
  const minuteHand=endTurn(page).locator('[data-hand=minute]')
  await expect(hourHand).toHaveCSS('animation-duration','2s')
  await expect(minuteHand).toHaveCSS('animation-duration','2s')
  await expect(hourHand).toHaveCSS('--clock-sweep','360deg')
  await expect(minuteHand).toHaveCSS('--clock-sweep','1800deg')
  await expect(endTurn(page).locator('.turn-clock-dust i').first()).toHaveCSS('animation-name','turn-clock-spark')
  expect(await page.locator('.mission-time strong').innerText()).toBe('00:00')
  await expect.poll(currentClip).toMatchObject({offset:2,length:6,ended:false})
  const clip=(await currentClip())!
  expect(clip.gainPoints.map(({value,time})=>[value,Math.round((time-clip.start)*1000)])).toEqual([
    [.5,0],[.5,4000],[0,6000],
  ])
  const radio=page.getByRole('dialog',{name:'Сообщение · Рудольф'})
  await expect(radio).toBeVisible()
  await expect(radio).toContainText('Командующий флотом')
  await expect(radio.getByRole('button',{name:'Далее'})).toBeFocused()
  await expect(radio.locator('time')).toHaveText('00:15')
  await expect(page.locator('.end-turn .turn-clock-dust')).toHaveCount(0)
  await expect(radio.locator('.radio-portrait')).toHaveCSS('background-image',/character-portraits/)
  const panel=await radio.boundingBox()
  expect(page.viewportSize()!.height-panel!.y-panel!.height).toBeLessThan(22)
  if(process.env.QA_SCREENSHOTS&&testInfo.project.name==='chromium') await page.screenshot({path:'.tools/radio-desktop.png',animations:'disabled'})
  const first=await radio.locator('.radio-message').innerText()
  await radio.getByRole('button',{name:'Далее'}).click()
  await expect(radio.locator('.radio-message')).not.toHaveText(first)
  expect((await currentClip())!.ended).toBe(false)
  await expect(radio.getByRole('button',{name:'Закрыть'}).locator('svg')).toHaveCount(0)
  await radio.getByRole('button',{name:'Закрыть'}).click()
  await expect(page.locator('.mission-time strong')).toHaveText('00:15')
  await page.locator('.journal-row').filter({hasText:'Рудольф'}).first().click()
  await expect(radio.locator('.radio-message')).toHaveText(first)
})

test('в очереди оперативных донесений «Закрыть» появляется только у последнего',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await beginShift(page)
  await page.evaluate(async ({sessionModule,engineModule})=>{
    const {useSession}=await import(sessionModule)
    const {raiseIncident}=await import(engineModule)
    const {game}=useSession.getState().current
    raiseIncident(game,'storm','eu')
    raiseIncident(game,'lists','af')
  },{sessionModule:'/src/services/session.ts',engineModule:'/supabase/functions/_shared/engine.ts'})
  await endTurn(page).click()
  const weather=page.getByRole('dialog',{name:'Сообщение · Главный метеоролог'})
  await expect(weather).toBeVisible()
  await expect(weather.getByRole('button',{name:'Закрыть'})).toHaveCount(0)
  await readRadio(weather)
  const grinch=page.getByRole('dialog',{name:'Сообщение · Гринч'})
  await expect(grinch).toBeVisible()
  while (await grinch.getByRole('button',{name:'Далее'}).isVisible()) await grinch.getByRole('button',{name:'Далее'}).click()
  await expect(grinch.getByRole('button',{name:'Закрыть'})).toBeVisible()
  await grinch.getByRole('button',{name:'Закрыть'}).click()
  await expect(page.locator('.radio-dialog')).toHaveCount(0)
})

test('при катастрофе звучит последняя реплика, затем открывается итоговый доклад',async({page},testInfo)=>{
  await page.goto('/')
  await page.clock.install()
  await beginShift(page)
  await page.evaluate(async ({moduleUrl,lastTurn})=>{
    const {useSession}=await import(moduleUrl)
    const {game}=useSession.getState().current
    game.second=lastTurn
    game.nextIncident=Infinity
  },{moduleUrl:'/src/services/session.ts',lastTurn:RULES.duration-RULES.turnMinutes})
  await endTurn(page).click()
  await expect(page.getByText('ПОТЕРЯ СВЯЗИ',{exact:true})).toBeVisible()
  await page.clock.fastForward(2700)
  const radio=page.getByRole('dialog',{name:'Сообщение · Санта-Клаус'})
  await expect(radio).toContainText('Год без чуда')
  await expect(radio).toContainText(/никогда не думал, что услышу эту тишину/)
  if(process.env.QA_SCREENSHOTS&&testInfo.project.name==='chromium') await page.screenshot({path:'.tools/blackout.png',animations:'disabled'})
  await page.clock.fastForward(3800)
  await expect(radio).toBeVisible()
  await radio.getByRole('button',{name:'Закрыть'}).click()
  await expect(page.getByRole('heading',{name:'Итоговый доклад'})).toBeVisible()
  await expect(page.getByRole('heading',{name:'Год без чуда'})).toBeVisible()
})

async function completeGuide(page:Page,fixture:{mobile?:boolean;screenshot?:boolean}={}) {
  await page.goto('/')
  await introduction(page)
  const radio=page.locator('.radio-dialog')
  const close=()=>radio.getByRole('button',{name:'Закрыть',exact:true}).click()
  await pages(page,3)
  await expect(page.locator('.guide-spotlight rect')).toHaveCount(1)
  await expect(radio).toContainText('15-минутные промежутки')
  await pages(page,2)
  await expect(page.locator('.map-node.risk')).toHaveCount(1)
  await expect(page.locator('.map-node.risk')).toHaveAttribute('aria-label',/^Европа,/)
  await pages(page,2)
  await expect(radio.getByRole('button',{name:'Закрыть'})).toHaveCount(0)
  if (fixture.mobile) await page.getByRole('button',{name:'Европа',exact:true}).click()
  else await page.getByRole('button',{name:/^Европа,/}).click()
  await expect(radio).toContainText('Похоже, у нас есть свободный экипаж')
  await expect(page.locator('[data-guide-target="transfer-block"]')).not.toContainText('Куда')
  await expect(page.locator('[data-guide-target="transfer-block"]')).not.toContainText('Вернуть на базу')
  await pages(page,1)
  if(fixture.screenshot) await page.screenshot({path:'.tools/shift-transfer.png',animations:'disabled'})
  await page.getByRole('button',{name:'Перевести сюда'}).click()
  await expect(page.getByRole('status')).toHaveText('Действия 2 / 3')
  await expect(radio).toContainText('Ну, вроде бы все готово. Можно завершить ход. Часы сдвинутся на 15 минут.')
  await endTurn(page).click()
  await expect(radio).toContainText('Региональный инженер')
  await pages(page,2)
  await page.getByRole('button',{name:/^Эльфы/}).click()
  await expect(radio).toContainText('Нажми «Перераспределить эльфов».')
  await page.getByRole('button',{name:/Перераспределить эльфов/}).click()
  await pages(page,5)
  await page.getByRole('button',{name:/^Магия/}).click()
  await pages(page,1)
  await expect(page.locator('.guide-spotlight rect')).toHaveCount(2)
  await page.getByLabel('Регион',{exact:true}).selectOption('af')
  await page.getByRole('button',{name:/Ускорить доставку/}).click()
  await expect(page.getByRole('status')).toHaveText('Действия 0 / 3')
  await pages(page,1);await endTurn(page).click()
  await expect(radio).toContainText('Посадочная площадка в регионе Океания недоступна.')
  await pages(page,2)
  await expect(radio).toHaveClass(/radio-intrusion/)
  await pages(page,2)
  await expect(radio.getByRole('button',{name:'Закрыть'})).toHaveCount(0)
  await page.getByRole('button',{name:/Запросить диспетчера/}).click()
  await expect(radio).toContainText('с Океанией разобрались')
  await pages(page,1);await close()
  await expect(page.locator('.guide-spotlight')).toHaveCount(0)
  await expect(page.locator('.mission-time strong')).toHaveText('00:30')
  await expect(page.getByRole('status')).toHaveText('Действия 2 / 3')
  await expect(page.getByRole('button',{name:/^Бюджет/})).toContainText('97 700')
  await expect(page.getByRole('button',{name:/^Магия/})).toContainText('85 / 100')
}

test('персонажи проводят весь инструктаж с настоящими действиями в рейтинговой смене',async({page},testInfo)=>{
  await completeGuide(page,{screenshot:!!process.env.QA_SCREENSHOTS&&testInfo.project.name==='chromium'})
})

test('весь инструктаж доступен на узком экране, включая выбор региона и ответ на донесение',async({page})=>{
  await page.setViewportSize({width:393,height:720})
  await completeGuide(page,{mobile:true})
})

test('время ждёт игрока, лимит действий обновляется, смена без базы завершается отчётом',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await page.clock.install()
  await page.route('**/functions/v1/operation',route=>route.abort())
  await beginShift(page)
  await expect(page.getByRole('heading',{name:'Глобальная система наблюдения'})).toBeVisible()
  await page.clock.fastForward(600000)
  await expect(page.getByLabel('Ход 1 из 24')).toBeVisible()
  await expect(page.locator('.mission-time strong')).toHaveText('00:00')
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow','0')
  await page.getByRole('button',{name:/^Магия/}).click()
  await page.getByRole('button',{name:/Ускорить доставку/}).click()
  await expect(page.getByRole('button',{name:/Экстренная доставка/})).toBeDisabled()
  await page.getByRole('button',{name:'Закрыть'}).click()
  await expect(page.getByRole('status')).toHaveText('Действия 1 / 3')
  await endTurn(page).click()
  await readRadio(page)
  await expect(page.getByLabel('Ход 2 из 24')).toBeVisible()
  await expect(page.locator('.mission-time strong')).toHaveText('00:15')
  await expect(page.getByRole('status')).toHaveText('Действия 3 / 3')
  await finish(page,TOTAL_TURNS-1)
  await expect(page.getByRole('heading',{name:'Итоговый доклад'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Опубликовать результат'})).toHaveCount(0)
  await expect(page.getByText(/Смена завершена.*06:00/)).toBeVisible()
  await expect(page.locator('.report-hero')).toHaveCSS('opacity','1')
  await expect(page.getByRole('img',{name:'График · Доставка'})).toBeVisible()
  const download=page.waitForEvent('download')
  await page.getByRole('button',{name:'Скачать изображение'}).click()
  expect((await download).suggestedFilename()).toBe('north-pole-2027-report.png')
  await page.getByRole('button',{name:'Начать новую игру'}).click()
  await page.getByRole('button',{name:/Личная статистика/}).click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.getByRole('button',{name:'Очистить статистику'}).click()
  await page.getByRole('button',{name:'Отмена'}).click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.getByRole('button',{name:'Назад'}).click()
  await beginShift(page)
  await page.getByRole('button',{name:'Перезапуск'}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Перезапустить'}).click()
  await expect(page.getByRole('dialog',{name:'Добро пожаловать в Центральный командный пункт'})).toBeVisible()
})

test('рейтинговая смена, явная публикация и повторная загрузка таблицы',async({page,browser})=>{
  test.slow()
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await page.getByLabel('Игровое имя').fill('Снежный дозор')
  const started=page.waitForResponse(res=>res.url().endsWith('/functions/v1/operation')&&res.request().postDataJSON().kind==='start')
  await beginShift(page)
  expect((await started).ok()).toBe(true)
  await expect(page.getByText('Рейтинговая смена',{exact:true})).toBeVisible()
  await finish(page)
  const points = await page.locator('.report-hero .points strong').innerText()
  await page.getByRole('button',{name:'Опубликовать результат'}).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button',{name:'Опубликовать',exact:true}).click()
  await expect(page.getByText('Результат опубликован.')).toBeVisible()
  await page.getByRole('button',{name:'Общий рейтинг'}).click()
  await page.getByLabel('Поиск по имени').fill('Снежный')
  await expect(page.getByText('Снежный дозор')).toBeVisible()
  await expect(page.getByText('Вы',{exact:true})).toBeVisible()
  await expect(page.getByRole('row').filter({hasText:'Снежный дозор'}).locator('td').nth(2)).toHaveText(points)
  const second=await browser.newContext()
  try {
    const other=await second.newPage()
    await other.goto('http://127.0.0.1:4175')
    await other.getByRole('button',{name:/Рейтинг игроков/}).click()
    await expect(other.getByText('Снежный дозор')).toBeVisible()
    await expect(other.getByText('Вы',{exact:true})).toHaveCount(0)
  } finally {await second.close()}
})

test('сбой сети, повреждённое хранилище, звук и обнаружение перезагрузки',async({page})=>{
  await page.addInitScript(()=>{if(!sessionStorage.getItem('test-seeded')){localStorage.setItem('op2027.profile.v1','{');sessionStorage.setItem('test-seeded','1')}})
  await page.goto('/')
  await page.getByRole('button',{name:/Настройки/}).click()
  await expect(page.getByRole('heading',{name:'Настройки'})).toBeVisible()
  await page.getByRole('checkbox',{name:'Отключить звук'}).check()
  await page.reload()
  await expect(page.getByRole('button',{name:'Включить звук'})).toBeVisible()
  await page.route('**/functions/v1/operation',route=>route.abort())
  await page.getByRole('button',{name:/Рейтинг игроков/}).click()
  await expect(page.getByRole('alert')).toContainText('Нет связи с рейтингом')
  await page.getByRole('button',{name:'Назад'}).click()
  await beginShift(page)
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('смена прервана перезагрузкой')
  await expect(page.getByRole('button',{name:'Начать смену'})).toBeEnabled()
})

test('музыка следует за экраном и продолжается в настройках',async({page})=>{
  test.slow()
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.addInitScript(()=>{
    const audio=window as Window&{testNotes?:number;testRecordings?:{element:HTMLMediaElement;gain:AudioParam}[]}
    audio.testNotes=0
    audio.testRecordings=[]
    const mediaElements=new WeakMap<AudioNode,HTMLMediaElement>()
    const mediaSource=AudioContext.prototype.createMediaElementSource
    AudioContext.prototype.createMediaElementSource=function(element:HTMLMediaElement) {
      const node=mediaSource.call(this,element)
      mediaElements.set(node,element)
      return node
    }
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(this:AudioNode,destination:AudioNode|AudioParam,...indices:number[]) {
      const element=mediaElements.get(this)
      if(element && destination instanceof GainNode) audio.testRecordings?.push({element,gain:destination.gain})
      return Reflect.apply(connect,this,[destination,...indices])
    }
    const start=OscillatorNode.prototype.start
    OscillatorNode.prototype.start=function(when?:number) {
      audio.testNotes=(audio.testNotes??0)+1
      return start.call(this,when)
    }
  })
  const notes=()=>page.evaluate(()=>(window as Window&{testNotes?:number}).testNotes??0)
  const recording=(name:string)=>page.evaluate(name=>{
    const audio=window as Window&{testRecordings?:{element:HTMLMediaElement;gain:AudioParam}[]}
    const player=audio.testRecordings?.find(({element})=>element.src.includes(name))
    return player && {paused:player.element.paused,loop:player.element.loop,time:player.element.currentTime,level:player.gain.value}
  },name)
  const menu=()=>recording('global-map-christmas')
  const map=()=>recording('strategic-silence')
  const victory=()=>recording('sleigh-bells-and-fireflies')
  const defeat=()=>recording('the-final-bell')
  await page.goto('/')
  expect(await notes()).toBe(0)
  expect(await menu()).toBeUndefined()
  await page.getByLabel('Игровое имя').click()
  await expect.poll(menu).toEqual(expect.objectContaining({paused:false,loop:true}))
  await expect.poll(async()=>(await menu())?.time??0).toBeGreaterThan(0)
  for(const title of ['Настройки','Рейтинг игроков','Личная статистика','Об игре']) {
    const start=(await menu())!.time
    await page.getByRole('button',{name:new RegExp('^'+title)}).click()
    await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible()
    await expect.poll(async()=>(await menu())?.time??0).toBeGreaterThan(start+1)
    await expect.poll(async()=>(await menu())?.paused).toBe(false)
    await page.getByRole('button',{name:'Назад'}).click()
  }
  await beginShift(page)
  await expect.poll(async()=>(await menu())?.paused).toBe(true)
  await expect.poll(map).toEqual(expect.objectContaining({paused:false,loop:true}))
  await expect.poll(async()=>(await map())?.level??0).toBeCloseTo(.30,2)
  const mapTime=(await map())!.time
  await page.getByRole('button',{name:'Настройки смены'}).click()
  const settings=page.getByRole('dialog',{name:'Настройки'})
  await expect(settings).toBeVisible()
  await expect.poll(async()=>(await map())?.time??0).toBeGreaterThan(mapTime+1)
  await expect.poll(async()=>(await menu())?.paused).toBe(true)
  await settings.getByRole('button',{name:'Закрыть'}).click()
  await finish(page,20)
  await expect(page.locator('.mission-time strong')).toHaveText('05:00')
  await expect.poll(async()=>(await map())?.time??0).toBeGreaterThan(mapTime)
  await finish(page,TOTAL_TURNS-20)
  await expect(page.getByRole('heading',{name:'Итоговый доклад'})).toBeVisible()
  await expect.poll(async()=>(await map())?.paused).toBe(true)
  await expect(page.getByText('ИТОГ СМЕНЫ',{exact:true})).toBeVisible()
  expect(await victory()).toBeUndefined()
  await expect.poll(defeat).toEqual(expect.objectContaining({paused:false,loop:true}))
  await expect.poll(async()=>(await defeat())?.time??0).toBeGreaterThan(0)
  await page.getByRole('button',{name:'Общий рейтинг'}).click()
  await expect.poll(async()=>(await defeat())?.paused).toBe(true)
  await expect.poll(async()=>(await menu())?.paused).toBe(false)
  await page.getByRole('button',{name:'Назад'}).click()
  await expect(page.getByText('ИТОГ СМЕНЫ',{exact:true})).toBeVisible()
  await expect.poll(async()=>(await defeat())?.paused).toBe(false)
  await expect.poll(async()=>(await menu())?.paused).toBe(true)

  await page.getByRole('button',{name:'Начать новую игру'}).click()
  await beginShift(page)
  // Set up a successful final turn to exercise the real report transition.
  await page.evaluate(async ({moduleUrl,lastTurn})=>{
    const {useSession}=await import(moduleUrl)
    const {game}=useSession.getState().current
    game.second=lastTurn
    game.nextIncident=Infinity
    for (const region of game.regions) region.delivered=region.orders
  },{moduleUrl:'/src/services/session.ts',lastTurn:RULES.duration-RULES.turnMinutes})
  await endTurn(page).click()
  await readRadio(page)
  await expect(page.getByText('ЦЕЛЬ ДОСТИГНУТА',{exact:true})).toBeVisible()
  await expect(page.getByRole('heading',{name:'Новогоднее чудо'})).toBeVisible()
  await expect(page.locator('.ending-map .map-city-lights circle[data-lit=yes]')).toHaveCount(48)
  await expect.poll(victory).toEqual(expect.objectContaining({paused:false,loop:true}))
  await expect.poll(async()=>(await victory())?.time??0).toBeGreaterThan(0)
  await page.getByRole('button',{name:'В главное меню'}).click()
  await expect.poll(async()=>(await victory())?.paused).toBe(true)
})
