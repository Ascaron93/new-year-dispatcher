import type { Page } from '@playwright/test'

export async function beginShift(page:Page) {
  await page.getByRole('button',{name:'Начать смену',exact:true}).click()
  await page.getByRole('button',{name:'Пропустить брифинг'}).click()
}
