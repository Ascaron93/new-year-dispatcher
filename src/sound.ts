import { useProfile } from './services/profile.ts'
import { recordingByCue, recordings, soundDesign } from './story/music.config.ts'
import type { RecordingCue } from './story/music.config.ts'

type Instrument = 'piano' | 'bell' | 'strings' | 'bass' | 'drum'
const pieces = {
  menu:{tempo:72, roots:[50,46,53,48], tune:[14,9,-1,7,12,-1,9,5], drum:false},
  start:{tempo:96,roots:[50,53,48,55],tune:[12,7,9,-1,14,12,7,-1],drum:false},
  peak:{tempo:116,roots:[50,46,43,45],tune:[0,-1,7,10,12,7,3,7],drum:true},
  final:{tempo:132,roots:[50,46,43,45],tune:[12,7,12,15,14,7,17,19],drum:true},
  win:{tempo:90,roots:[53,55,58,48],tune:[12,16,19,-1,21,19,16,12],drum:false},
  loss:{tempo:60,roots:[50,46,48,45],tune:[12,-1,10,-1,7,5,-1,3],drum:false},
} as const
type Cue = keyof typeof pieces
type Recording = {audio:HTMLAudioElement;gain:GainNode;pauseTimer?:number}
const effects = {
  click:[65],message:[72,76],incident:[64,60],critical:[53,54,53],resolve:[64,69,76],error:[56,51],
  move:[62,66,69],delivery:[67,71,74,79],magic:[74,81,86,88],countdown:[76],midnight:[67,72,76,79,84],
  victory:[60,64,67,72,76],failure:[60,57,55,48],radio:soundDesign.radio,
} as const

let context: AudioContext | undefined
let master: GainNode | undefined
let music: GainNode | undefined
let fx: GainNode | undefined
let track: { gain: GainNode; cue: Cue; step: number; next: number } | undefined
const players: Partial<Record<RecordingCue,Recording>> = {}
const failedRecordings = new Set<RecordingCue>()
let desired: Cue = 'menu'
let interval: number | undefined
let activeNotes = 0
let previousEffect = 0
let musicSilence = false
let turnClockLoading: Promise<AudioBuffer|undefined> | undefined

function volumes() {
  if (!context || !master || !music || !fx) return
  const {settings} = useProfile.getState()
  master.gain.setTargetAtTime(settings.muted ? 0 : settings.master,context.currentTime,.07)
  music.gain.setTargetAtTime(musicSilence?0:settings.music,context.currentTime,.08)
  fx.gain.setTargetAtTime(settings.effects,context.currentTime,.06)
}
useProfile.subscribe((state,prev) => {if (state.settings !== prev.settings) volumes()})

export function setMusicSilence(silent:boolean) {
  if (musicSilence===silent) return
  musicSilence=silent
  volumes()
}

export function audioNeedsActivation() {
  const cue = recordingFor(desired)
  return context?.state !== 'running' || (!failedRecordings.has(cue) && players[cue]?.audio.paused !== false)
}

export function autoplayMusic() {
  const {settings} = useProfile.getState()
  if (!settings.muted && settings.master > 0 && settings.music > 0) void enableAudio()
}

