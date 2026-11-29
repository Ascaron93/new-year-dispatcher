import { expect, test } from '@playwright/test'
import { beginShift, openMenu } from './helpers.ts'

test('игра на экране шириной 393 пикселя без горизонтальной прокрутки',async({page},testInfo)=>{
  await page.setViewportSize({width:393,height:851})
  await openMenu(page)
  await expect(page.getByRole('heading',{name:/Новогодний диспетчер/})).toBeVisible()
  if(process.env.QA_SCREENSHOTS&&testInfo.project.name==='mobile') await page.screenshot({path:'.tools/mobile.png',animations:'disabled',fullPage:true})
  await beginShift(page)
  await expect(page.getByRole('heading',{name:'Глобальная система наблюдения'})).toBeVisible()
  for (const width of [393,320]) {
    await page.setViewportSize({width,height:851})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.getByRole('button',{name:'Океания',exact:true}).click()
    const dialog=page.getByRole('dialog',{name:'Океания'})
    await dialog.getByLabel('Цель упряжек').selectOption('1')
    await expect(dialog.getByLabel('Груз новых рейсов')).toHaveValue('quality')
    expect(await dialog.evaluate(element=>element.scrollWidth)).toBeLessThanOrEqual(width)
    await dialog.getByRole('button',{name:'Закрыть',exact:true}).click()
  }
  if(process.env.QA_SCREENSHOTS&&testInfo.project.name==='mobile') await page.screenshot({path:'.tools/mobile-game.png',animations:'disabled',fullPage:true})
})
