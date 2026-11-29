import { useEffect, useState, useSyncExternalStore } from 'react'
import { Icon } from './components/Icon'
import { ConversationProvider, useConversation } from './conversation'
import { render } from './data/phrases'
import { getVersion, subscribe } from './lib/store'
import { Admin } from './screens/Admin'
import { Confirm } from './screens/Confirm'
import { Home } from './screens/Home'
import { Listening } from './screens/Listening'
import { Success } from './screens/Success'
import { Track } from './screens/Track'

type Route = '/' | '/track' | '/admin'

function parseHash(): Route {
  const h = window.location.hash.replace(/^#/, '') || '/'
  if (h.startsWith('/track')) return '/track'
  if (h.startsWith('/admin')) return '/admin'
  return '/'
}

function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(parseHash)
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

/** Re-render on store writes, and every few seconds so statuses move with the clock. */
function useLiveData() {
  useSyncExternalStore(subscribe, getVersion)
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 5000)
    return () => clearInterval(id)
  }, [])
}

function ToastView() {
  const { toast, dismissToast, lang } = useConversation()
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(dismissToast, 12000)
    return () => clearTimeout(id)
  }, [toast, dismissToast])
  if (!toast) return null
  const r = render(toast.prompt, lang)
  return (
    <div role="status" className="fixed inset-x-0 bottom-4 z-50 mx-auto w-[min(440px,calc(100%-2rem))]">
      <div className="card flex items-center gap-3 bg-go p-4 text-white">
        <Icon name="check" size={32} className="shrink-0" />
        <p className="min-w-0 flex-1 font-bold">
          {r.display}
          {toast.id && <span className="block font-mono">{toast.id}</span>}
        </p>
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Close"
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-[3px] border-white"
        >
          ✕
        </button>
      </div>
    </div>
  )
}

function Shell() {
  const route = useHashRoute()
  const { screen } = useConversation()
  useLiveData()

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [screen])

  let page
  if (route === '/track') page = <Track />
  else if (route === '/admin') page = <Admin />
  else if (screen === 'listening') page = <Listening />
  else if (screen === 'confirm') page = <Confirm />
  else if (screen === 'success') page = <Success />
  else page = <Home />

  return (
    <>
      <div aria-hidden="true" className="grid h-2 grid-cols-3">
        <span className="bg-saffron" />
        <span className="bg-white" />
        <span className="bg-go" />
      </div>
      {page}
      <ToastView />
    </>
  )
}

export default function App() {
  return (
    <ConversationProvider>
      <Shell />
    </ConversationProvider>
  )
}
