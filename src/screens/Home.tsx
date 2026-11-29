import { Icon, ISSUE_ICON } from '../components/Icon'
import { Bi, BigButton, IssueTile, LangToggle, Logo, ReplayButton, StatusChip, VoiceInput, issueLabel, label } from '../components/ui'
import { useConversation } from '../conversation'
import { render } from '../data/phrases'
import { t } from '../data/ui'
import { myComplaints, statusOf } from '../lib/store'
import type { IssueType } from '../types'

const CHIPS: { issue: IssueType; en: string; icon: 'tap' | 'bulb' | 'bin' }[] = [
  { issue: 'water', en: 'Water', icon: 'tap' },
  { issue: 'streetlight', en: 'Light', icon: 'bulb' },
  { issue: 'garbage', en: 'Garbage', icon: 'bin' },
]

export function Home() {
  const { lang, startFlow, sendFromHome, mic } = useConversation()
  const latest = myComplaints()[0]
  const greet = render({ key: 'greet' }, lang)

  return (
    <main className="mx-auto max-w-[480px] space-y-5 px-4 pb-12">
      <header className="flex items-center gap-3 pt-4">
        <Logo />
        <div className="min-w-0 flex-1">
          <h1 className="text-[1.6rem] font-black leading-none tracking-tight">Bol Bharat</h1>
          <p className="mt-1 text-base font-medium leading-tight">{t('tagline', lang).main}</p>
        </div>
        <ReplayButton />
      </header>

      <LangToggle />

      {latest && (
        <a
          href="#/track"
          aria-label={`${issueLabel(latest.issue_type, 'en').main}, ${latest.area ?? latest.location_text}, ${statusOf(latest)}. Open my complaints.`}
          className="press card flex items-center gap-3 bg-white p-4 text-ink"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-[3px] border-ink bg-sky-soft">
            <Icon name={ISSUE_ICON[latest.issue_type]} size={32} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[1.15rem] font-black leading-tight">
              {issueLabel(latest.issue_type, 'en').main}, {latest.area ?? latest.location_text}
            </span>
            <span className="mt-1 block">
              <StatusChip status={statusOf(latest)} lang={lang} />
            </span>
          </span>
          <Icon name="back" size={28} className="shrink-0 rotate-180" />
        </a>
      )}

      <section className="flex flex-col items-center pt-2 text-center">
        <p className="mb-4 text-[1.35rem] font-black leading-snug">
          {greet.display}
          {lang !== 'en' && <span className="block text-base font-medium">{greet.en}</span>}
        </p>
        <button
          type="button"
          onClick={() => startFlow({ mic: true })}
          aria-label="Speak your complaint. Boliye. Helirri."
          className={`press flex h-52 w-52 items-center justify-center rounded-full border-[5px] border-ink bg-navy text-white shadow-[6px_6px_0_#111] ${
            mic.listening ? 'mic-live' : ''
          }`}
        >
          <Icon name="mic" size={104} stroke={2} />
        </button>
        <p className="mt-4 text-[1.6rem] font-black">Boliye / Helirri / Speak</p>
      </section>

      <VoiceInput onSubmit={sendFromHome} showMic={false} />

      <section aria-labelledby="chips-h">
        <h2 id="chips-h" className="mb-3 text-[1.15rem] font-bold">
          <Bi k="orTapPicture" lang={lang} />
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {CHIPS.map((c) => {
            const l = issueLabel(c.issue, lang)
            return (
              <IssueTile
                key={c.issue}
                issue={c.issue}
                lang={lang}
                iconOverride={c.icon}
                labelOverride={{ main: lang === 'en' ? c.en : l.main, en: lang === 'en' ? null : c.en }}
                onPick={() => startFlow({ issue: c.issue })}
              />
            )
          })}
        </div>
      </section>

      <BigButton icon="userPlus" ariaLabel={label('forSomeone', lang)} onClick={() => startFlow({ helper: true })}>
        <Bi k="forSomeone" lang={lang} />
      </BigButton>

      <nav className="grid gap-3" aria-label="More">
        <BigButton icon="list" href="#/track" ariaLabel={label('myComplaints', lang)}>
          <Bi k="myComplaints" lang={lang} />
        </BigButton>
        <BigButton icon="shield" href="#/admin" ariaLabel="Admin list">
          <span className="block">Admin</span>
          <span className="block text-base font-medium">Mock office list</span>
        </BigButton>
      </nav>
    </main>
  )
}
