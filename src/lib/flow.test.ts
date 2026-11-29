import { describe, expect, it } from 'vitest'
import { render } from '../data/phrases'
import { department, reduce, type Action, type FlowState, type Result } from './flow'

function play(actions: Action[]): Result {
  let r = reduce(null as unknown as FlowState, actions[0])
  for (const a of actions.slice(1)) r = reduce(r.state, a)
  return r
}

const start = (extra: Partial<Extract<Action, { type: 'start' }>> = {}): Action => ({ type: 'start', lang: 'hi', ...extra })
const say = (text: string): Action => ({ type: 'input', text })

describe('conversation flow', () => {
  it('Anita: one Hinglish sentence goes straight to the read-back', () => {
    const r = play([start(), say('Mere area me 4 din se paani nahi aa raha, Whitefield 5th Cross')])
    expect(r.state.step).toBe('confirm')
    expect(department(r.state.draft)).toBe('BWSSB')
    const readback = render(r.state.prompt, 'hi').display
    expect(readback).toBe('Maine likha: Whitefield 5th Cross, poori gali me 4 din se paani nahi. BWSSB ko bhejun?')
    expect(r.fx.screen).toBe('confirm')
    const yes = reduce(r.state, say('haan bhejo'))
    expect(yes.fx.submit).toBe(true)
  })

  it('asks for each missing detail once, in order', () => {
    let r = play([start(), say('Malleshwaram 8th cross me paani nahi aa raha')])
    expect(r.state.step).toBe('duration')
    r = reduce(r.state, say('3 din se'))
    expect(r.state.step).toBe('scope')
    r = reduce(r.state, say('poori gali'))
    expect(r.state.step).toBe('confirm')
    expect(render(r.state.prompt, 'hi').display).toBe(
      'Maine likha: Malleshwaram 8th Cross, poori gali me 3 din se paani nahi. BWSSB ko bhejun?',
    )
  })

  it('does not ask twice when the answer is unclear', () => {
    let r = play([start(), say('Jayanagar me kachra pada hai')])
    expect(r.state.step).toBe('duration')
    r = reduce(r.state, say('hmm'))
    expect(r.state.step).toBe('scope')
    r = reduce(r.state, say('hmm'))
    expect(r.state.step).toBe('confirm')
  })

  it('misheard input: asks water-or-light, then shows pictures', () => {
    let r = play([start(), say('haan')])
    expect(r.state.step).toBe('clarify_issue')
    expect(render(r.state.prompt, 'hi').display).toBe('Paani ki problem ya light ki?')
    r = reduce(r.state, say('pata nahi kya'))
    expect(r.state.step).toBe('pick_issue')
    r = reduce(r.state, { type: 'choose', choice: { kind: 'issue', issue: 'drainage' } })
    expect(r.state.draft.issue_type).toBe('drainage')
    expect(r.state.step).toBe('location')
  })

  it('"pata nahi" for location uses mock GPS with a confirm', () => {
    let r = play([start({ issue: 'water' })])
    expect(r.state.prompt.key).toBe('chipStart')
    r = reduce(r.state, say('pata nahi'))
    expect(r.state.step).toBe('gps_confirm')
    r = reduce(r.state, say('haan'))
    expect(r.state.draft.area).toBe('Rajajinagar')
    expect(r.state.step).toBe('duration')
  })

  it('two close areas: "Pehla ya doosra?"', () => {
    let r = play([start({ issue: 'garbage' }), say('Benur')])
    expect(r.state.step).toBe('area_pick')
    expect(render(r.state.prompt, 'hi').display).toMatch(/Pehla ya doosra\?$/)
    const second = r.state.draft.areaCandidates[1]
    r = reduce(r.state, say('doosra'))
    expect(r.state.draft.area).toBe(second)
  })

  it('emergency stops the flow and offers 112', () => {
    let r = play([start(), say('wire gira hai current aa raha')])
    expect(r.state.step).toBe('emergency')
    expect(r.fx.listen).toBe(false)
    expect(render(r.state.prompt, 'hi').display).toBe('Yeh khatarnaak hai. Abhi 112 par call kariye.')
    r = reduce(r.state, { type: 'choose', choice: { kind: 'emergencyContinue' } })
    expect(r.state.step).toBe('location')
    expect(r.state.draft.urgency).toBe('emergency')
  })

  it('wrong read-back: change only the place, then read back again', () => {
    let r = play([start(), say('Koramangala me 2 din se naali band hai, poori gali')])
    expect(r.state.step).toBe('confirm')
    r = reduce(r.state, say('nahi'))
    expect(r.state.step).toBe('fix_field')
    expect(render(r.state.prompt, 'hi').display).toBe('Kya galat hai? Jagah, problem, ya din?')
    r = reduce(r.state, say('jagah'))
    expect(r.state.step).toBe('location')
    r = reduce(r.state, say('HSR Layout'))
    expect(r.state.step).toBe('confirm')
    expect(r.state.draft.area).toBe('HSR Layout')
    expect(r.state.draft.issue_type).toBe('drainage')
    expect(r.state.draft.durationDays).toBe(2)
  })

  it('"Nahi, 5 din se" fixes the days directly', () => {
    let r = play([start(), say('Koramangala me 2 din se naali band hai, poori gali')])
    r = reduce(r.state, say('nahi, 5 din se'))
    expect(r.state.step).toBe('confirm')
    expect(r.state.draft.durationDays).toBe(5)
  })

  it('"Yeh BBMP ka hai" re-routes and reads back', () => {
    let r = play([start(), say('Indiranagar me 3 din se naali band hai, poori gali')])
    expect(department(r.state.draft)).toBe('BWSSB')
    r = reduce(r.state, say('Yeh BBMP ka hai'))
    expect(department(r.state.draft)).toBe('BBMP')
    expect(r.state.step).toBe('confirm')
    expect(r.fx.say.map((p) => p.key)).toEqual(['reroute', 'readback'])
  })

  it('helping a neighbour collects their name and phone first', () => {
    let r = play([start(), say('Meri dadi ke liye')])
    expect(r.state.step).toBe('helper_name')
    r = reduce(r.state, say('Kamala, 9845012345'))
    expect(r.state.draft.helper).toEqual({ name: 'Kamala', phone: '9845012345' })
    expect(r.state.step).toBe('problem')
    expect(r.state.prompt.key).toBe('askProblemNow')
  })

  it('replies in the language the user last spoke', () => {
    let r = play([start({ lang: 'hi' }), say('Namma mane water illa, Malleshwaram')])
    expect(r.state.lang).toBe('kn')
    r = reduce(r.state, say('Since yesterday, my house only'))
    expect(r.state.lang).toBe('en')
  })

  it('streetlight never asks "house or street"', () => {
    const r = play([start(), say('Vaitfeeld me 2 din se streetlight band hai')])
    expect(r.state.draft.scope).toBe('street')
    expect(r.state.step).toBe('confirm')
  })

  it('"Meri complaint ka kya hua?" goes to tracking', () => {
    const r = play([start(), say('Meri complaint ka kya hua?')])
    expect(r.fx.track).toBe(true)
  })

  it('empty input is never ignored silently', () => {
    const r = play([start(), say('   ')])
    expect(r.fx.say[0].key).toBe('notHeard')
  })
})
