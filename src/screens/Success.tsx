import { Icon } from '../components/Icon'
import { Bi, BigButton, StatusChip, TopBar, label } from '../components/ui'
import { useConversation } from '../conversation'
import { render } from '../data/phrases'
import { t } from '../data/ui'
import { getComplaint, statusOf } from '../lib/store'

export function Success() {
  const { outcome, lang, say, startFlow, goHome } = useConversation()
  if (!outcome) return null
  const { result } = outcome
  const queued = result.kind === 'queued'
  const id = queued ? null : result.id
  const complaint = id ? (getComplaint(id) ?? outcome.complaint) : null
  const helper = outcome.draft.helper

  const heading = queued ? 'savedOffline' : result.kind === 'duplicate' ? 'alreadyFiled' : 'filed'
  const sayNumber = () => {
    if (id) void say([{ key: 'idSay', args: { id } }, { key: 'idRepeat', args: { id } }])
  }

  return (
    <main className="mx-auto max-w-[480px] space-y-5 px-4 pb-12">
      <TopBar title={<Bi k="complaintNo" lang={lang} />} />

      <section className="flex flex-col items-center pt-2 text-center" aria-live="polite">
        <div
          className={`flex h-32 w-32 items-center justify-center rounded-full border-[5px] border-ink text-white shadow-[6px_6px_0_#111] ${
            queued ? 'bg-navy' : 'bg-go'
          }`}
        >
          <Icon name={queued ? 'clock' : 'check'} size={80} stroke={3.2} />
        </div>
        <Bi k={heading} lang={lang} className="mt-4 text-[1.7rem] font-black leading-tight" />
      </section>

      {queued && (
        <section className="card flex items-start gap-3 bg-saffron-soft p-4" role="status">
          <Icon name="wifiOff" size={32} className="shrink-0" />
          <p className="font-bold">
            {render({ key: 'offline' }, lang).display}
            {lang !== 'en' && <span className="block font-medium">{render({ key: 'offline' }, 'en').display}</span>}
          </p>
        </section>
      )}

      {id && (
        <section className="card bg-white p-5 text-center">
          <Bi k="complaintNo" lang={lang} className="text-base font-bold" />
          <p className="mt-2 font-mono text-[2.3rem] font-black tracking-wider" aria-label={`Complaint number ${id.split('').join(' ')}`}>
            {id}
          </p>
          {complaint && (
            <div className="mt-2">
              <StatusChip status={statusOf(complaint)} lang={lang} />
            </div>
          )}
          <BigButton tone="saffron" icon="speaker" ariaLabel={label('listenNumber', lang)} onClick={sayNumber} className="mt-4 justify-center">
            <Bi k="listenNumber" lang={lang} />
          </BigButton>
        </section>
      )}

      {result.kind === 'duplicate' && complaint && (
        <section className="card flex items-start gap-3 bg-sky-soft p-4" role="status">
          <Icon name="users" size={32} className="shrink-0" />
          <p className="font-bold">
            {render({ key: 'duplicate' }, lang).display}
            <span className="block font-medium">
              {complaint.supporters} {t('people', lang).main}
              {lang !== 'en' ? ` / ${complaint.supporters} people` : ''}
            </span>
          </p>
        </section>
      )}

      {helper && helper.phone && (
        <section className="card flex items-start gap-3 bg-leaf-soft p-4">
          <Icon name="phone" size={30} className="shrink-0" />
          <p className="font-bold">
            {t('smsTo', lang).main}: {[helper.name, helper.phone].filter(Boolean).join(', ')}
            <span className="block text-base font-medium">SMS is simulated in this prototype.</span>
          </p>
        </section>
      )}

      {complaint && (
        <section className="card bg-white p-4" aria-labelledby="formal-h">
          <h2 id="formal-h" className="text-[1.15rem] font-black">
            <Bi k="formal" lang={lang} />
          </h2>
          <dl className="mt-3 space-y-3 text-base">
            {(
              [
                ['To', complaint.formal.to],
                ['Subject', complaint.formal.subject],
                ['Location', complaint.formal.location],
                ['Issue', complaint.formal.issue],
                ['Since', complaint.formal.since],
                ['Request', complaint.formal.request],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="font-black">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <div className="grid gap-3">
        <BigButton
          tone="navy"
          icon="list"
          ariaLabel={label('myComplaints', lang)}
          onClick={() => {
            goHome()
            window.location.hash = '#/track'
          }}
        >
          <Bi k="myComplaints" lang={lang} />
        </BigButton>
        <BigButton icon="mic" ariaLabel={label('newComplaint', lang)} onClick={() => startFlow({ mic: false })}>
          <Bi k="newComplaint" lang={lang} />
        </BigButton>
        <BigButton icon="home" ariaLabel={label('home', lang)} onClick={goHome}>
          <Bi k="home" lang={lang} />
        </BigButton>
      </div>
    </main>
  )
}
