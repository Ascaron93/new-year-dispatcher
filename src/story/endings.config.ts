import { RULES } from '../../supabase/functions/_shared/config.ts'

export type EndingFacts = {
  deliveredRate:number; correctRate:number; errorRate:number; leastServedRegion:number;
  infrastructure:number; morale:number; budget:number; magic:number;
}

const thresholds = {
  regionalMinimum:.95,
  strainedInfrastructure:55,
  strainedMorale:45,
  lowBudget:10000,
  lowMagic:12,
  collapseInfrastructure:34,
  collapseMorale:38,
  collapseCorrectRate:.70,
  veryLowCorrectRate:.53,
  partialCorrectRate:.82,
} as const

const onTarget = (facts:EndingFacts) => facts.deliveredRate>=RULES.deliveryGoal && facts.errorRate<=RULES.errorGoal
const spentReserves = (facts:EndingFacts) => facts.budget<=thresholds.lowBudget && facts.magic<=thresholds.lowMagic
const strained = (facts:EndingFacts) => facts.infrastructure<thresholds.strainedInfrastructure ||
  facts.morale<thresholds.strainedMorale || spentReserves(facts)
const covered = (facts:EndingFacts) => facts.leastServedRegion>=thresholds.regionalMinimum &&
  facts.correctRate>=RULES.deliveryGoal
const collapse = (facts:EndingFacts) => facts.correctRate<thresholds.veryLowCorrectRate ||
  (facts.correctRate<thresholds.collapseCorrectRate && facts.infrastructure<thresholds.collapseInfrastructure &&
    (facts.morale<thresholds.collapseMorale || spentReserves(facts)))
const close = (facts:EndingFacts) => facts.correctRate>=thresholds.partialCorrectRate

export const endings = [
  {
    id:'wonder', title:'Новогоднее чудо', speaker:'santa', look:'glow',
    match:(facts:EndingFacts)=>onTarget(facts)&&!strained(facts)&&covered(facts),
    quote:'Сегодня миллионы людей проснутся с верой в чудо. Благодаря вашей работе эта ночь состоялась. Спасибо.',
    detail:'Представительства подтверждают доставку по всему миру. На карте зажигаются праздничные огни.',
  },
  {
    id:'costly', title:'Победа высокой ценой', speaker:'santa', look:'embers',
    match:(facts:EndingFacts)=>onTarget(facts)&&strained(facts),
    quote:'Мы справились. Но эта ночь обошлась нам слишком дорого. Теперь наша очередь позаботиться о тех, кто сделал её возможной.',
    detail:'План выполнен. Смена передаёт следующей бригаде повреждённые участки, истощённые резервы или уставших сотрудников.',
  },
  {
    id:'imperfect', title:'Несовершенное чудо', speaker:'santa', look:'embers',
    match:(facts:EndingFacts)=>(onTarget(facts)&&!strained(facts)&&!covered(facts)) ||
      (!onTarget(facts)&&!collapse(facts)&&close(facts)),
    quote:'Сегодня чудо пришло не ко всем. Мы сделали многое, но впереди ещё немало работы.',
    detail:'Большинство подарков дошло до адресатов. Сверьте в докладе, где остались недоставленные или ошибочные заказы.',
  },
  {
    id:'long-night', title:'Долгая ночь', speaker:'santa', look:'watch',
    match:(facts:EndingFacts)=>!onTarget(facts)&&!collapse(facts)&&!close(facts),
    quote:'Шесть утра. Дети скоро пойдут искать подарки под ёлкой, а наша работа ещё не закончена. Поднимайте оставшиеся экипажи.',
    detail:'Оставшиеся подразделения готовят помощь регионам. В докладе зафиксировано состояние на шесть утра.',
  },
  {
    id:'lost', title:'Год без чуда', speaker:'santa', look:'dark',
    match:(facts:EndingFacts)=>!onTarget(facts)&&collapse(facts),
    quote:'Знаете, за все эти годы я никогда не думал, что услышу эту тишину.',
    detail:'На карте гаснут маршруты, а по последнему каналу звучит доклад Северного полюса.',
  },
] as const
export type Ending = typeof endings[number]
export const endingRules = {onTarget} as const
