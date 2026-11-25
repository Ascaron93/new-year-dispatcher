import type { OPERATIONS, REGIONS } from './config.ts'

export type RegionId = typeof REGIONS[number]['id']
export type Location = RegionId | 'base'
export type Operation = keyof typeof OPERATIONS
export type Directive =
  | { type: 'move'; from: Location; to: Location }
  | { type: 'elves'; from: number; to: number; count: number }
  | { type: 'operate'; id: Operation; region?: RegionId; from?: Location }
  | { type: 'resolve'; id: number; choice: number }
export type Action = Directive | { type: 'endTurn' }
export type LoggedAction = { turn: number; action: Action }
export type Region = { id: RegionId; orders: number; delivered: number; errors: number; carry: number; errorCarry: number }
export type Crew = {
  slot: number; location: Location; target: Location; busy: 'travel' | 'rest' | 'repair' | 'ready';
  until: number; fatigue: number; condition: number
}
export type Modifier = { key: 'production' | 'delivery' | 'errors'; value: number; seconds: number }
export type Effect = {
  stock?: number; orders?: number; morale?: number; integrity?: number; magic?: number; cash?: number;
  elves?: number; fatigue?: number; grounded?: number; mod?: Modifier[]; delay?: number; after?: Effect
}
export type IncidentChoice = { label: string; detail: string; cash?: number; magic?: number; effect?: Effect; miss?: boolean }
export type IncidentTemplate = {
  id: string; title: string; description: string; scope: 'region' | 'base'; severity: 1 | 2 | 3 | 0;
  seconds: number; active?: Effect; expire: Effect; choices: IncidentChoice[]
}
export type Incident = { id: number; template: string; region: RegionId; deadline: number; raised: number }
export type Message = { id: number; second: number; sender: string; text: string; tone: 'info' | 'good' | 'warn' | 'critical' | 'magic' }
export type Sample = { second: number; delivered: number; morale: number; budget: number }
export type Game = {
  // Each simulation tick represents one in-game minute.
  second: number; actionPoints: number; seed: number; rng: number; stock: number; budget: number; magic: number; morale: number;
  integrity: number; elves: number[]; regions: Region[]; crews: Crew[]; incidents: Incident[];
  modifiers: Array<Modifier & { until: number; region?: RegionId; incident?: number }>;
  pending: Array<{ at: number; effect: Effect; region?: RegionId; note: string }>;
  log: Message[]; history: Sample[]; actions: LoggedAction[]; decisions: string[];
  nextIncident: number; lastEvents: Record<string, number>; resolved: number; missed: number; negatives: number;
  magicSpent: number; overtime: number; maintenance: number; lateDeliveries: number;
  cooldown: Partial<Record<Operation, number>>; nextId: number;
}
