import menuMusicUrl from '../assets/global-map-christmas.mp3?url'
import mapMusicUrl from '../assets/strategic-silence.mp3?url'
import victoryMusicUrl from '../assets/sleigh-bells-and-fireflies.mp3?url'
import defeatMusicUrl from '../assets/the-final-bell.mp3?url'
import turnClockUrl from '../assets/turn-clock.mp3?url'

export const recordings = {
  menu:{url:menuMusicUrl,level:1},
  map:{url:mapMusicUrl,level:.30},
  victory:{url:victoryMusicUrl,level:1},
  defeat:{url:defeatMusicUrl,level:1},
} as const
export type RecordingCue = keyof typeof recordings

export const soundDesign = {
  radio:[78,70],
  turnClock:{url:turnClockUrl,offset:2,duration:6,fade:2,level:.5},
} as const

export const recordingByCue = {
  menu:'menu', start:'map', peak:'map', final:'map', win:'victory', loss:'defeat',
} as const
