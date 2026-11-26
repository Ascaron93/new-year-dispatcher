import type { Locator, Page } from '@playwright/test'

export async function launchGame(page:Page) {
  await page.getByRole('dialog',{name:'Запуск игры'}).getByRole('button',{name:'Запустить',exact:true}).click()
}

export async function openMenu(page:Page,url='/') {
  await page.goto(url)
  await launchGame(page)
}

export async function beginShift(page:Page) {
  await introduction(page)
  await finishGuideFixture(page)
}

// Tests focused on the open board need a fresh, zero-turn session after orientation.
export async function finishGuideFixture(page:Page) {
  await page.evaluate(async moduleUrl=>{
    const {useSession}=await import(moduleUrl)
    useSession.getState().endGuide()
  },'/src/services/session.ts')
}

export async function openShift(page:Page) {
  await page.getByRole('button',{name:'Начать смену',exact:true}).click()
  await page.getByRole('dialog',{name:'Добро пожаловать в Центральный командный пункт'}).getByRole('button',{name:'Далее'}).click()
}

export async function readRadio(page:Page|Locator) {
  const radio='goto' in page?page.locator('.radio-dialog[open]'):page
  if(!('goto' in page)) await radio.waitFor()
  while (await radio.count()) {
    const next=radio.getByRole('button',{name:'Далее',exact:true})
    if (await next.isVisible()) await next.click()
    else await radio.getByRole('button',{name:'Закрыть',exact:true}).click()
  }
}

export async function introduction(page:Page) {
  await openShift(page)
  await readRadio(page.getByRole('dialog',{name:'Сообщение · Санта-Клаус'}))
  await readRadio(page.getByRole('dialog',{name:'Сообщение · Гринч'}))
}

export async function pages(page:Page,count:number) {
  for(let i=0;i<count;i++) await page.locator('.radio-dialog').getByRole('button',{name:'Далее',exact:true}).click()
}
