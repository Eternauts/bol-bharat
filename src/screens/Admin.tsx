import { useState } from 'react'
import { Icon, ISSUE_ICON } from '../components/Icon'
import { BigButton, StatusChip, TopBar, formatDateTime } from '../components/ui'
import { useConversation } from '../conversation'
import { ISSUE_NAME } from '../data/phrases'
import {
  ADVANCE_4_DAYS,
  advanceTime,
  clockOffset,
  getSettings,
  listComplaints,
  markFixed,
  now,
  outbox,
  resetClock,
  resetDemo,
  statusOf,
  updateSettings,
} from '../lib/store'
import type { Dept } from '../types'

const DEPTS: (Dept | 'All')[] = ['All', 'BWSSB', 'BESCOM', 'BBMP']

/** Staff-facing mock list. English only, since it is for office staff. */
export function Admin() {
  const { goHome } = useConversation()
  const [filter, setFilter] = useState<Dept | 'All'>('All')
  const settings = getSettings()
  const list = listComplaints().filter((c) => filter === 'All' || c.department === filter)
  const offsetDays = Math.round((clockOffset() / 86_400_000) * 10) / 10
  const pending = outbox().length

  return (
    <main className="mx-auto max-w-[960px] space-y-4 px-4 pb-12">
      <TopBar
        onHome={goHome}
        title={
          <span>
            Admin <span className="block text-base font-medium">Mock office view</span>
          </span>
        }
      />

      <section className="card grid gap-3 bg-white p-4 md:grid-cols-2" aria-label="Demo controls">
        <div className="md:col-span-2">
          <p className="text-base font-bold">Simulated clock</p>
          <p className="text-[1.2rem] font-black">
            {formatDateTime(now())} {offsetDays > 0 && <span className="font-bold">(+{offsetDays} days)</span>}
          </p>
          <p className="text-base">Filed → Assigned after 1 min → In progress after 3 min → Escalated after 3 days without a fix.</p>
        </div>
        <BigButton tone="navy" icon="forward" ariaLabel="Advance time 4 days" onClick={() => advanceTime(ADVANCE_4_DAYS)}>
          Advance time 4 days
        </BigButton>
        <BigButton icon="reset" ariaLabel="Reset simulated time" onClick={resetClock}>
          Reset time
        </BigButton>
        <BigButton
          tone={settings.forceOffline ? 'alert' : 'white'}
          icon="wifiOff"
          ariaLabel={`Simulate offline: ${settings.forceOffline ? 'on' : 'off'}`}
          onClick={() => updateSettings({ forceOffline: !settings.forceOffline })}
        >
          Simulate offline: {settings.forceOffline ? 'ON' : 'off'}
          <span className="block text-base font-medium">
            {pending} waiting to send{settings.forceOffline ? '' : ' (sends automatically when online)'}
          </span>
        </BigButton>
        <label className="card flex flex-col justify-center gap-2 bg-white px-4 py-3 shadow-none">
          <span className="font-bold">
            Noise threshold (RMS): <span className="font-mono">{settings.noiseThreshold.toFixed(2)}</span>
          </span>
          <input
            type="range"
            min={0.02}
            max={0.3}
            step={0.01}
            value={settings.noiseThreshold}
            onChange={(e) => updateSettings({ noiseThreshold: Number(e.target.value) })}
            aria-label="Noise threshold"
            className="h-10 w-full accent-navy"
          />
        </label>
      </section>

      <div role="group" aria-label="Filter by department" className="grid grid-cols-4 gap-2">
        {DEPTS.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={filter === d}
            aria-label={`Show ${d}`}
            onClick={() => setFilter(d)}
            className={`press card min-h-[64px] text-base font-black ${filter === d ? 'bg-navy text-white' : 'bg-white text-ink'}`}
          >
            {d}
          </button>
        ))}
      </div>

      <p className="font-bold">{list.length} complaints</p>

      <ul className="grid gap-4 md:grid-cols-2">
        {list.map((c) => {
          const status = statusOf(c)
          return (
            <li key={c.id} className="card bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[1.1rem] font-black">{c.id}</span>
                <StatusChip status={status} lang="en" />
              </div>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="font-bold">Department</dt>
                <dd className="font-black">{c.department}</dd>
                <dt className="font-bold">Location</dt>
                <dd>{[c.street, c.area].filter(Boolean).join(', ') || c.location_text}</dd>
                <dt className="font-bold">Issue</dt>
                <dd className="flex items-center gap-2">
                  <Icon name={ISSUE_ICON[c.issue_type]} size={22} />
                  {ISSUE_NAME[c.issue_type].en}
                  {c.urgency === 'emergency' && <span className="rounded bg-alert px-2 font-bold text-white">Hazard</span>}
                </dd>
                <dt className="font-bold">Filed</dt>
                <dd>{formatDateTime(c.createdAt)}</dd>
                <dt className="font-bold">Reports</dt>
                <dd>{c.supporters}</dd>
                {c.helper?.phone && (
                  <>
                    <dt className="font-bold">SMS to</dt>
                    <dd>
                      {c.helper.name} {c.helper.phone}
                    </dd>
                  </>
                )}
              </dl>
              {c.transcript && <p className="mt-2 border-t-[3px] border-ink pt-2 text-base italic">“{c.transcript}”</p>}
              {status !== 'Fixed' && (
                <BigButton tone="go" icon="check" ariaLabel={`Mark ${c.id} fixed`} onClick={() => markFixed(c.id)} className="mt-3">
                  Mark fixed
                </BigButton>
              )}
            </li>
          )
        })}
      </ul>

      <BigButton tone="stop" icon="reset" ariaLabel="Reset demo data" onClick={() => {
        if (window.confirm('Reset all demo data to the 3 sample complaints?')) resetDemo()
      }}>
        Reset demo data
      </BigButton>
    </main>
  )
}
