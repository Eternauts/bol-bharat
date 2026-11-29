import { Icon, ISSUE_ICON } from '../components/Icon'
import {
  Bi,
  BigButton,
  IssueTile,
  LangToggle,
  ListeningPanel,
  MapPin,
  NoiseBanner,
  PromptBubble,
  TopBar,
  VoiceInput,
  issueLabel,
  label,
} from '../components/ui'
import { useConversation } from '../conversation'
import { placeLabel, render } from '../data/phrases'
import { t } from '../data/ui'
import type { Draft, Step } from '../lib/flow'
import type { IssueType, Lang } from '../types'

const PICTURES: { issue: IssueType; icon: 'tap' | 'bulb' | 'bin' | 'road' | 'drain' | 'plug' }[] = [
  { issue: 'water', icon: 'tap' },
  { issue: 'streetlight', icon: 'bulb' },
  { issue: 'garbage', icon: 'bin' },
  { issue: 'road', icon: 'road' },
  { issue: 'drainage', icon: 'drain' },
  { issue: 'power', icon: 'plug' },
]

const STEP_ORDER: Step[][] = [
  ['problem', 'clarify_issue', 'pick_issue', 'helper_name', 'helper_phone', 'emergency'],
  ['location', 'gps_confirm', 'area_pick'],
  ['duration', 'scope'],
  ['confirm', 'fix_field'],
]

function Progress({ step, lang }: { step: Step; lang: Lang }) {
  const at = Math.max(0, STEP_ORDER.findIndex((g) => g.includes(step)))
  const names: Record<Lang, string[]> = {
    hi: ['Problem', 'Jagah', 'Din', 'Check'],
    kn: ['ಸಮಸ್ಯೆ', 'ಜಾಗ', 'ದಿನ', 'ಪರಿಶೀಲನೆ'],
    en: ['Problem', 'Place', 'Days', 'Check'],
  }
  const en = names.en[at]
  return (
    <div role="group" aria-label={`Step ${at + 1} of 4: ${en}`}>
      <div className="grid grid-cols-4 gap-2" aria-hidden="true">
        {names.en.map((n, i) => (
          <span
            key={n}
            className={`h-4 rounded-full border-[3px] border-ink ${i < at ? 'bg-go' : i === at ? 'bg-saffron' : 'bg-white'}`}
          />
        ))}
      </div>
      <p className="mt-1 text-base font-bold">
        {at + 1}/4 · {names[lang][at]}
        {lang !== 'en' && names[lang][at] !== en ? ` · ${en}` : ''}
      </p>
    </div>
  )
}

/** What has been understood so far, as chips. */
export function Understood({ d, lang }: { d: Draft; lang: Lang }) {
  const items: { icon: Parameters<typeof Icon>[0]['name']; text: string }[] = []
  if (d.issue_type) items.push({ icon: ISSUE_ICON[d.issue_type], text: issueLabel(d.issue_type, lang).main })
  const place = placeLabel({ area: d.area, street: d.street, loc: d.location_text })
  if (place) items.push({ icon: 'pin', text: place })
  if (d.duration) items.push({ icon: 'clock', text: d.duration })
  if (d.scope) items.push({ icon: d.scope === 'street' ? 'street' : 'house', text: t(d.scope, lang).main })
  if (d.helper?.name) items.push({ icon: 'userPlus', text: d.helper.name })
  if (!items.length) return null
  return (
    <section aria-label={`${t('understood', 'en').main}`}>
      <h2 className="mb-2 text-base font-bold">{t('understood', lang).main}</h2>
      <ul className="flex flex-wrap gap-2">
        {items.map((it) => (
          <li key={it.icon + it.text} className="inline-flex items-center gap-2 rounded-full border-[3px] border-ink bg-leaf-soft px-3 py-1 text-base font-bold">
            <Icon name={it.icon} size={22} />
            {it.text}
          </li>
        ))}
      </ul>
    </section>
  )
}

