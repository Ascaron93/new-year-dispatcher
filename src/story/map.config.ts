import type { RegionId } from '../../supabase/functions/_shared/types.ts'

export const cityLights:Record<RegionId,readonly (readonly [number,number])[]> = {
  na:[[-123,49],[-122,38],[-118,34],[-104,40],[-98,20],[-88,42],[-80,26],[-74,41]],
  sa:[[-75,5],[-78,-1],[-77,-12],[-71,-33],[-58,-35],[-47,-16],[-46,-24],[-43,-23]],
  eu:[[-9,39],[-4,40],[0,51],[2,49],[12,42],[13,53],[23,38],[30,60]],
  af:[[-7,34],[3,37],[31,30],[-17,15],[3,6],[39,9],[37,-1],[18,-34]],
  as:[[44,33],[55,25],[67,25],[77,29],[88,23],[100,14],[116,40],[140,36]],
  oc:[[115,-32],[131,-12],[139,-35],[145,-38],[151,-34],[153,-27],[147,-9],[175,-37]],
}

export const mapEffects = {
  weather:['storm','airspace'],
  disrupted:['storm','airspace','navigation'],
  stormRadius:[42,68] as const,
  signalSpeed:[7,17] as const,
} as const
