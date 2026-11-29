import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

export async function launchGame(page:Page) {
  await page.getByRole('dialog',{name:'Запуск игры'}).getByRole('button',{name:'Запустить',exact:true}).click()
}

export async function openMenu(page:Page) {
  await page.goto('/')
  await launchGame(page)
}

export async function beginShift(page:Page) {
  await page.getByRole('button',{name:'Начать смену',exact:true}).click()
  await page.getByRole('dialog',{name:'Добро пожаловать в Центральный командный пункт'}).getByRole('button',{name:'Далее'}).click()
  const radio = page.locator('.radio-dialog')
  for (let index=0; index<7; index++) await radio.getByRole('button',{name:'Далее',exact:true}).click()
  await radio.getByRole('button',{name:'Закрыть',exact:true}).click()
  await expect(radio).toHaveCount(0)
}

export async function openRegion(page:Page, region:string, target:number, gift:'basic'|'quality') {
  await page.getByRole('button',{name:new RegExp('^'+region+',')}).click()
  const dialog = page.getByRole('dialog',{name:region,exact:true})
  await dialog.getByLabel('Цель упряжек').selectOption(String(target))
  await dialog.getByLabel('Груз новых рейсов').selectOption(gift)
  await dialog.getByRole('button',{name:'Закрыть',exact:true}).click()
}
