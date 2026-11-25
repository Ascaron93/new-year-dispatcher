export const world = {
  title:'Новогодний диспетчер · Северный контур',
  command:'Центральный командный пункт',
  location:'Северный полюс',
  map:'Глобальная система наблюдения',
  inbox:'Оперативные донесения',
  journal:'Командная сеть связи',
  report:'Итоговый доклад',
  directives:'Директивы командования',
  date:'1 января 2027 года',
} as const

export const departments = {
  transport:'Управление воздушным флотом',
  elves:'Управление персоналом',
  budget:'Финансовый резерв',
  magic:'Магический резерв',
  morale:'Состояние смены',
  integrity:'Инженерный корпус',
  stock:'Производственное командование',
} as const

export const characters = {
  santa:{name:'Санта-Клаус',role:'Глава Северного полюса',unit:'Центральное командование'},
  rudolph:{name:'Рудольф',role:'Командующий флотом',unit:'Воздушный флот'},
  engineer:{name:'Региональный инженер',role:'Инженерный корпус',unit:'Инженерный корпус'},
  weather:{name:'Главный метеоролог',role:'Начальник метеослужбы',unit:'Метеорологическая служба'},
  keeper:{name:'Хранитель магии',role:'Глава магического департамента',unit:'Магический департамент'},
  production:{name:'Руководитель производства',role:'Начальник производственного комплекса',unit:'Производственный комплекс'},
  grinch:{name:'Гринч',role:'Внешний противник',unit:'Перехват службы безопасности'},
  analyst:{name:'Дежурный аналитик',role:'Аналитическая служба',unit:'Центральное командование'},
  quality:{name:'Начальник контроля',role:'Служба контроля качества',unit:'Производственный комплекс'},
  regional:{name:'Региональный координатор',role:'Связь с представительствами',unit:'Региональная сеть'},
  finance:{name:'Дежурный казначей',role:'Распорядитель финансового резерва',unit:'Центральное командование'},
  security:{name:'Начальник охраны',role:'Служба безопасности',unit:'Центральное командование'},
  reserve:{name:'Офицер резерва',role:'Резервный корпус',unit:'Управление персоналом'},
  command:{name:'Командный пункт',role:'Центральное командование',unit:'Северный полюс'},
} as const
export type Speaker = keyof typeof characters

export const chapters = [
  {id:'departure',from:0,title:'Начало доставки',cue:'start'},
  {id:'complications',from:90,title:'Первые осложнения',cue:'start'},
  {id:'disruptions',from:180,title:'Системные сбои',cue:'peak'},
  {id:'crisis',from:270,title:'Борьба за план',cue:'peak'},
  {id:'last-chance',from:330,title:'Последний шанс',cue:'final'},
] as const

export const atmosphereRules = {
  paceTolerance:.08,
  paceWeight:2.6,
  wearWeight:.26,
  moraleWeight:.24,
  criticalWeight:.13,
  alertPressure:.40,
} as const

export const blackout = {
  quoteAt:2700,
  musicReturnsAt:6500,
  label:'Последний сигнал',
  signal:'ПОТЕРЯ СВЯЗИ',
  captions:['06:00 · Рассвет','Контакт с экипажами потерян','Последний канал связи'],
} as const
