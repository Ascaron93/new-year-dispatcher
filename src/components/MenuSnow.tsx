import { useEffect, useRef } from 'react'

type Flake = {
  x:number
  y:number
  radius:number
  speed:number
  sway:number
  phase:number
  opacity:number
}

function makeFlake(width:number,height?:number):Flake {
  const depth = Math.random() ** 1.5
  const radius = .55 + depth * 1.1
  return {
    x:Math.random() * width,
    y:height===undefined ? -radius : Math.random() * height,
    radius,
    speed:9 + depth * 29 + Math.random() * 6,
    sway:2 + Math.random() * 8,
    phase:Math.random() * Math.PI * 2,
    opacity:.16 + depth * .27 + Math.random() * .08,
  }
}

export function MenuSnow() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(()=>{
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const flakes:Flake[] = []
    let width = 0
    let height = 0
    let frame = 0
    let lastFrame:number|undefined

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const {width:nextWidth,height:nextHeight} = bounds
      if (!nextWidth || !nextHeight) return
      for (const flake of flakes) {
        flake.x *= nextWidth / width
        flake.y *= nextHeight / height
      }
      width = nextWidth
      height = nextHeight
      const scale = Math.min(window.devicePixelRatio || 1,2)
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
      context.setTransform(scale,0,0,scale,0,0)
      context.fillStyle = '#e4f7fb'

      const count = Math.max(24,Math.min(170,Math.round(width * height / 5900)))
      flakes.splice(count)
      while (flakes.length<count) flakes.push(makeFlake(width,height))
    }

    const draw = (now:number) => {
      const elapsed = lastFrame===undefined ? 0 : Math.min((now-lastFrame)/1000,.05)
      lastFrame = now
      const wind = 2 + Math.sin(now/4400) * 4
      context.clearRect(0,0,width,height)

      for (const flake of flakes) {
        flake.phase += elapsed * (.4 + flake.radius * .3)
        flake.x += elapsed * (wind + Math.sin(flake.phase) * flake.sway)
        flake.y += elapsed * flake.speed
        if (flake.y>height+flake.radius) Object.assign(flake,makeFlake(width))
        if (flake.x < -flake.radius) flake.x += width + 2 * flake.radius
        if (flake.x > width + flake.radius) flake.x -= width + 2 * flake.radius
        const fade = Math.max(0,Math.min(1,flake.y/22,(height-flake.y)/22))
        context.globalAlpha = flake.opacity * fade
        context.beginPath()
        context.arc(flake.x,flake.y,flake.radius,0,Math.PI * 2)
        context.fill()
      }
      frame = requestAnimationFrame(draw)
    }

    function updateVisibility() {
      cancelAnimationFrame(frame)
      lastFrame = undefined
      if (!document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(draw)
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    updateVisibility()
    document.addEventListener('visibilitychange',updateVisibility)
    reducedMotion.addEventListener('change',updateVisibility)
    return ()=>{
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange',updateVisibility)
      reducedMotion.removeEventListener('change',updateVisibility)
    }
  },[])

  return <canvas ref={ref} className="snow" aria-hidden="true"/>
}
