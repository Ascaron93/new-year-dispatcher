import { Banknote, Box, CloudSnow, Earth, Headset, Plane, Radar, ScanLine, Shield, Snowflake, Sparkle, Theater, UsersRound, Wrench } from 'lucide-react'
import type { Speaker } from './world.config.ts'

export const portraitSheet = {width:1536,height:1024} as const

export const portraits = {
  santa:[41,50,338,336],
  rudolph:[417,50,334,337],
  engineer:[788,50,337,337],
  weather:[1162,50,339,336],
  keeper:[41,520,338,338],
  production:[417,520,335,338],
  grinch:[786,520,339,338],
  regional:[1162,520,340,339],
} as Partial<Record<Speaker,readonly [x:number,y:number,width:number,height:number]>>

export const speakerIcons = {
  santa:Snowflake, rudolph:Plane, engineer:Wrench, weather:CloudSnow,
  keeper:Sparkle, production:Box, grinch:Theater, regional:Earth,
  analyst:Radar, quality:ScanLine, finance:Banknote, security:Shield, reserve:UsersRound, command:Headset,
} satisfies Record<Speaker,typeof Snowflake>
