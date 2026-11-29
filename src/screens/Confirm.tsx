import { Icon, ISSUE_ICON } from '../components/Icon'
import { Bi, BigButton, ListeningPanel, NoiseBanner, PromptBubble, TopBar, VoiceInput, issueLabel, label } from '../components/ui'
import { useConversation } from '../conversation'
import { placeLabel, render } from '../data/phrases'
import { DEPT_FULL } from '../data/routing'
import { t, type UiKey } from '../data/ui'
import { department, readbackPrompt } from '../lib/flow'
import type { ReactNode } from 'react'

function Row({ icon, k, lang, children }: { icon: Parameters<typeof Icon>[0]['name']; k: UiKey; lang: Parameters<typeof t>[1]; children: ReactNode }) {
  const l = t(k, lang)
  return (
    <div className="flex items-start gap-3 border-t-[3px] border-ink py-3 first:border-t-0">
      <Icon name={icon} size={30} className="mt-1 shrink-0" />
      <div className="min-w-0 flex-1">
        <dt className="text-base font-bold">
          {l.main}
          {l.en ? ` / ${l.en}` : ''}
        </dt>
        <dd className="text-[1.2rem] font-black leading-snug">{children}</dd>
      </div>
    </div>
  )
}

export function Confirm() {
  const { flow, lang, choose, sendText, submitting, inputMode } = useConversation()
  if (!flow) return null
  const d = flow.draft
  const dept = department(d)
  const r = render(readbackPrompt(d), lang)
  const privacy = t('privacyShort', lang)
  const issue = d.issue_type ? issueLabel(d.issue_type, lang) : null

  return (
    <main className="mx-auto max-w-[480px] space-y-4 px-4 pb-12">
      <TopBar title={<Bi k="newComplaint" lang={lang} />} />

      <PromptBubble r={r} />

      <dl className="card bg-white px-4 py-1">
        {d.issue_type && issue && (
          <Row icon={ISSUE_ICON[d.issue_type]} k="problem" lang={lang}>
            {issue.main}
            {issue.en && <span className="block text-base font-medium">{issue.en}</span>}
          </Row>
        )}
        <Row icon="pin" k="place" lang={lang}>
          {placeLabel({ area: d.area, street: d.street, loc: d.location_text }) || '—'}
        </Row>
        <Row icon="clock" k="since" lang={lang}>
          {d.duration ?? '—'}
        </Row>
        {d.scope && (
          <Row icon={d.scope === 'street' ? 'street' : 'house'} k="affected" lang={lang}>
            <Bi k={d.scope} lang={lang} />
          </Row>
        )}
        <Row icon="send" k="sendTo" lang={lang}>
          {dept}
          <span className="block text-base font-medium">{DEPT_FULL[dept]}</span>
        </Row>
        {d.helper && (d.helper.name || d.helper.phone) && (
          <Row icon="userPlus" k="smsTo" lang={lang}>
            {[d.helper.name, d.helper.phone].filter(Boolean).join(', ')}
          </Row>
        )}
      </dl>

      <div className="grid gap-3">
        <BigButton
          tone="go"
          icon="check"
          iconSize={40}
          ariaLabel={label('yesSend', lang)}
          onClick={() => choose({ kind: 'yes' })}
          disabled={submitting}
          className="min-h-[88px] text-[1.4rem]"
        >
          <Bi k="yesSend" lang={lang} />
        </BigButton>
        <BigButton tone="stop" icon="back" iconSize={36} ariaLabel={label('noChange', lang)} onClick={() => choose({ kind: 'no' })} disabled={submitting}>
          <Bi k="noChange" lang={lang} />
        </BigButton>
      </div>

      <p className="flex items-start gap-2 text-base font-medium">
        <Icon name="shield" size={24} className="mt-0.5 shrink-0" />
        <span>
          {privacy.main}
          {privacy.en && <span className="block">{privacy.en}</span>}
        </span>
      </p>

      <NoiseBanner />
      <ListeningPanel />

      <VoiceInput
        onSubmit={(text) => sendText(text, 'text')}
        hint={false}
        compact
        placeholder={lang === 'kn' ? 'ಹೌದು / ಇಲ್ಲ' : lang === 'hi' ? 'Haan / Nahi / "Yeh BBMP ka hai"' : 'Yes / No / "This is for BBMP"'}
        focusKey={inputMode === 'text' ? `confirm-${d.transcript.length}` : undefined}
      />

      {!d.helper && (
        <BigButton icon="userPlus" ariaLabel={label('forSomeone', lang)} onClick={() => choose({ kind: 'helper' })}>
          <Bi k="forSomeone" lang={lang} />
        </BigButton>
      )}
    </main>
  )
}
