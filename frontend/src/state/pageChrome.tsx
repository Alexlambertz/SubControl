import { createContext, useContext, useEffect, useState, type DependencyList, type ReactNode } from 'react'

export interface PageChromeBack {
  label: string
  to?: string
  onClick?: () => void
}

/** The heading is itself the navigation (Home's month): controls sit on both sides of the h1. */
export interface PageChromeTitleNav {
  previous: ReactNode
  heading: ReactNode
  next: ReactNode
}

export interface PageChrome {
  /** Plain title: the h1 unless titleNav replaces it, and always the document title. */
  title: string
  titleNav?: PageChromeTitleNav
  nav?: ReactNode
  actions?: ReactNode
  back?: PageChromeBack
}

type Setter = (chrome: PageChrome | null) => void

const ValueContext = createContext<PageChrome | null>(null)
const SetterContext = createContext<Setter | null>(null)

export function PageChromeProvider({ children }: { children: ReactNode }) {
  const [chrome, setChrome] = useState<PageChrome | null>(null)
  return (
    <SetterContext.Provider value={setChrome}>
      <ValueContext.Provider value={chrome}>{children}</ValueContext.Provider>
    </SetterContext.Provider>
  )
}

/** What the page published, or null when it has not called usePageChrome. Read by the shell. */
// eslint-disable-next-line react-refresh/only-export-components
export function usePageChromeValue(): PageChrome | null {
  return useContext(ValueContext)
}

/**
 * A page publishes its header content; the shell's Layout renders it.
 * `deps` lists what should re-publish nav/actions (default: the title only),
 * so inline JSX in `nav`/`actions` does not cause a render loop.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function usePageChrome(chrome: PageChrome, deps?: DependencyList): void {
  const set = useContext(SetterContext)

  useEffect(() => {
    set?.(chrome)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps ?? [set, chrome.title])

  useEffect(() => () => set?.(null), [set])
}