function StepOptions({ step, d, lang }: { step: Step; d: Draft; lang: Lang }) {
  const { choose } = useConversation()

  switch (step) {
    case 'problem':
      return (
        <BigButton icon="grid" ariaLabel={label('orTapPicture', lang)} onClick={() => choose({ kind: 'other' })}>
          <Bi k="orTapPicture" lang={lang} />
        </BigButton>
      )

    case 'clarify_issue':
      return (
        <div className="grid grid-cols-3 gap-3">
          <IssueTile issue="water" lang={lang} onPick={() => choose({ kind: 'issue', issue: 'water' })} />
          <IssueTile
            issue="power"
            lang={lang}
            labelOverride={{ main: lang === 'kn' ? 'ಕರೆಂಟ್' : lang === 'hi' ? 'Light' : 'Light', en: lang === 'en' ? null : 'Power' }}
            onPick={() => choose({ kind: 'issue', issue: 'power' })}
          />
          <IssueTile
            issue="other"
            lang={lang}
            iconOverride="grid"
            labelOverride={t('somethingElse', lang)}
            onPick={() => choose({ kind: 'other' })}
          />
        </div>
      )

    case 'pick_issue':
      return (
        <div className="grid grid-cols-2 gap-3">
          {PICTURES.map((p) => (
            <IssueTile key={p.issue} issue={p.issue} lang={lang} iconOverride={p.icon} onPick={() => choose({ kind: 'issue', issue: p.issue })} />
          ))}
        </div>
      )

    case 'location':
      return (
        <BigButton icon="pin" ariaLabel={label('dontKnow', lang)} onClick={() => choose({ kind: 'gps' })}>
          <Bi k="dontKnow" lang={lang} />
        </BigButton>
      )

    case 'gps_confirm':
      return (
        <div className="space-y-3">
          <MapPin place={placeLabel({ area: d.gps?.area, street: d.gps?.street })} />
          <div className="grid grid-cols-2 gap-3">
            <BigButton tone="go" icon="check" ariaLabel={label('yes', lang)} onClick={() => choose({ kind: 'yes' })}>
              <Bi k="yes" lang={lang} />
            </BigButton>
            <BigButton tone="stop" icon="back" ariaLabel={label('no', lang)} onClick={() => choose({ kind: 'no' })}>
              <Bi k="no" lang={lang} />
            </BigButton>
          </div>
        </div>
      )

    case 'area_pick':
      return (
        <div className="grid gap-3">
          {d.areaCandidates.slice(0, 2).map((a, i) => (
            <BigButton key={a} tone="white" icon="pin" ariaLabel={`${label(i === 0 ? 'first' : 'second', lang)}: ${a}`} onClick={() => choose({ kind: 'area', area: a })}>
              <span className="block text-base font-medium">
                {i + 1}. {t(i === 0 ? 'first' : 'second', lang).main}
                {lang !== 'en' ? ` / ${t(i === 0 ? 'first' : 'second', 'en').main}` : ''}
              </span>
              <span className="block text-[1.35rem] font-black">{a}</span>
            </BigButton>
          ))}
        </div>
      )

    case 'duration': {
      const opts: { k: Parameters<typeof t>[0]; days: number | null }[] = [
        { k: 'today', days: 0 },
        { k: 'yesterday', days: 1 },
        { k: 'threeDays', days: 3 },
        { k: 'oneWeek', days: 7 },
        { k: 'longer', days: 14 },
        { k: 'notSure', days: null },
      ]
      return (
        <div className="grid grid-cols-2 gap-3">
          {opts.map((o) => (
            <BigButton key={o.k} icon="clock" iconSize={26} ariaLabel={label(o.k, lang)} onClick={() => choose({ kind: 'duration', days: o.days })}>
              <Bi k={o.k} lang={lang} />
            </BigButton>
          ))}
        </div>
      )
    }

    case 'scope':
      return (
        <div className="grid grid-cols-2 gap-3">
          <BigButton icon="house" ariaLabel={label('house', lang)} onClick={() => choose({ kind: 'scope', scope: 'house' })}>
            <Bi k="house" lang={lang} />
          </BigButton>
          <BigButton icon="street" ariaLabel={label('street', lang)} onClick={() => choose({ kind: 'scope', scope: 'street' })}>
            <Bi k="street" lang={lang} />
          </BigButton>
        </div>
      )

    case 'helper_name':
    case 'helper_phone':
      return (
        <BigButton icon="forward" ariaLabel={label('skip', lang)} onClick={() => choose({ kind: 'skip' })}>
          <Bi k="skip" lang={lang} />
        </BigButton>
      )

    case 'fix_field':
      return (
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              ['location', 'place', 'pin'],
              ['issue', 'problem', 'question'],
              ['duration', 'days', 'clock'],
            ] as const
          ).map(([field, k, icon]) => (
            <button
              key={field}
              type="button"
              aria-label={label(k, lang)}
              onClick={() => choose({ kind: 'fix', field })}
              className="press card flex min-h-[120px] flex-col items-center justify-center gap-2 bg-white p-2 text-center"
            >
              <Icon name={icon} size={44} />
              <Bi k={k} lang={lang} className="text-[1.1rem] font-bold leading-tight" />
            </button>
          ))}
        </div>
      )

    default:
      return null
  }
}

