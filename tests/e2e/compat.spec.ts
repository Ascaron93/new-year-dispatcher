import { expect, test } from '@playwright/test'
import { beginShift, launchGame } from './helpers.ts'

test('меню и диспетчерская при 1280 × 720',async({page},testInfo)=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.setViewportSize({width:1280,height:720})
  await page.goto('/')
  const launchDialog=page.getByRole('dialog',{name:'Запуск игры'})
  await expect(launchDialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(launchDialog).toBeVisible()
  await launchDialog.getByRole('button',{name:'Запустить',exact:true}).press('Enter')
  await expect(launchDialog).toHaveCount(0)
  await expect(page.getByRole('heading',{name:/Новогодний диспетчер/})).toBeVisible()
  await page.evaluate(()=>document.fonts.ready)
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

test('музыка запускается после временной блокировки без переключения звука',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('op2027.profile.v1',JSON.stringify({settings:{effects:0}}))
    let output:AnalyserNode|undefined
    const context=(window.AudioContext??(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext)?.prototype
    if (!context) return
    const createCompressor=context.createDynamicsCompressor
    context.createDynamicsCompressor=function() {
      const compressor=createCompressor.call(this)
      output=this.createAnalyser()
      compressor.connect(output)
      return compressor
    }
    const play=HTMLMediaElement.prototype.play
    let playing=false
    let attempts=0
    HTMLMediaElement.prototype.play=function() {
      if (this.src.includes('global-map-christmas')) {
        if (++attempts===1) return Promise.reject(new DOMException('Playback requires another gesture','NotAllowedError'))
        this.addEventListener('playing',()=>{playing=true},{once:true})
      }
      return play.call(this)
    }
    Object.assign(window,{menuPlayback:()=>{
      const samples=new Float32Array(output?.fftSize??0)
      output?.getFloatTimeDomainData(samples)
      return {attempts,audible:playing && samples.some(value=>Math.abs(value)>.0005)}
    }})
  })
  const menuPlayback=()=>page.evaluate(()=>(window as Window&{menuPlayback:()=>{attempts:number;audible:boolean}}).menuPlayback())

  await page.goto('/')
  const supportsAudio=await page.evaluate(()=>Boolean(window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext))
  test.skip(!supportsAudio,'В этой сборке браузера нет Web Audio')
  await expect.poll(menuPlayback).toEqual({attempts:0,audible:false})
  await launchGame(page)
  await expect.poll(menuPlayback).toEqual({attempts:1,audible:false})
  await page.getByRole('button',{name:'Об игре'}).click()
  await expect.poll(menuPlayback).toEqual({attempts:2,audible:true})
})
