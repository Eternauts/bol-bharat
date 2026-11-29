import { useEffect, useRef, useState } from 'react'
import { Icon, ISSUE_ICON } from '../components/Icon'
import { Bi, BigButton, PromptBubble, StatusChip, Timeline, TopBar, VoiceInput, issueLabel, label } from '../components/ui'
import { trackPrompt, useConversation } from '../conversation'
import { render, type Prompt } from '../data/phrases'
import { DEPT_FULL } from '../data/routing'
import { t } from '../data/ui'
import { detectLanguage } from '../lib/extract'
import { myComplaints, statusOf, timeline } from '../lib/store'
import type { Lang } from '../types'

export function Track() {
  const { lang, setLang, say, goHome, startFlow } = useConversation()
  const mine = myComplaints()
  const [answer, setAnswer] = useState<Prompt>(() => trackPrompt(mine[0]))
  const spoke = useRef(false)

  // Say the latest status once on arrival ("BWSSB kaam kar raha hai").
  useEffect(() => {
    if (spoke.current) return
    spoke.current = true
    const p = trackPrompt(myComplaints()[0])
    setAnswer(p)
    void say([p])
  }, [say])

  const ask = (text: string) => {
    const detected = detectLanguage(text)
    let replyIn: Lang = lang
    if (detected.strength >= 1) {
      replyIn = detected.lang === 'kn' ? 'kn' : detected.lang === 'en' ? 'en' : 'hi'
      if (replyIn !== lang) setLang(replyIn)
    }
    const p = trackPrompt(myComplaints()[0])
    setAnswer(p)
    void say([p])
  }

  return (
    <main className="mx-auto max-w-[480px] space-y-4 px-4 pb-12">
      <TopBar title={<Bi k="myComplaints" lang={lang} />} />

      <PromptBubble r={render(answer, lang)} />

      <VoiceInput onSubmit={ask} hint={false} compact labelKey="askStatus" placeholder="Meri complaint ka kya hua?" />

      {mine.length === 0 && (
        <p className="card bg-white p-4 text-[1.15rem] font-bold">
          <Bi k="noComplaints" lang={lang} />
        </p>
      )}

      <ul className="space-y-4">
        {mine.map((c) => {
          const status = statusOf(c)
          const il = issueLabel(c.issue_type, lang)
          return (
            <li key={c.id} className="card bg-white p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-[3px] border-ink bg-sky-soft">
                  <Icon name={ISSUE_ICON[c.issue_type]} size={32} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[1.2rem] font-black leading-tight">
                    {il.main}
                    {il.en ? ` · ${il.en}` : ''}
                  </p>
                  <p className="font-bold">{[c.area, c.street].filter(Boolean).join(', ') || c.location_text}</p>
                  <p className="font-mono text-base font-bold">{c.id}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusChip status={status} lang={lang} />
                {c.supporters > 1 && (
                  <span className="inline-flex items-center gap-1 rounded-full border-[3px] border-ink bg-white px-3 py-1 text-base font-bold">
                    <Icon name="users" size={20} /> {c.supporters} {t('people', lang).main}
                  </span>
                )}
              </div>
              <p className="mt-2 text-base font-medium">
                {c.department} · {DEPT_FULL[c.department]}
              </p>
              <Timeline steps={timeline(c)} lang={lang} />
            </li>
          )
        })}
      </ul>

      <BigButton tone="navy" icon="mic" ariaLabel={label('newComplaint', lang)} onClick={() => { window.location.hash = '#/'; startFlow({ mic: true }) }}>
        <Bi k="newComplaint" lang={lang} />
      </BigButton>
      <BigButton icon="home" ariaLabel={label('home', lang)} onClick={() => { goHome(); window.location.hash = '#/' }}>
        <Bi k="home" lang={lang} />
      </BigButton>
    </main>
  )
}
