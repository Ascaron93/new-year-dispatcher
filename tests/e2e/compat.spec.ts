import { expect, test } from '@playwright/test'
import { beginShift } from './helpers.ts'

test('меню и диспетчерская при 1280 × 720',async({page},testInfo)=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.setViewportSize({width:1280,height:720})
  await page.goto('/')
  await expect(page.getByRole('heading',{name:/Новогодний диспетчер/})).toBeVisible()
  await page.evaluate(()=>document.fonts.ready)
  await page.getByRole('checkbox',{name:'Подсказки в начале игры'}).uncheck()
  if(process.env.QA_SCREENSHOTS&&testInfo.project.name==='chromium') await page.screenshot({path:'.tools/menu.png',animations:'disabled'})
  await beginShift(page)
  await expect(page.getByRole('heading',{name:'Глобальная система наблюдения'})).toBeVisible()
  await expect(page.getByRole('heading',{name:'Ресурсы'})).toBeVisible()
  await expect(page.getByRole('heading',{name:'Оперативные донесения'})).toBeVisible()
  await expect(page.getByRole('progressbar').locator('i')).toHaveAttribute('style',/width: [\d.]+%;/)
  await expect(page.getByRole('heading',{name:'Командная сеть связи'})).toBeInViewport()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280)
  if(process.env.QA_SCREENSHOTS&&testInfo.project.name==='chromium') await page.screenshot({path:'.tools/game.png',animations:'disabled'})
  await page.getByRole('button',{name:/^Европа,/}).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button',{name:'Закрыть'}).click()
  expect(errors).toEqual([])
})