function Emergency({ lang }: { lang: Lang }) {
  const { choose } = useConversation()
  const r = render({ key: 'emergency' }, lang)
  return (
    <section className="space-y-4" aria-live="assertive">
      <div className="card bg-alert p-5 text-white">
        <div className="flex items-center gap-3">
          <Icon name="alert" size={48} />
          <Bi k="dangerTitle" lang={lang} className="text-[1.8rem] font-black leading-none" />
        </div>
        <p className="mt-3 text-[1.35rem] font-black leading-snug">{r.display}</p>
        {lang !== 'en' && <p className="mt-1 font-medium">{r.en}</p>}
      </div>
      <a
        href="tel:112"
        aria-label="Call 112 now"
        className="press card flex min-h-[104px] items-center gap-4 bg-alert px-5 py-4 text-white"
      >
        <Icon name="phone" size={48} className="shrink-0" />
        <span className="text-[1.6rem] font-black leading-tight">
          {t('call112', lang).main}
          {lang !== 'en' && <span className="block text-[1.1rem] font-bold">Call 112</span>}
        </span>
      </a>
      <BigButton icon="forward" ariaLabel={label('alsoFile', lang)} onClick={() => choose({ kind: 'emergencyContinue' })}>
        <Bi k="alsoFile" lang={lang} />
      </BigButton>
    </section>
  )
}

export function Listening() {
  const { flow, lang, sendText, inputMode, mic } = useConversation()
  if (!flow) return null
  const r = render(flow.prompt, lang)
  const emergency = flow.step === 'emergency'

  return (
    <main className="mx-auto max-w-[480px] space-y-4 px-4 pb-12">
      <TopBar title={<Bi k="newComplaint" lang={lang} />} />
      <LangToggle />
      <Progress step={flow.step} lang={lang} />

      {!emergency && <PromptBubble r={r} />}

      {flow.lastHeard && !mic.listening && (
        <p className="ml-8 rounded-2xl border-[3px] border-ink bg-leaf-soft p-3 text-[1.1rem]">
          <span className="block text-base font-bold">{t('youSaid', lang).main}</span>“{flow.lastHeard}”
        </p>
      )}

      <NoiseBanner />
      <ListeningPanel />

      {emergency ? <Emergency lang={lang} /> : <StepOptions step={flow.step} d={flow.draft} lang={lang} />}

      <Understood d={flow.draft} lang={lang} />

      {!emergency && (
        <VoiceInput
          onSubmit={(text) => sendText(text, 'text')}
          hint={inputMode === 'text'}
          compact
          focusKey={`${flow.step}-${flow.draft.transcript.length}`}
        />
      )}
    </main>
  )
}
