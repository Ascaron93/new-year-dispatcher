import { expect, test } from '@playwright/test'

test('игра на экране шириной 393 пикселя без горизонтальной прокрутки',async({page},testInfo)=>{
  await page.setViewportSize({width:393,height:851})
  await page.goto('/')
  await expect(page.getByRole('heading',{name:/Новогодний диспетчер/})).toBeVisible()
  if(process.env.QA_SCREENSHOTS&&testInfo.project.name==='mobile') await page.screenshot({path:'.tools/mobile.png',animations:'disabled',fullPage:true})
  await page.getByRole('button',{name:'Начать операцию'}).click()
  await expect(page.getByRole('heading',{name:'Карта операции'})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(393)
  await page.getByRole('button',{name:'Океания',exact:true}).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button',{name:'Закрыть'}).click()
  await page.getByRole('button',{name:/К инцидентам/}).click()
  await expect(page.getByRole('heading',{name:'Инциденты'})).toBeVisible()
  await expect(page.getByRole('region',{name:'Входящие инциденты'})).toBeFocused()
  await page.evaluate(()=>window.scrollTo(0,0))
  if(process.env.QA_SCREENSHOTS&&testInfo.project.name==='mobile') await page.screenshot({path:'.tools/mobile-game.png',animations:'disabled',fullPage:true})
})
