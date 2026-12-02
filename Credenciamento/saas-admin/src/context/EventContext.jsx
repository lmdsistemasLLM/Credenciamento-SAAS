import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import {
  authorizedJsonFetch,
  isSessionExpiredResponse
} from '../services/adminSession'

const EventContext = createContext(null)
const STORAGE_KEY = 'ADMIN_SELECTED_EVENT_ID'

function readEventFromUrl() {
  try {
    return new URLSearchParams(window.location.search).get('event') || ''
  } catch {
    return ''
  }
}

function readStoredEventId() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

function syncEventInUrl(eventId) {
  try {
    const nextUrl = new URL(window.location.href)

    if (eventId) {
      nextUrl.searchParams.set('event', eventId)
    } else {
      nextUrl.searchParams.delete('event')
    }

    window.history.replaceState(
      {},
      '',
      `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`
    )
  } catch {
    // noop
  }
}

function storeEventId(eventId) {
  try {
    if (eventId) {
      window.localStorage.setItem(STORAGE_KEY, eventId)
    } else {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // noop
  }
}

export function EventProvider({ children }) {
  const [events, setEvents] = useState([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [eventsError, setEventsError] = useState('')
  const [selectedEventId, setSelectedEventIdState] = useState(
    () => readEventFromUrl() || readStoredEventId()
  )
  const switchGuardRef = useRef({
    blocked: false,
    message: ''
  })

  const loadEvents = useCallback(async () => {
    setEventsLoading(true)
    setEventsError('')

    try {
      const { response, body } = await authorizedJsonFetch(
        '/api/v1/admin/eventos?page=1&limit=100&orderBy=startsAt&order=asc'
      )

      if (isSessionExpiredResponse(response, body)) {
        return
      }

      if (!response.ok) {
        throw new Error(body?.message || 'Nao foi possivel carregar os eventos.')
      }

      const nextEvents = Array.isArray(body?.data) ? body.data : []
      setEvents(nextEvents)

      setSelectedEventIdState((current) => {
        const urlEventId = readEventFromUrl()
        const storedEventId = readStoredEventId()
        const candidates = [urlEventId, current, storedEventId].filter(Boolean)
        const validCandidate = candidates.find((candidate) => (
          nextEvents.some((event) => event.id === candidate)
        ))

        if (validCandidate) {
          return validCandidate
        }

        if (nextEvents.length === 1) {
          return nextEvents[0].id
        }

        return ''
      })
    } catch (error) {
      setEvents([])
      setEventsError(error.message || 'Nao foi possivel carregar os eventos.')
    } finally {
      setEventsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadEvents()
  }, [loadEvents])

  useEffect(() => {
    syncEventInUrl(selectedEventId)
    storeEventId(selectedEventId)
  }, [selectedEventId])

  useEffect(() => {
    function handlePopState() {
      const eventFromUrl = readEventFromUrl()

      if (!eventFromUrl) {
        setSelectedEventIdState('')
        return
      }

      if (events.some((event) => event.id === eventFromUrl)) {
        setSelectedEventIdState(eventFromUrl)
      }
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [events])

  const requestEventChange = useCallback((nextEventId, options = {}) => {
    const normalized = String(nextEventId || '')

    if (normalized === selectedEventId) {
      return true
    }

    if (!options.force && switchGuardRef.current.blocked) {
      const confirmed = window.confirm(
        switchGuardRef.current.message
        || 'Existem alteracoes nao salvas. Deseja trocar de evento e descartar essas alteracoes?'
      )

      if (!confirmed) {
        return false
      }
    }

    setSelectedEventIdState(normalized)
    return true
  }, [selectedEventId])

  const setEventSwitchGuard = useCallback((blocked, message = '') => {
    switchGuardRef.current = {
      blocked: Boolean(blocked),
      message: String(message || '')
    }
  }, [])

  const selectedEvent = useMemo(
    () => events.find((event) => event.id === selectedEventId) || null,
    [events, selectedEventId]
  )

  const eventOptions = useMemo(
    () => events.map((event) => ({
      value: event.id,
      label: event.name
    })),
    [events]
  )

  const value = useMemo(() => ({
    events,
    eventOptions,
    eventsLoading,
    eventsError,
    selectedEventId,
    selectedEvent,
    setSelectedEventId: requestEventChange,
    setEventSwitchGuard,
    refreshEvents: loadEvents
  }), [
    events,
    eventOptions,
    eventsLoading,
    eventsError,
    selectedEventId,
    selectedEvent,
    requestEventChange,
    setEventSwitchGuard,
    loadEvents
  ])

  return (
    <EventContext.Provider value={value}>
      {children}
    </EventContext.Provider>
  )
}

export function useEventContext() {
  const context = useContext(EventContext)

  if (!context) {
    throw new Error('useEventContext deve ser usado dentro de EventProvider.')
  }

  return context
}