export async function enableAudio() {
  try {
    if (!context) {
      const Ctx = window.AudioContext ?? (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext
      if (!Ctx) return false
      context = new Ctx()
      master = context.createGain()
      music = context.createGain()
      fx = context.createGain()
      const limiter = context.createDynamicsCompressor()
      music.connect(master);fx.connect(master);master.connect(limiter);limiter.connect(context.destination)
      volumes()
    }
    const resume = context.state !== 'running' ? context.resume() : undefined
    // Both playback APIs need to be started in the user's activation handler.
    const recording = recordingFor(desired)
    if (players[recording]?.audio.paused !== false) playRecording(recording)
    await resume
    if (interval === undefined) interval = window.setInterval(schedule,90)
    schedule()
    return true
  } catch {return false}
}

export function musicFor(cue: Cue) {
  if (cue === desired) return
  const previousRecording = recordingFor(desired)
  const nextRecording = recordingFor(cue)
  desired = cue
  if (previousRecording !== nextRecording) {
    if (previousRecording) fadeRecordingOut(previousRecording)
    if (nextRecording) playRecording(nextRecording)
  }
  if (nextRecording==='map' && context) void loadTurnClockSound(context)
  schedule()
}

function loadTurnClockSound(ctx:AudioContext) {
  turnClockLoading ??= fetch(soundDesign.turnClock.url)
    .then(response=>{
      if (!response.ok) throw new Error('Не удалось загрузить звук часов.')
      return response.arrayBuffer()
    })
    .then(data=>ctx.decodeAudioData(data))
    .catch(()=>{
      turnClockLoading=undefined
      return undefined
    })
  return turnClockLoading
}

export function playTurnClockSound() {
  const ctx=context
  const output=fx
  if (!ctx || !output || ctx.state!=='running' || useProfile.getState().settings.muted) return
  void loadTurnClockSound(ctx).then(buffer=>{
    if (!buffer || ctx.state!=='running' || useProfile.getState().settings.muted) return
    const {offset,duration,fade,level}=soundDesign.turnClock
    const length=Math.min(duration,buffer.duration-offset)
    if (length<=0) return
    const start=ctx.currentTime
    const end=start+length
    const source=ctx.createBufferSource()
    const gain=ctx.createGain()
    source.buffer=buffer
    source.connect(gain)
    gain.connect(output)
    gain.gain.setValueAtTime(level,start)
    gain.gain.setValueAtTime(level,Math.max(start,end-fade))
    gain.gain.linearRampToValueAtTime(0,end)
    source.onended=()=>{source.disconnect();gain.disconnect()}
    source.start(start,offset,length)
  })
}

export function prepareMapMusic() {
  // A ranked session opens asynchronously. Start muted during the submit gesture.
  playRecording('map',0)
  return ()=>{if(recordingFor(desired)!=='map') fadeRecordingOut('map')}
}

const recordingFor=(cue:Cue):RecordingCue=>recordingByCue[cue]

function playRecording(cue:RecordingCue,level:number=recordings[cue].level) {
  if (!context || !music) return
  let player = players[cue]
  if (!player) {
    const audio = new Audio()
    audio.preload = 'auto'
    audio.loop = true
    const gain = context.createGain()
    gain.gain.value = 0
    try {context.createMediaElementSource(audio).connect(gain)}
    catch {recordingFailed(cue);return}
    gain.connect(music)
    audio.addEventListener('error',()=>recordingFailed(cue))
    player = players[cue] = {audio,gain}
    audio.src = recordings[cue].url
  }
  const {audio,gain,pauseTimer} = player
  window.clearTimeout(pauseTimer)
  failedRecordings.delete(cue)
  if ((cue==='victory' || cue==='defeat') && audio.currentTime>0) audio.currentTime = 0
  gain.gain.setTargetAtTime(level,context.currentTime,.26)
  void audio.play().catch(error=>{
    // A browser gesture may unblock playback on the next interaction.
    if (error instanceof DOMException && (error.name==='AbortError' || error.name==='NotAllowedError')) return
    if (recordingFor(desired)===cue) recordingFailed(cue)
  })
}

function recordingFailed(cue:RecordingCue) {
  failedRecordings.add(cue)
  fadeRecordingOut(cue)
  schedule()
}

function fadeRecordingOut(cue:RecordingCue) {
  const player = players[cue]
  if (!context || !player) return
  window.clearTimeout(player.pauseTimer)
  player.gain.gain.setTargetAtTime(0,context.currentTime,.15)
  player.pauseTimer = window.setTimeout(()=>player.audio.pause(),850)
}

function note(output: GainNode, pitch: number, start: number, length: number, volume: number, instrument: Instrument) {
  if (!context || activeNotes >= 30) return
  const ctx = context
  const osc = ctx.createOscillator()
  const envelope = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  activeNotes++
  const hz = 440 * 2 ** ((pitch-69)/12)
  osc.type = instrument === 'strings' || instrument === 'piano' ? 'triangle' : 'sine'
  osc.frequency.setValueAtTime(hz,start)
  if (instrument === 'drum') osc.frequency.exponentialRampToValueAtTime(42,start+.12)
  filter.type = 'lowpass'
  filter.frequency.value = instrument === 'strings' ? 880 : instrument === 'bass' ? 300 : 5300
  envelope.gain.setValueAtTime(.0001,start)
  envelope.gain.exponentialRampToValueAtTime(volume,start+(instrument==='strings'?.21:.015))
  envelope.gain.exponentialRampToValueAtTime(.0001,start+length)
  osc.connect(filter);filter.connect(envelope);envelope.connect(output)
  osc.start(start);osc.stop(start+length+.03)
  osc.onended = () => {osc.disconnect();filter.disconnect();envelope.disconnect();activeNotes--}
}

function retireSynth(now:number) {
  if (!track) return
  const retiring = track.gain
  retiring.gain.setTargetAtTime(0,now,.38)
  window.setTimeout(()=>retiring.disconnect(),2700)
  track = undefined
}

function schedule() {
  if (!context || !music || context.state !== 'running') return
  const now = context.currentTime
  const recording = recordingFor(desired)
  if (recording && !failedRecordings.has(recording)) {retireSynth(now);return}
  const cue = desired
  if (track?.cue !== cue) {
    retireSynth(now)
    const gain = context.createGain()
    gain.gain.setValueAtTime(0,now)
    gain.gain.setTargetAtTime(1,now,.35)
    gain.connect(music)
    track = {gain,cue,step:0,next:now+.06}
  }
  const piece = pieces[track.cue]
  const beat = 60 / piece.tempo
  if (track.next < now) track.next = now+.02
  while (track.next < now+.34) {
    const {gain,step,next} = track
    const index = step%8
    const root = piece.roots[Math.floor(step/8)%4]
    const major = track.cue === 'win' || root === 46 || root === 53
    if (index === 0) {
      note(gain,root-12,next,beat*3.9,.063,'bass')
      for (const offset of [0,major?4:3,7]) note(gain,root+offset,next,beat*4.15,.024,'strings')
    }
    const melody = piece.tune[index]
    if (melody >= 0) {
      note(gain,root+melody,next,beat*1.65,.075,index%2?'bell':'piano')
      if (index===0 || index===4) note(gain,root+melody+12,next,beat*1.8,.023,'bell')
    }
    if (piece.drum && index%2===0) note(gain,43,next,.17,index===0?.15:.065,'drum')
    if (track.cue==='final' && index%2===1) note(gain,root-12,next,beat*.5,.065,'bass')
    track.step++
    track.next += beat/2
  }
}

export function sound(effect: keyof typeof effects) {
  if (!context || !fx || context.state !== 'running' || musicSilence || useProfile.getState().settings.muted) return
  const at = context.currentTime
  if (effect === 'click' && at-previousEffect < .075) return
  previousEffect = at
  effects[effect].forEach((pitch,index) => note(fx!,pitch,at+index*.078,effect==='click'?.15:.48,
    effect==='click'||effect==='radio'?.038:.095,effect==='critical'||effect==='error'?'piano':'bell'))
}
