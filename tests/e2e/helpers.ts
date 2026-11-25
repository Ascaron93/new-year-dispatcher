import type { Page } from '@playwright/test'

export async function beginShift(page:Page) {
  await page.getByRole('button',{name:'Начать смену',exact:true}).click()
  await page.getByRole('button',{name:'Пропустить брифинг'}).click()
}

export async function readRadio(page:Page) {
  const radio=page.locator('.radio-dialog[open]')
  while (await radio.count()) {
    const next=radio.getByRole('button',{name:'Далее',exact:true})
    if (await next.isVisible()) await next.click()
    else await radio.getByRole('button',{name:'Закрыть',exact:true}).click()
  }
}
