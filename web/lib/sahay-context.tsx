'use client'

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from 'react'
import {
  type AppData,
  type UserRole,
  type Medication,
  type CaregiverProfile,
  type CareReceiverProfile,
  type TimelineEvent,
  type TimelineEventType,
  type ContextualNote,
  type PharmacistContact,
  type DayClosure,
  type CareRoleStatus,
  type TimeOfDay,
  type EmergencyContact,
  type WellnessEntry,
  type WellnessLevel,
  type CareMessage,
  type HandoverInfo,
  generateId,
  defaultAppData,
} from './types'
import { api, type CircleSummary } from './api'
import { authFetch } from './auth-fetch'
import { toLocalDateString } from './utils'
import { showNotification } from './notifications'
import { supabase } from './supabase-client'
import {
  encodeMedicationNotes,
  decodeMedicationNotes,
  saveLocalMedMeta,
  getLocalMedMeta,
  stripAllMeta,
} from './medication-meta'
import { stopCaregiverEmergencySiren, stopHeartbeatPulse } from './audio-chime'

/**
 * @file sahay-context.tsx
 * @description Central state management for the Sahay+ application.
 * This context provider handles authentication, data synchronization with the API,
 * and provides a global state for medications, timeline events, wellness tracking,
 * and caregiver-receiver relationships.
 */

// Old (insecure) session cache from before password login; cleared on load.
const LEGACY_AUTH_STORAGE_KEY = 'sahay_user'
// Remembers which care receiver a caregiver last had open.
const activeCircleKey = (userId: string) => `sahay_active_circle:${userId}`

/** How the signed-in user relates to the open care circle. */
export type CircleAccess = 'receiver' | 'primary' | 'member'

/**
 * Represents the authenticated user session.
 */
export interface SahayUser {
  id: string
  email: string
  name: string
  role: 'caregiver' | 'care_receiver'
  care_code?: string
  /** The care circle currently open (for caregivers: the selected receiver). */
  care_relationship_id?: string
  /** Your access in the open circle. */
  access?: CircleAccess
  /** Every circle you belong to, including pending join requests. */
  circles: CircleSummary[]
}

export type { CircleSummary }

/**
 * The shape of the global state and methods provided by the SahayProvider.
 */
interface SahayContextValue {
  // State
  /** The current application state including medications, timeline, and profiles. */
  data: AppData
  /** Whether the initial authentication check is loading. */
  isLoading: boolean
  /** Whether background data from the API is currently being fetched. */
  isDataLoading: boolean

  // Auth
  /** The currently authenticated user, or null if not logged in. */
  user: SahayUser | null
  /** Signs in with email + password. Throws with a readable message on failure. */
  signIn: (email: string, password: string) => Promise<void>
  /** Creates an account and signs in. */
  signUp: (details: { email: string; password: string; name: string; role: 'caregiver' | 'care_receiver' }) => Promise<void>
  /** Signs out and clears state. */
  logout: () => void
  /**
   * Caregiver enters a care code.  Resolves with "active" when linked
   * straight away (first caregiver), or "pending" when the primary
   * caregiver still has to approve.
   */
  linkCareCode: (code: string) => Promise<{ status: 'active' | 'pending'; receiverName: string }>
  /** Re-reads your profile and circles from the server. */
  refreshProfile: () => Promise<void>

  // Care circles (multiple receivers / caregivers)
  /** Active circles you can open. */
  circles: CircleSummary[]
  /** Join requests still waiting for a primary caregiver's approval. */
  pendingCircles: CircleSummary[]
  /** Opens another care receiver's circle (caregivers with several receivers). */
  switchCircle: (relationshipId: string) => void
  /** True when you are the primary caregiver of the open circle. */
  canManage: boolean

  /** Sets the active role for the current user in state. */
  setUserRole: (role: UserRole) => void

  // Profile management
  /** Updates the caregiver's profile information. */
  setCaregiver: (profile: CaregiverProfile) => void
  /** Updates the care receiver's profile information. */
  setCareReceiver: (profile: CareReceiverProfile) => void
  /** Updates the caregiver's current availability status (e.g., 'active', 'away'). */
  updateCaregiverStatus: (status: CareRoleStatus, awayUntil?: string) => void
  /** Sets the times of day when the care receiver is typically independent. */
  setCareReceiverIndependence: (times: TimeOfDay[]) => void

  // Medication management
  /** Adds a new medication to the tracking list. */
  addMedication: (med: Omit<Medication, 'id' | 'taken' | 'lastUpdated'>) => void
  /** Updates an existing medication's details. */
  updateMedication: (
    id: string,
    updates: Partial<Omit<Medication, 'id'>>
  ) => void
  /** Removes a medication from the system. */
  removeMedication: (id: string) => void
  /** Marks a medication as taken or skipped. */
  markMedicationTaken: (id: string, taken: boolean) => void
  /** Updates the number of days remaining before a medication refill is needed. */
  updateRefillStatus: (id: string, daysLeft: number) => void

  // Timeline & notes
  /** Adds a general event to the care timeline. */
  addTimelineEvent: (
    type: TimelineEventType,
    medicationId?: string,
    note?: string
  ) => void
  /** Adds a short-term contextual note linked to a day or medication. */
  addContextualNote: (
    text: string,
    linkedTo?: { type: 'medication' | 'day'; id?: string }
  ) => void
  /** Deletes a contextual note. */
  removeContextualNote: (id: string) => void

  // Pharmacist
  /** Updates the pharmacist's contact information. */
  updatePharmacist: (contact: PharmacistContact) => void
  /** Adds a note from the pharmacist regarding a specific medication. */
  addPharmacistNote: (medicationId: string, note: string) => void

  // Daily closure
  /** Finalizes the care day by summarizing medication adherence. */
  closeDay: () => void
  /** Checks if the care day has already been closed. */
  isDayClosed: () => boolean

  // Check-in suggestions
  /** Returns a suggestion message for the caregiver to check in, or null if not appropriate. */
  getSuggestedCheckIn: () => string | null
  /** Dismisses the current check-in suggestion. */
  dismissCheckInSuggestion: () => void

  // Emergency contacts
  /** Adds a new emergency contact. */
  addEmergencyContact: (contact: Omit<EmergencyContact, 'id'>) => void
  /** Removes an emergency contact. */
  removeEmergencyContact: (id: string) => void
  /** Sets a specific contact as the primary emergency contact. */
  setPrimaryContact: (id: string) => void

  // Wellness tracking
  /** Logs a wellness level and optional note for the day. */
  logWellness: (level: WellnessLevel, note?: string) => void
  /** Retrieves the wellness entry for today. */
  getTodayWellness: () => WellnessEntry | null
  /** Retrieves a trend of recent wellness entries. */
  getWellnessTrend: () => WellnessEntry[]

  // Messaging
  /** Sends a message to the other party in the care relationship. */
  /** Resolves to true once the server has saved the message. */
  sendMessage: (text: string, isQuickMessage?: boolean) => Promise<boolean>
  /** Marks a specific message as read. */
  markMessageRead: (id: string) => void
  /** Calculates the number of unread messages. */
  getUnreadCount: () => number

  // Analytics helpers
  /** Gets adherence stats (streak, total, adherenceRate, lastTaken) for a specific medication. */
  getMedicationStats: (medId: string) => {
    streak: number
    total: number
    adherenceRate?: number
    lastTaken?: string
  }
  /** Calculates adherence rates for the last 7 days. */
  getWeeklyAdherence: () => { day: string; taken: number; total: number }[]

  // Safety check
  /** Triggers a safety check request (either automatically via motion or manually). */
  triggerSafetyCheck: (by: 'motion' | 'manual') => void
  /** Dismisses an active safety check. */
  dismissSafetyCheck: () => void
  /** Escalates a safety check to the caregiver if the receiver doesn't respond. */
  escalateSafetyCheck: () => void

  // New features
  /** Marks the daily wellness check-in as complete. */
  completeDailyCheckIn: () => void
  /** Sends an urgent help request to the caregiver. */
  requestHelp: () => void
  /** Whether the SOS from this device has reached the server. */
  helpDelivery: HelpDelivery
  /** Resolves an active help request across devices. */
  resolveHelpRequest: (eventId?: string) => Promise<void>
  /** Reports an overdue medication dose to caregiver with realtime broadcast and notification. */
  reportOverdueDose: (medicationId: string, delayMinutes: number) => void
  /** Initiates a care handover to another person with optional email and invite code. */
  startHandover: (targetName: string, endDate: string, secondaryEmail?: string, inviteCode?: string) => void
  /** Ends an active care handover. */
  endHandover: () => void
  /** Generates human-readable insights based on timeline patterns. */
  getHumanInsights: () => string[]
  /** Generates structured data for a doctor's visit summary. */
  getDoctorPrepData: (daysCount?: number) => {
    observations: string[]
    changes: { medicationName: string; date: string; note: string }[]
    wellnessTrend: WellnessLevel[]
    wellnessLabel?: string
    totalWellnessChecks?: number
    adherenceRate: number
    adherenceDetail?: { taken: number; scheduled: number; closedDays: number }
    daysCount?: number
  }
  /** Dismisses the notification that data has changed. */
  dismissChangeIndicator: () => void

  // Utility
  /** Resets the application state to defaults. */
  resetApp: () => void

  /** Manually refreshes the care relationship data from the API. */
  refreshRelationshipData: () => Promise<void>
}

const SahayContext = createContext<SahayContextValue | null>(null)

/**
 * Custom hook to access the Sahay global state.
 * @throws {Error} If used outside of a SahayProvider.
 */
export function useSahay(): SahayContextValue {
  const context = useContext(SahayContext)
  if (!context) {
    throw new Error('useSahay must be used within a SahayProvider')
  }
  return context
}

/**
 * Helper to execute an API call and safely handle errors, returning null on failure.
 * Useful for non-critical side effects where a crash would be disruptive.
 *
 * @template T The expected return type.
 * @param {() => Promise<T>} fn - The API call to execute.
 * @returns {Promise<T | null>} The result of the call or null if it failed.
 */
async function safeApiCall<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch (err) {
    console.warn('[Sahay API]', err)
    return null
  }
}

/**
 * Retrieves the current active handover ID for a given relationship.
 * @param {string} crId - The care relationship ID.
 * @returns {Promise<string | null>} The handover ID or null if none active.
 */
async function currentHandoverId(crId: string): Promise<string | null> {
  try {
    const res = await api.handover.current(crId)
    return res?.handover?.id ?? null
  } catch {
    return null
  }
}

/**
 * Resolves a safety check ID based on the relationship and the trigger timestamp.
 * @param {string} crId - The care relationship ID.
 * @param {string} triggeredAt - The ISO timestamp when the check was triggered.
 * @returns {Promise<string | null>} The safety check ID or null.
 */
async function resolveSafetyCheckId(crId: string, triggeredAt: string): Promise<string | null> {
  try {
    const res = await authFetch(`/api/safety-checks?care_relationship_id=${crId}&triggered_at=${encodeURIComponent(triggeredAt)}`)
    if (!res.ok) return null
    const payload = await res.json()
    return payload?.safety_check?.id ?? null
  } catch {
    return null
  }
}

/** not_linked: there is no caregiver to send to. failed: still being retried. */
export type HelpDelivery = 'idle' | 'sending' | 'sent' | 'failed' | 'not_linked'

const HELP_RETRY_MS = 5_000
const HELP_TIMEOUT_MS = 10_000

/** Rejects if the promise takes too long, as a request on a dead connection can. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out')), ms)
    promise.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/**
 * Keeps an SOS sent in the last minute when a refresh was answered before the
 * server had saved it, so the alert does not vanish from the sender's screen.
 */
function keepUnsavedHelp(fresh: TimelineEvent[], previous: TimelineEvent[]): TimelineEvent[] {
  const MINUTE = 60_000
  const at = (e: TimelineEvent) => new Date(e.timestamp).getTime()
  const unsaved = previous.filter(
    (e) =>
      e.type === 'help_requested' &&
      !e.note?.includes('resolved') &&
      Date.now() - at(e) < MINUTE &&
      !fresh.some((s) => s.type === 'help_requested' && Math.abs(at(s) - at(e)) < MINUTE)
  )
  return unsaved.length > 0 ? [...unsaved, ...fresh] : fresh
}

/** The API stores only a medicine's id on an event; fill in its name for display. */
function withMedicationNames(events: TimelineEvent[], medications: Medication[]): TimelineEvent[] {
  const names = new Map(medications.map((m) => [m.id, m.name]))
  return events.map((e) =>
    e.medicationName || !e.medicationId ? e : { ...e, medicationName: names.get(e.medicationId) }
  )
}

/**
 * Provider component that wraps the application and manages global state.
 * It handles auth restoration from localStorage, data synchronization with the API,
 * and provides the business logic for all care-related actions.
 */
export function SahayProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(defaultAppData)
  const [isLoading, setIsLoading] = useState(true)
  const [isDataLoading, setIsDataLoading] = useState(false)
  const [user, setUser] = useState<SahayUser | null>(null)
  const [caregiverId, setCaregiverId] = useState<string | null>(null)
  const [helpDelivery, setHelpDelivery] = useState<HelpDelivery>('idle')
  /** Bumped by every new or resolved SOS, which stops the retries of an older one. */
  const helpAttemptRef = useRef(0)
  const userId = user?.id
  useEffect(() => {
    // Signing out, or in as someone else, ends any SOS still being retried.
    return () => {
      helpAttemptRef.current++
      setHelpDelivery('idle')
    }
  }, [userId])
  const realtimeChannelRef = useRef<any>(null)

  /** Broadcasts real-time events to other connected devices in this care relationship */
  const broadcastCareSync = useCallback((event: string, payload?: any) => {
    if (realtimeChannelRef.current) {
      try {
        realtimeChannelRef.current.send({
          type: 'broadcast',
          event,
          payload: payload || {},
        })
      } catch (err) {
        console.warn('[Realtime Broadcast]', err)
      }
    }
  }, [])

  /** Safely returns the current user ID. */
  const getUserId = useCallback(() => user?.id || '', [user])
  /** Safely returns the current care relationship ID. */
  const getCareRelId = useCallback(() => user?.care_relationship_id || '', [user])

  /** Keeps the open circle id readable from long-lived callbacks. */
  const crIdRef = useRef('')
  crIdRef.current = user?.care_relationship_id || ''

  /**
   * Fetches the profile and circles for the signed-in session and picks
   * which circle to open: the one already open if still valid, else the
   * one opened last time, else the first.
   */
  const loadProfile = useCallback(async (): Promise<void> => {
    const { data: sessionData } = await supabase.auth.getSession()
    if (!sessionData.session) return

    const { user: profile, circles } = await api.auth.me()
    if (!profile || (profile.role !== 'caregiver' && profile.role !== 'care_receiver')) {
      return
    }

    const active = circles.filter((c) => c.status === 'active')
    setUser((current) => {
      const stored = typeof window !== 'undefined'
        ? localStorage.getItem(activeCircleKey(profile.id))
        : null
      const chosen =
        active.find((c) => c.id === current?.care_relationship_id) ||
        active.find((c) => c.id === stored) ||
        active[0]

      const next: SahayUser = {
        id: String(profile.id),
        email: profile.email,
        name: profile.name,
        role: profile.role,
        care_code: profile.care_code || undefined,
        care_relationship_id: chosen?.id,
        access: chosen?.access,
        circles,
      }
      // Keep the same object when nothing changed, so effects don't re-run.
      if (current && JSON.stringify(current) === JSON.stringify(next)) return current
      return next
    })
  }, [])

  /**
   * Restores the Supabase session on mount and follows sign-in / sign-out
   * (including in other tabs).
   */
  useEffect(() => {
    let cancelled = false
    if (typeof window !== 'undefined') localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY)

    loadProfile()
      .catch((err) => console.warn('[Sahay] restore session failed:', err))
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setUser(null)
        setData(defaultAppData)
      }
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  // Mirror the signed-in user into the role/profile parts of app data.
  useEffect(() => {
    if (!user) return
    setData((prev) => ({
      ...prev,
      userRole: user.role === 'caregiver' ? 'caregiver' : 'careReceiver',
      caregiver: user.role === 'caregiver'
        ? { ...(prev.caregiver || { setupComplete: true, roleStatus: 'active' as CareRoleStatus }), name: user.name }
        : prev.caregiver,
      careReceiver: user.role === 'care_receiver'
        ? { ...(prev.careReceiver || { preferVoiceConfirm: false }), name: user.name }
        : prev.careReceiver,
    }))
  }, [user?.id, user?.role, user?.name])

  /** Re-reads the profile so changes made on other devices show up. */
  const refreshUserFromDb = useCallback(async () => {
    try {
      await loadProfile()
    } catch (err) {
      console.warn('[Sahay] refreshUserFromDb failed:', err)
    }
  }, [loadProfile])

  /** Signs in with email + password through Supabase Auth. */
  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    })
    if (error) {
      throw new Error(
        error.message.toLowerCase().includes('invalid login')
          ? 'Wrong email or password.'
          : error.message,
      )
    }
    setData(defaultAppData)
    await loadProfile()
  }, [loadProfile])

  /** Creates an account, then signs in. */
  const signUp = useCallback(async (details: {
    email: string; password: string; name: string; role: 'caregiver' | 'care_receiver'
  }) => {
    await api.auth.register(details)
    await signIn(details.email, details.password)
  }, [signIn])

  /** Signs out everywhere in this browser and clears state. */
  const logout = useCallback(() => {
    setUser(null)
    setData(defaultAppData)
    supabase.auth.signOut().catch((err) => console.warn('[Sahay] signOut failed:', err))
  }, [])

  /** Opens another care receiver's circle. */
  const switchCircle = useCallback((relationshipId: string) => {
    setUser((current) => {
      if (!current || current.care_relationship_id === relationshipId) return current
      const circle = current.circles.find((c) => c.id === relationshipId && c.status === 'active')
      if (!circle) return current
      localStorage.setItem(activeCircleKey(current.id), relationshipId)
      // Start from a clean slate so one person's data never shows under another's name.
      setData((prev) => ({
        ...defaultAppData,
        userRole: prev.userRole,
        caregiver: prev.caregiver ? { ...prev.caregiver, handover: { isActive: false } } : prev.caregiver,
      }))
      return { ...current, care_relationship_id: relationshipId, access: circle.access }
    })
  }, [])

  /**
   * Caregiver enters a care code.  The first caregiver becomes primary and
   * the circle opens; later caregivers wait for approval.
   */
  const linkCareCode = useCallback(async (code: string) => {
    if (!user) throw new Error('Not logged in')
    const res = await api.careRelationships.link(code)
    if (res.status === 'active') {
      localStorage.setItem(activeCircleKey(user.id), res.relationship_id)
      setData((prev) => ({ ...defaultAppData, userRole: prev.userRole, caregiver: prev.caregiver }))
      setUser((current) => current ? { ...current, care_relationship_id: res.relationship_id } : current)
    }
    await loadProfile()
    return { status: res.status, receiverName: res.care_receiver?.name || 'them' }
  }, [user, loadProfile])

  /**
   * Effect that loads all necessary data from the API when a user is linked to a relationship.
   * Fetches medications, timeline, notes, wellness, closures, messages, and emergency contacts.
   */
  useEffect(() => {
    if (!user?.id) return

    const userId = user.id

    setIsDataLoading(true)

    async function loadData() {
      try {
        let currentCrId = user?.care_relationship_id

        if (!currentCrId) {
          setIsDataLoading(false)
          return
        }

        const [medsRes, timelineRes, notesRes, wellnessRes, dayRes, msgsRes, contactsRes, relRes, handoverRes] =
          await Promise.allSettled([
            api.medications.list(currentCrId),
            api.timeline.list(currentCrId),
            api.notes.list(currentCrId),
            api.wellness.list(currentCrId),
            api.day.history(currentCrId),
            api.messages.list(currentCrId),
            api.emergencyContacts.list(currentCrId),
            api.careRelationships.get(currentCrId),
            api.handover.current(currentCrId),
          ])

        let loadedHandoverInfo: { isActive: boolean; targetName?: string; endDate?: string; secondaryEmail?: string; inviteCode?: string } = { isActive: false }
        if (handoverRes.status === 'fulfilled' && handoverRes.value?.handover) {
          const h = handoverRes.value.handover
          if (h.is_active !== false) {
            loadedHandoverInfo = {
              isActive: true,
              targetName: h.to_person_name,
              endDate: h.end_date,
              inviteCode: user?.care_code || undefined,
            }
          }
        }

        let otherPartyName: string | undefined
        let otherPartyCareCode: string | undefined
        let receiverId: string | undefined
        if (relRes.status === 'fulfilled') {
          const relPayload = relRes.value
          const rel = relPayload.relationship
          if (rel) {
            setCaregiverId(rel.caregiver_id)
            receiverId = String(rel.care_receiver_id)
            // Caregivers see the receiver's name; receivers see their primary caregiver's.
            otherPartyName = user!.role === 'caregiver'
              ? relPayload.care_receiver?.name
              : relPayload.primary_caregiver?.name
            otherPartyCareCode = relPayload.care_receiver?.care_code || undefined
          }
        }

        if (handoverRes.status === 'fulfilled' && handoverRes.value?.handover) {
          const h = handoverRes.value.handover
          if (h.is_active !== false) {
            loadedHandoverInfo = {
              isActive: true,
              targetName: h.to_person_name,
              endDate: h.end_date,
              inviteCode: otherPartyCareCode || user?.care_code || undefined,
            }
          }
        }

        const today = toLocalDateString()
        const yesterdayDate = new Date()
        yesterdayDate.setDate(yesterdayDate.getDate() - 1)
        const yesterday = toLocalDateString(yesterdayDate)

        let takenMedIds = new Set<string>()
        let allLogs: any[] = []
        try {
          // Fetch all medication logs for this care relationship
          const logsRes = await authFetch(
            `/api/medication-logs?care_relationship_id=${currentCrId}`
          )
          if (logsRes.ok) {
            const logsPayload = await logsRes.json()
            allLogs = logsPayload?.logs || []
            takenMedIds = new Set(
              allLogs
                .filter((l: any) => l.date === today && l.taken)
                .map((l: any) => String(l.medication_id))
            )
          }
        } catch {
          // best-effort
        }

        // Group logs by date and by medication for analytics calculations
        const logsByDate = new Map<string, Set<string>>()
        const logsByMed = new Map<string, any[]>()
        for (const log of allLogs) {
          if (log.taken) {
            const d = log.date || (log.created_at ? log.created_at.split('T')[0] : '')
            const mId = String(log.medication_id)
            if (d) {
              if (!logsByDate.has(d)) logsByDate.set(d, new Set())
              logsByDate.get(d)!.add(mId)
            }
            if (!logsByMed.has(mId)) logsByMed.set(mId, [])
            logsByMed.get(mId)!.push(log)
          }
        }

        // Calculate current adherence streak
        let currentStreak = 0
        let checkDate = logsByDate.has(today) ? new Date() : (logsByDate.has(yesterday) ? new Date(yesterdayDate) : null)
        if (checkDate) {
          while (true) {
            const checkStr = toLocalDateString(checkDate)
            if (logsByDate.has(checkStr)) {
              currentStreak++
              checkDate.setDate(checkDate.getDate() - 1)
            } else {
              break
            }
          }
        }

        // Calculate longest adherence streak
        let longestStreak = currentStreak
        let tempStreak = 0
        let prevD: Date | null = null
        for (const dateStr of Array.from(logsByDate.keys()).sort()) {
          const curD = new Date(dateStr)
          if (!prevD) {
            tempStreak = 1
          } else {
            const diffDays = Math.round((curD.getTime() - prevD.getTime()) / (1000 * 60 * 60 * 24))
            if (diffDays === 1) {
              tempStreak++
            } else if (diffDays > 1) {
              tempStreak = 1
            }
          }
          prevD = curD
          if (tempStreak > longestStreak) longestStreak = tempStreak
        }

        setData((prev) => {
          const rawMeds = medsRes.status === 'fulfilled' ? (medsRes.value?.medications || (Array.isArray(medsRes.value) ? medsRes.value : [])) : []
          const totalMedsCount = rawMeds.length || prev.medications.length || 1

          const medsWithTaken = (medsRes.status === 'fulfilled'
            ? rawMeds.map((m: any) => {
              const mId = String(m.id)
              const medLogs = logsByMed.get(mId) || []
              const totalTaken = medLogs.length

              // Calculate per-medication streak
              let medStreak = 0
              let checkMedD = medLogs.some((l: any) => l.date === today)
                ? new Date()
                : (medLogs.some((l: any) => l.date === yesterday) ? new Date(yesterdayDate) : null)
              if (checkMedD) {
                while (true) {
                  const s = toLocalDateString(checkMedD)
                  if (medLogs.some((l: any) => l.date === s)) {
                    medStreak++
                    checkMedD.setDate(checkMedD.getDate() - 1)
                  } else {
                    break
                  }
                }
              }

              const latestLog = medLogs
                .filter((l: any) => l.taken && (l.taken_at || l.date))
                .sort((a: any, b: any) => {
                  const tA = new Date(a.taken_at || a.date).getTime()
                  const tB = new Date(b.taken_at || b.date).getTime()
                  return tB - tA
                })[0]

              const { cleanNotes, meta } = decodeMedicationNotes(m.notes)
              const localMeta = getLocalMedMeta(mId, m.name)
              const prevMed = prev.medications.find(
                (p) => p.id === mId || (p.name && m.name && p.name.toLowerCase() === m.name.toLowerCase())
              )

              const imageUrl = meta.imageUrl || prevMed?.imageUrl || localMeta?.imageUrl
              const color = meta.color || prevMed?.color || localMeta?.color || 'white'
              const shape = meta.shape || prevMed?.shape || localMeta?.shape || 'round'
              const foodInstruction = meta.foodInstruction || prevMed?.foodInstruction || localMeta?.foodInstruction
              const simpleExplanation = m.simple_explanation || meta.simpleExplanation || prevMed?.simpleExplanation || localMeta?.simpleExplanation
              const finalNotes = stripAllMeta(cleanNotes !== undefined ? cleanNotes : (prevMed?.notes || undefined))

              if (imageUrl || color || shape || foodInstruction || simpleExplanation) {
                saveLocalMedMeta(mId, m.name, { imageUrl, color, shape, foodInstruction, simpleExplanation })
              }

              return {
                id: mId,
                name: m.name,
                dosage: m.dosage,
                timeOfDay: m.time_of_day as TimeOfDay,
                time: m.time || undefined,
                notes: finalNotes,
                taken: takenMedIds.has(mId),
                lastUpdated: m.updated_at || m.created_at,
                refillDaysLeft: m.refill_days_left ?? undefined,
                pharmacistNote: m.pharmacist_note || undefined,
                simpleExplanation,
                imageUrl,
                color,
                shape,
                foodInstruction,
                streak: medStreak,
                totalTaken: totalTaken,
                lastTaken: latestLog?.taken_at || latestLog?.date || (takenMedIds.has(mId) ? today : undefined),
              }
            })
            : prev.medications.map((m) => ({
              ...m,
              taken: takenMedIds.has(m.id) || m.taken,
              lastTaken: takenMedIds.has(m.id) ? today : m.lastTaken,
            }))
          )

          // Merge day closures from API with any active dates recorded in medication_logs
          const existingClosures = dayRes.status === 'fulfilled'
            ? (dayRes.value?.closures || []).map((d: any) => ({
              date: d.date,
              closedAt: d.closed_at,
              allTaken: d.all_taken,
              totalMeds: d.total_meds,
              takenCount: d.taken_count,
            }))
            : prev.dayClosures

          const closureDateMap = new Map<string, DayClosure>()
          for (const c of existingClosures) {
            closureDateMap.set(c.date, c)
          }
          for (const [dateStr, takenMedsSet] of logsByDate.entries()) {
            if (!closureDateMap.has(dateStr)) {
              closureDateMap.set(dateStr, {
                date: dateStr,
                closedAt: dateStr,
                allTaken: takenMedsSet.size >= totalMedsCount,
                totalMeds: totalMedsCount,
                takenCount: takenMedsSet.size,
              })
            }
          }
          const mergedClosures = Array.from(closureDateMap.values()).sort((a, b) => b.date.localeCompare(a.date))

          return {
            ...prev,
            medications: medsWithTaken,
            currentStreak: currentStreak || prev.currentStreak,
            longestStreak: longestStreak || prev.longestStreak,
            totalDaysTracked: logsByDate.size || mergedClosures.length || prev.totalDaysTracked,
            timeline: withMedicationNames(timelineRes.status === 'fulfilled'
              ? (timelineRes.value?.events || (Array.isArray(timelineRes.value) ? timelineRes.value : [])).map((e: any) => ({
                id: String(e.id),
                type: e.type as TimelineEventType,
                timestamp: e.created_at,
                medicationId: e.medication_id ? String(e.medication_id) : undefined,
                note: e.note || undefined,
                actor: e.actor_type as any,
              }))
              : prev.timeline, medsWithTaken),
            contextualNotes: notesRes.status === 'fulfilled'
              ? (notesRes.value?.notes || []).map((n: any) => ({
                id: String(n.id),
                text: n.text,
                createdAt: n.created_at,
                linkedTo: n.linked_type
                  ? { type: n.linked_type, id: n.linked_medication_id ? String(n.linked_medication_id) : undefined }
                  : undefined,
                fadingAt: new Date(new Date(n.created_at).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
              }))
              : prev.contextualNotes,
            wellnessEntries: wellnessRes.status === 'fulfilled'
              ? (wellnessRes.value.entries || []).map((w: any) => ({
                id: String(w.id),
                date: w.date,
                level: (w.level === 'not_great' ? 'notGreat' : w.level) as WellnessLevel,
                note: w.note || undefined,
                timestamp: w.created_at || w.date,
                isRead: false,
              }))
              : prev.wellnessEntries,
            dayClosures: mergedClosures,
            messages: msgsRes.status === 'fulfilled'
              ? (msgsRes.value?.messages || (Array.isArray(msgsRes.value) ? msgsRes.value : [])).map((m: any) => ({
                id: String(m.id),
                // Sender side comes from who sent it, so with several
                // caregivers another caregiver's message is still "caregiver".
                from: (m.from_user_id === userId
                  ? (user!.role === 'caregiver' ? 'caregiver' : 'careReceiver')
                  : (String(m.from_user_id) === receiverId ? 'careReceiver' : 'caregiver')) as any,
                senderName: m.from_user_id === userId ? undefined : (m.from_name || undefined),
                text: m.text,
                timestamp: m.created_at,
                isRead: !!m.is_read,
                isQuickMessage: false,
              })).reverse()
              : prev.messages,
            emergencyContacts: contactsRes.status === 'fulfilled'
              ? (contactsRes.value?.contacts || (Array.isArray(contactsRes.value) ? contactsRes.value : [])).map((c: any) => ({
                id: String(c.id),
                name: c.name,
                relationship: c.relationship || '',
                phone: c.phone,
                isPrimary: Boolean(c.is_primary ?? c.isPrimary),
              }))
              : prev.emergencyContacts,
            lastFineCheckIn: (() => {
              const todayFineEvent = timelineRes.status === 'fulfilled'
                ? (timelineRes.value.events || []).find(
                    (e: any) => (e.type === 'fine_check_in' || e.type === 'wellness_logged') && toLocalDateString(e.created_at) === today
                  )
                : undefined
              const todayWellnessEntry = wellnessRes.status === 'fulfilled'
                ? (wellnessRes.value.entries || []).find((w: any) => w.date === today)
                : undefined
              return todayFineEvent?.created_at || (todayWellnessEntry ? (todayWellnessEntry.created_at || todayWellnessEntry.date) : prev.lastFineCheckIn)
            })(),
            ...(user!.role === 'caregiver'
              ? {
                  careReceiver: {
                    name: otherPartyName || 'Care Receiver',
                    careCode: otherPartyCareCode,
                    preferVoiceConfirm: false
                  },
                  caregiver: prev.caregiver ? {
                    ...prev.caregiver,
                    name: user!.name || prev.caregiver.name,
                    handover: {
                      ...loadedHandoverInfo,
                      inviteCode: otherPartyCareCode || loadedHandoverInfo.inviteCode || user?.care_code,
                    },
                  } : {
                    name: user!.name || 'Caregiver',
                    setupComplete: true,
                    roleStatus: 'active' as CareRoleStatus,
                    handover: {
                      ...loadedHandoverInfo,
                      inviteCode: otherPartyCareCode || loadedHandoverInfo.inviteCode || user?.care_code,
                    },
                  }
                }
              : {
                  caregiver: prev.caregiver ? {
                    ...prev.caregiver,
                    name: otherPartyName || prev.caregiver.name,
                    handover: loadedHandoverInfo,
                  } : (otherPartyName ? {
                    name: otherPartyName,
                    setupComplete: true,
                    roleStatus: 'active' as CareRoleStatus,
                    handover: loadedHandoverInfo,
                  } : null)
                }
            ),
          }
        })
      } catch (err) {
        console.error('[Sahay] Failed to load data from API, using fallback:', err)
      } finally {
        setIsDataLoading(false)
      }
    }
    loadData()
  }, [user?.care_relationship_id, user?.id, user?.role])

  /**
   * Sets the user role in application state.
   */
  const setUserRole = useCallback((role: UserRole) => {
    setData((prev) => ({ ...prev, userRole: role }))
  }, [])

  /**
   * Updates the caregiver's profile in local state.
   */
  const setCaregiver = useCallback((profile: CaregiverProfile) => {
    setData((prev) => ({ ...prev, caregiver: profile }))
  }, [])

  /**
   * Updates the care receiver's profile in local state.
   */
  const setCareReceiver = useCallback((profile: CareReceiverProfile) => {
    setData((prev) => ({ ...prev, careReceiver: profile }))
  }, [])

  /**
   * Updates the caregiver's availability status both locally and in the DB.
   */
  const updateCaregiverStatus = useCallback(
    (status: CareRoleStatus, awayUntil?: string) => {
      setData((prev) => ({
        ...prev,
        caregiver: prev.caregiver
          ? { ...prev.caregiver, roleStatus: status, awayUntil }
          : null,
      }))
      const crId = getCareRelId()
      if (crId) {
        safeApiCall(() =>
          api.careRelationships.update(crId, {
            caregiver_status: status,
            away_until: awayUntil || null,
          })
        )
      }
    },
    [getCareRelId]
  )

  /**
   * Sets the times of day when the care receiver is independent.
   */
  const setCareReceiverIndependence = useCallback((times: TimeOfDay[]) => {
    setData((prev) => ({
      ...prev,
      careReceiver: prev.careReceiver
        ? { ...prev.careReceiver, independentTimes: times }
        : null,
    }))
    const crId = getCareRelId()
    if (crId) {
      safeApiCall(() =>
        api.careRelationships.update(crId, {
          independent_times: times,
        })
      )
    }
  }, [getCareRelId])

  /**
   * Adds a new medication to the tracking list and syncs with the API.
   */
  const addMedication = useCallback(
    (med: Omit<Medication, 'id' | 'taken' | 'lastUpdated'>) => {
      const tempId = generateId()
      const newMed: Medication = {
        ...med,
        id: tempId,
        taken: false,
        lastUpdated: new Date().toISOString(),
      }
      saveLocalMedMeta(tempId, med.name, {
        imageUrl: med.imageUrl,
        color: med.color,
        shape: med.shape,
        foodInstruction: med.foodInstruction,
        simpleExplanation: med.simpleExplanation,
      })
      setData((prev) => ({
        ...prev,
        medications: [...prev.medications, newMed],
      }))

      const crId = getCareRelId()
      if (crId) {
        safeApiCall(async () => {
          const encodedNotes = encodeMedicationNotes(med.notes, {
            imageUrl: med.imageUrl,
            color: med.color,
            shape: med.shape,
            foodInstruction: med.foodInstruction,
            simpleExplanation: med.simpleExplanation,
          })
          const res = await api.medications.create({
            care_relationship_id: crId,
            name: med.name,
            dosage: med.dosage,
            time_of_day: med.timeOfDay,
            time: med.time,
            notes: encodedNotes,
            simple_explanation: med.simpleExplanation,
            refill_days_left: med.refillDaysLeft,
            pharmacist_note: med.pharmacistNote,
          })
          if (res?.medication?.id) {
            const realId = String(res.medication.id)
            saveLocalMedMeta(realId, med.name, {
              imageUrl: med.imageUrl,
              color: med.color,
              shape: med.shape,
              foodInstruction: med.foodInstruction,
              simpleExplanation: med.simpleExplanation,
            })
            setData((prev) => ({
              ...prev,
              medications: prev.medications.map((m) =>
                m.id === tempId ? { ...m, id: realId } : m
              ),
            }))
            broadcastCareSync('medication_change', { action: 'add', id: res.medication.id })
          }
          return res
        })
      }
    },
    [getCareRelId, broadcastCareSync]
  )

  /**
   * Updates an existing medication's details and syncs with the API.
   */
  const updateMedication = useCallback(
    (id: string, updates: Partial<Omit<Medication, 'id'>>) => {
      const existing = data.medications.find((m) => m.id === id)
      const merged = { ...existing, ...updates }
      const doseNote =
        existing && updates.dosage !== undefined && updates.dosage !== existing.dosage
          ? `${existing.dosage} changed to ${updates.dosage}`
          : undefined
      saveLocalMedMeta(id, merged.name || '', {
        imageUrl: merged.imageUrl,
        color: merged.color,
        shape: merged.shape,
        foodInstruction: merged.foodInstruction,
        simpleExplanation: merged.simpleExplanation,
      })
      setData((prev) => ({
        ...prev,
        medications: prev.medications.map((med) =>
          med.id === id
            ? { ...med, ...updates, lastUpdated: new Date().toISOString() }
            : med
        ),
        lastChangeNotifiedAt: new Date().toISOString(),
      }))

      const dbUpdates: Record<string, any> = {}
      if (updates.name !== undefined) dbUpdates.name = updates.name
      if (updates.dosage !== undefined) dbUpdates.dosage = updates.dosage
      if (updates.timeOfDay !== undefined) dbUpdates.time_of_day = updates.timeOfDay
      if (updates.time !== undefined) dbUpdates.time = updates.time
      if (updates.simpleExplanation !== undefined) dbUpdates.simple_explanation = updates.simpleExplanation
      if (updates.refillDaysLeft !== undefined) dbUpdates.refill_days_left = updates.refillDaysLeft
      if (updates.pharmacistNote !== undefined) dbUpdates.pharmacist_note = updates.pharmacistNote

      const notesToEncode = updates.notes !== undefined ? updates.notes : existing?.notes
      dbUpdates.notes = encodeMedicationNotes(notesToEncode, {
        imageUrl: merged.imageUrl,
        color: merged.color,
        shape: merged.shape,
        foodInstruction: merged.foodInstruction,
        simpleExplanation: merged.simpleExplanation,
      })

      if (Object.keys(dbUpdates).length > 0) {
        safeApiCall(async () => {
          const res = await api.medications.update(id, dbUpdates)
          broadcastCareSync('medication_change', { action: 'update', id })
          if (doseNote && crIdRef.current) {
            await api.timeline.create({
              care_relationship_id: crIdRef.current,
              type: 'dose_changed',
              note: doseNote,
              medication_id: id,
            })
          }
          return res
        })
      }
    },
    [broadcastCareSync, data.medications]
  )

  /**
   * Removes a medication from the list.
   */
  const removeMedication = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      medications: prev.medications.filter((med) => med.id !== id),
      lastChangeNotifiedAt: new Date().toISOString(),
    }))
    safeApiCall(async () => {
      const res = await api.medications.remove(id)
      broadcastCareSync('medication_change', { action: 'remove', id })
      return res
    })
  }, [broadcastCareSync])

  /**
   * Marks a medication as taken or skipped and triggers corresponding API calls and notifications.
   */
  const markMedicationTaken = useCallback((id: string, taken: boolean) => {
    const med = data.medications.find((m) => m.id === id)

    setData((prev) => {
      const newTimeline: TimelineEvent = {
        id: generateId(),
        type: taken ? 'medication_taken' : 'medication_skipped',
        timestamp: new Date().toISOString(),
        medicationId: id,
        medicationName: med?.name,
        actor: prev.userRole === 'caregiver' ? 'caregiver' : 'careReceiver',
      }
      return {
        ...prev,
        medications: prev.medications.map((m) =>
          m.id === id
            ? { ...m, taken, lastUpdated: new Date().toISOString() }
            : m
        ),
        timeline: [...prev.timeline, newTimeline],
      }
    })

    if (taken) {
      safeApiCall(async () => {
        const res = await api.medications.take(id)
        broadcastCareSync('intake_change', { id, taken: true })
        return res
      })

      if (caregiverId) {
        const medName = med?.name || 'Medicine'
        const careReceiverName = data.careReceiver?.name || 'Care Receiver'
        safeApiCall(() => api.notifications.notifyCaregivers({
          care_relationship_id: crIdRef.current,
          type: 'medication_taken',
          title: 'Medication Taken',
          body: `${careReceiverName} took ${medName}`
        }))
        showNotification('Medication Taken', `Notified caregiver that you took ${medName}`)

        // If stock is low (<= 3 days left), notify caregiver for refill planning
        if (med?.refillDaysLeft !== undefined && med.refillDaysLeft <= 3) {
          safeApiCall(() => api.notifications.notifyCaregivers({
            care_relationship_id: crIdRef.current,
            type: 'refill_warning',
            title: 'Refill needed soon',
            body: `${medName} has only ${med.refillDaysLeft} days of supply left for ${careReceiverName}.`
          }))
        }
      }
    } else {
      safeApiCall(async () => {
        const res = await api.medications.skip(id)
        broadcastCareSync('intake_change', { id, taken: false })
        return res
      })
    }
  }, [getUserId, caregiverId, data.careReceiver?.name, data.medications, broadcastCareSync])

  /**
   * Updates the refill countdown for a medication.
   */
  const updateRefillStatus = useCallback((id: string, daysLeft: number) => {
    setData((prev) => ({
      ...prev,
      medications: prev.medications.map((med) =>
        med.id === id
          ? { ...med, refillDaysLeft: daysLeft, lastUpdated: new Date().toISOString() }
          : med
      ),
    }))
    safeApiCall(() => api.medications.update(id, { refill_days_left: daysLeft }))
  }, [])

  /**
   * Adds a general event to the care timeline.
   */
  const addTimelineEvent = useCallback(
    (type: TimelineEventType, medicationId?: string, note?: string) => {
      const med = medicationId
        ? data.medications.find((m) => m.id === medicationId)
        : undefined
      const newEvent: TimelineEvent = {
        id: generateId(),
        type,
        timestamp: new Date().toISOString(),
        medicationId,
        medicationName: med?.name,
        note,
        actor: data.userRole === 'caregiver' ? 'caregiver' : 'careReceiver',
      }
      setData((prev) => ({
        ...prev,
        timeline: [...prev.timeline, newEvent],
      }))
    },
    [data.medications, data.userRole]
  )

  /**
   * Adds a short-term contextual note linked to a day or medication.
   */
  const addContextualNote = useCallback(
    (text: string, linkedTo?: { type: 'medication' | 'day'; id?: string }) => {
      const now = new Date()
      const fadingAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
      const tempId = generateId()
      const newNote: ContextualNote = {
        id: tempId,
        text,
        createdAt: now.toISOString(),
        linkedTo,
        fadingAt: fadingAt.toISOString(),
      }
      setData((prev) => ({
        ...prev,
        contextualNotes: [...(prev.contextualNotes || []), newNote],
      }))

      const crId = getCareRelId()
      if (crId) {
        safeApiCall(async () => {
          const res = await api.notes.create({
            care_relationship_id: crId,
            text,
            linked_type: linkedTo?.type || 'day',
            linked_medication_id: linkedTo?.id,
          })
          if (res?.note?.id) {
            setData((prev) => ({
              ...prev,
              contextualNotes: (prev.contextualNotes || []).map((n) =>
                n.id === tempId ? { ...n, id: String(res.note.id) } : n
              ),
            }))
          }
        })
      }
    },
    [getCareRelId, getUserId]
  )

  /**
   * Deletes a contextual note.
   */
  const removeContextualNote = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      contextualNotes: prev.contextualNotes.filter((n) => n.id !== id),
    }))
    safeApiCall(() => api.notes.remove(id))
  }, [])

  /**
   * Updates the pharmacist's contact details.
   */
  const updatePharmacist = useCallback((contact: PharmacistContact) => {
    setData((prev) => ({
      ...prev,
      pharmacist: { ...prev.pharmacist, ...contact },
    }))
  }, [])

  /**
   * Adds a note from the pharmacist about a specific medication.
   */
  const addPharmacistNote = useCallback((medicationId: string, note: string) => {
    setData((prev) => {
      const newEvent: TimelineEvent = {
        id: generateId(),
        type: 'refill_noted',
        timestamp: new Date().toISOString(),
        medicationId,
        medicationName: prev.medications.find((m) => m.id === medicationId)?.name,
        note,
        actor: 'pharmacist',
      }
      return {
        ...prev,
        medications: prev.medications.map((med) =>
          med.id === medicationId
            ? { ...med, pharmacistNote: note, lastUpdated: new Date().toISOString() }
            : med
        ),
        timeline: [...prev.timeline, newEvent],
      }
    })
    safeApiCall(() => api.medications.update(medicationId, { pharmacist_note: note }))
  }, [])

  /**
   * Closes the care day and records a summary of medication adherence.
   */
  const closeDay = useCallback(() => {
    const today = toLocalDateString()
    setData((prev) => {
      const takenCount = prev.medications.filter((m) => m.taken).length
      const newClosure: DayClosure = {
        date: today,
        closedAt: new Date().toISOString(),
        allTaken: takenCount === prev.medications.length,
        totalMeds: prev.medications.length,
        takenCount,
      }
      const newEvent: TimelineEvent = {
        id: generateId(),
        type: 'day_closed',
        timestamp: new Date().toISOString(),
        note: `Day closed with ${takenCount}/${prev.medications.length} taken`,
        actor: 'caregiver',
      }

      const crId = getCareRelId()
      if (crId) {
        safeApiCall(() =>
          api.day.close({
            care_relationship_id: crId,
            all_taken: takenCount === prev.medications.length,
            total_meds: prev.medications.length,
            taken_count: takenCount,
          })
        )
      }

      return {
        ...prev,
        // Auto-decrement refill countdown by 1 day for medications taken today
        medications: prev.medications.map((m) => ({
          ...m,
          refillDaysLeft:
            m.taken && m.refillDaysLeft !== undefined && m.refillDaysLeft > 0
              ? m.refillDaysLeft - 1
              : m.refillDaysLeft,
        })),
        dayClosures: [...prev.dayClosures, newClosure],
        timeline: [...prev.timeline, newEvent],
      }
    })
  }, [getCareRelId, getUserId])

  /**
   * Returns true if the care day has been closed.
   */
  const isDayClosed = useCallback(() => {
    const today = toLocalDateString()
    return (data.dayClosures || []).some((c) => c.date === today)
  }, [data.dayClosures])

  /**
   * Pure getter that determines if the caregiver should be prompted to check in.
   */
  const getSuggestedCheckIn = useCallback(() => {
    if (data.userRole !== 'caregiver') return null
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const yesterdayStr = toLocalDateString(yesterday)
    const yesterdayClosure = (data.dayClosures || []).find((c) => c.date === yesterdayStr)

    if (yesterdayClosure && yesterdayClosure.totalMeds > 0 && yesterdayClosure.takenCount === 0) {
      return "Would you like to check in?"
    }

    if (data.medications.length === 0) return null
    const now = new Date()
    const hour = now.getHours()
    if (hour < 9 || hour > 20) return null
    if (data.lastCheckInSuggestion) {
      const lastSuggestion = new Date(data.lastCheckInSuggestion)
      const hoursSince = (now.getTime() - lastSuggestion.getTime()) / (1000 * 60 * 60)
      if (hoursSince < 8) return null
    }
    if (data.caregiver?.roleStatus === 'away') return null

    const pendingMeds = data.medications.filter((m) => !m.taken)
    if (pendingMeds.length === 0) return null

    const careReceiverName = data.careReceiver?.name || 'them'
    return `You might want to check in with ${careReceiverName}`
  }, [data])

  /**
   * Dismisses the check-in suggestion and updates the cooldown timer.
   */
  const dismissCheckInSuggestion = useCallback(() => {
    setData((prev) => ({
      ...prev,
      lastCheckInSuggestion: new Date().toISOString(),
    }))
  }, [])

  /**
   * Adds a new emergency contact and syncs with the API.
   */
  const addEmergencyContact = useCallback(
    (contact: Omit<EmergencyContact, 'id'>) => {
      const tempId = generateId()
      const newContact: EmergencyContact = { ...contact, id: tempId }
      setData((prev) => ({
        ...prev,
        emergencyContacts: [...(prev.emergencyContacts || []), newContact],
      }))

      const crId = getCareRelId()
      if (crId) {
        safeApiCall(async () => {
          const res = await api.emergencyContacts.create({
            care_relationship_id: crId,
            name: contact.name,
            phone: contact.phone,
            relationship: contact.relationship,
            is_primary: contact.isPrimary,
          })
          setData((prev) => ({
            ...prev,
            emergencyContacts: (prev.emergencyContacts || []).map((c) =>
              c.id === tempId && res?.contact?.id ? { ...c, id: String(res.contact.id) } : c
            ),
          }))
        })
      }
    },
    [getCareRelId]
  )

  /**
   * Removes an emergency contact.
   */
  const removeEmergencyContact = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      emergencyContacts: (prev.emergencyContacts || []).filter((c) => c.id !== id),
    }))
    safeApiCall(() => api.emergencyContacts.remove(id))
  }, [])

  /**
   * Sets a specific emergency contact as the primary one.
   */
  const setPrimaryContact = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      emergencyContacts: (prev.emergencyContacts || []).map((c) => ({
        ...c,
        isPrimary: c.id === id,
      })),
    }))
  }, [])

  /**
   * Logs a daily wellness entry.
   */
  const logWellness = useCallback((level: WellnessLevel, note?: string) => {
    const today = toLocalDateString()
    const now = new Date().toISOString()
    const tempId = generateId()
    const normalizedLevel: WellnessLevel = level === ('not_great' as any) ? 'notGreat' : level
    const newEntry: WellnessEntry = {
      id: tempId,
      date: today,
      level: normalizedLevel,
      note,
      timestamp: now,
    }
    setData((prev) => {
      const filtered = (prev.wellnessEntries || []).filter((e) => e.date !== today)
      return {
        ...prev,
        lastFineCheckIn: now,
        wellnessEntries: [newEntry, ...filtered],
      }
    })

    const crId = getCareRelId()
    if (crId) {
      safeApiCall(async () => {
        const res = await api.wellness.log({
          care_relationship_id: crId,
          level: normalizedLevel === 'notGreat' ? 'not_great' : normalizedLevel,
          note,
        })
        setData((prev) => ({
          ...prev,
          wellnessEntries: (prev.wellnessEntries || []).map((e) =>
            e.id === tempId ? { ...e, id: String(res.entry.id) } : e
          ),
        }))
        broadcastCareSync('wellness_change', { date: today, level: normalizedLevel, note })
      })
    }
  }, [getCareRelId, getUserId, broadcastCareSync])

  /**
   * Retrieves the wellness entry for today.
   */
  const getTodayWellness = useCallback(() => {
    const today = toLocalDateString()
    const directEntry = (data.wellnessEntries || []).find((e) => e.date === today)
    if (directEntry) {
      return {
        ...directEntry,
        level: (directEntry.level === ('not_great' as any) ? 'notGreat' : directEntry.level) as WellnessLevel,
      }
    }

    if (data.lastFineCheckIn && toLocalDateString(data.lastFineCheckIn) === today) {
      return {
        id: 'today-fine-checkin',
        date: today,
        level: 'great' as WellnessLevel,
        note: 'Checked in as doing fine',
        timestamp: data.lastFineCheckIn,
      }
    }

    const fineEvent = (data.timeline || []).find(
      (e) => (e.type === 'fine_check_in' || e.type === 'wellness_logged') && toLocalDateString(e.timestamp) === today
    )
    if (fineEvent) {
      let inferredLevel: WellnessLevel = 'great'
      const noteLower = (fineEvent.note || '').toLowerCase()
      if (noteLower.includes('not_great') || noteLower.includes('notgreat') || noteLower.includes('not great')) {
        inferredLevel = 'notGreat'
      } else if (noteLower.includes('okay')) {
        inferredLevel = 'okay'
      }
      return {
        id: fineEvent.id,
        date: today,
        level: inferredLevel,
        note: fineEvent.note || 'Checked in as doing fine',
        timestamp: fineEvent.timestamp,
      }
    }

    return null
  }, [data.wellnessEntries, data.lastFineCheckIn, data.timeline])

  /**
   * Retrieves a trend of recent wellness entries.
   */
  const getWellnessTrend = useCallback(() => {
    const entries = [...(data.wellnessEntries || [])]
    const today = toLocalDateString()
    const hasToday = entries.some((e) => e.date === today)
    if (!hasToday && data.lastFineCheckIn && toLocalDateString(data.lastFineCheckIn) === today) {
      entries.push({
        id: 'today-fine-checkin',
        date: today,
        level: 'great',
        note: 'Checked in as doing fine',
        timestamp: data.lastFineCheckIn,
      })
    }
    return entries
      .map((e) => ({
        ...e,
        level: (e.level === ('not_great' as any) ? 'notGreat' : e.level) as WellnessLevel,
      }))
      .sort((a, b) => new Date(b.timestamp || b.date).getTime() - new Date(a.timestamp || a.date).getTime())
  }, [data.wellnessEntries, data.lastFineCheckIn])

  /**
   * Sends a message to the other party in the care relationship.
   */
  const sendMessage = useCallback(
    async (text: string, isQuickMessage = false): Promise<boolean> => {
      const tempId = generateId()
      const newMessage: CareMessage = {
        id: tempId,
        from: data.userRole === 'caregiver' ? 'caregiver' : 'careReceiver',
        text,
        timestamp: new Date().toISOString(),
        isRead: false,
        isQuickMessage,
      }
      setData((prev) => ({
        ...prev,
        messages: [...(prev.messages || []), newMessage],
      }))

      const crId = getCareRelId()
      if (!crId) return false
      const saved = await safeApiCall(async () => {
        const res = await api.messages.send({
          care_relationship_id: crId,
          text,
        })
        if (res?.data?.id) {
          setData((prev) => ({
            ...prev,
            messages: (prev.messages || []).map((m) =>
              m?.id === tempId ? { ...m, id: String(res.data.id) } : m
            ),
          }))
        }
        return true
      })
      return saved === true
    },
    [data.userRole, getCareRelId, getUserId]
  )

  /**
   * Marks a message as read.
   */
  const markMessageRead = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      messages: (prev.messages || []).map((m) =>
        m.id === id ? { ...m, isRead: true } : m
      ),
    }))
    safeApiCall(() => api.messages.markRead(id))
  }, [])

  /**
   * Calculates the total count of unread messages from the other party.
   */
  const getUnreadCount = useCallback(() => {
    const myRole = data.userRole
    // senderName is only set on messages someone else sent (e.g. another caregiver).
    return (data.messages || []).filter(
      (m) => !m.isRead && (m.from !== myRole || !!m.senderName)
    ).length
  }, [data.messages, data.userRole])

  /**
   * Pure getter that calculates adherence rates for the last 7 days.
   */
  const getWeeklyAdherence = useCallback(() => {
    const today = toLocalDateString()
    const days: { day: string; taken: number; total: number }[] = []
    const totalMeds = data.medications.length || 1

    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const dateStr = toLocalDateString(d)
      const closure = (data.dayClosures || []).find((c) => c.date === dateStr)

      let taken = closure?.takenCount ?? 0

      // If it's today and not closed, check currently taken medications
      if (dateStr === today) {
        const todayTaken = (data.medications || []).filter((m) => m.taken).length
        taken = Math.max(taken, todayTaken)
      }

      // If taken is still 0, check timeline events for that date
      if (taken === 0) {
        const timelineMeds = new Set<string>()
        for (const e of data.timeline || []) {
          if (e.type === 'medication_taken' && toLocalDateString(e.timestamp) === dateStr) {
            if (e.medicationId) timelineMeds.add(e.medicationId)
          }
        }
        if (timelineMeds.size > 0) {
          taken = timelineMeds.size
        }
      }

      days.push({
        day: d.toLocaleDateString('en', { weekday: 'short' }),
        taken,
        total: closure?.totalMeds || totalMeds,
      })
    }
    return days
  }, [data.dayClosures, data.medications, data.timeline])

  /**
   * Pure getter that retrieves stats for a specific medication.
   */
  const getMedicationStats = useCallback(
    (medId: string) => {
      const med = data.medications.find((m) => m.id === medId)
      const timelineCount = (data.timeline || []).filter(
        (e) => e.type === 'medication_taken' && String(e.medicationId) === String(medId)
      ).length
      const total = med?.totalTaken || timelineCount || (med?.taken ? 1 : 0)
      const totalDays = data.dayClosures.length || data.totalDaysTracked || 1
      const adherenceRate = Math.min(100, Math.round((total / totalDays) * 100))

      return {
        streak: med?.streak || (med?.taken ? 1 : 0),
        total,
        adherenceRate,
        lastTaken: med?.lastTaken,
      }
    },
    [data.medications, data.timeline, data.dayClosures, data.totalDaysTracked]
  )

  /**
   * Resets the global application state.
   */
  const resetApp = useCallback(() => {
    setData(defaultAppData)
  }, [])

  /**
   * Triggers a safety check. If manual, notifies the caregiver.
   */
  const triggerSafetyCheck = useCallback((by: 'motion' | 'manual') => {
    setData((prev) => {
      const newEvent: TimelineEvent = {
        id: generateId(),
        type: 'safety_check_triggered',
        timestamp: new Date().toISOString(),
        note: `Safety check triggered by ${by}`,
        actor: 'careReceiver',
      }
      return {
        ...prev,
        safetyCheck: {
          status: 'pending_check',
          lastTriggered: new Date().toISOString(),
          triggeredBy: by,
        },
        timeline: [...prev.timeline, newEvent],
      }
    })
    const crId = getCareRelId()
    if (crId) {
      safeApiCall(() => api.safetyCheck.trigger(crId))
    }
    if (caregiverId && by === 'manual') {
      showNotification('Safety Check', 'Safety check initiated.')
    }
  }, [getCareRelId, caregiverId])

  /**
   * Dismisses an active safety check and notifies the backend.
   */
  const dismissSafetyCheck = useCallback(() => {
    stopCaregiverEmergencySiren()
    stopHeartbeatPulse()
    setData((prev) => {
      const newEvent: TimelineEvent = {
        id: generateId(),
        type: 'safety_check_dismissed',
        timestamp: new Date().toISOString(),
        note: 'Care receiver confirmed they are okay',
        actor: 'careReceiver',
      }
      return {
        ...prev,
        safetyCheck: { ...prev.safetyCheck, status: 'idle' },
        timeline: [...prev.timeline, newEvent],
      }
    })

    const crId = getCareRelId()
    if (crId && data.safetyCheck.lastTriggered) {
      safeApiCall(async () => {
        const checkId = await resolveSafetyCheckId(crId, data.safetyCheck.lastTriggered!)
        if (checkId) {
          await api.safetyCheck.dismiss(checkId)
        }
      })
    }
  }, [getCareRelId, data.safetyCheck])

  /**
   * Escalates a safety check to the caregiver via system notification.
   */
  const escalateSafetyCheck = useCallback(() => {
    setData((prev) => {
      const newEvent: TimelineEvent = {
        id: generateId(),
        type: 'safety_check_escalated',
        timestamp: new Date().toISOString(),
        note: 'Safety check escalated to caregiver due to no response',
        actor: 'careReceiver',
      }
      return {
        ...prev,
        safetyCheck: { ...prev.safetyCheck, status: 'escalating' },
        timeline: [...prev.timeline, newEvent],
      }
    })

    if (caregiverId) {
      safeApiCall(() => api.notifications.notifyCaregivers({
        care_relationship_id: crIdRef.current,
        type: 'safety_alert',
        title: 'Emergency Alert',
        body: `Safety check escalated! ${data.careReceiver?.name || 'Care Receiver'} needs attention.`
      }))
      showNotification('Emergency Alert', 'Caregiver has been notified of your situation. Hang tight.')
    }
  }, [caregiverId, data.careReceiver?.name])

  /**
   * Marks the daily wellness check-in as complete and notifies the caregiver.
   */
  const completeDailyCheckIn = useCallback(() => {
    const now = new Date().toISOString()
    logWellness('great', 'Checked in as doing fine')

    setData((prev) => {
      const newEvent: TimelineEvent = {
        id: generateId(),
        type: 'fine_check_in',
        timestamp: now,
        actor: 'careReceiver',
      }
      return {
        ...prev,
        lastFineCheckIn: now,
        timeline: [...prev.timeline, newEvent],
      }
    })

    if (caregiverId) {
      safeApiCall(() => api.notifications.notifyCaregivers({
        care_relationship_id: crIdRef.current,
        type: 'wellness_reminder',
        title: 'Check-in Complete',
        body: `${data.careReceiver?.name || 'Care Receiver'} checked in as fine.`
      }))
      showNotification('Check-in Complete', 'Thanks for checking in! Caregiver updated.')
    }
  }, [caregiverId, data.careReceiver?.name, logWellness, showNotification])

  /**
   * Sends an urgent help request to the caregiver and persists it in the database.
   */
  const requestHelp = useCallback(() => {
    const tempId = generateId()
    const now = new Date().toISOString()
    const eventNote = `${data.careReceiver?.name || 'Care Receiver'} requested help`

    const newEvent: TimelineEvent = {
      id: tempId,
      type: 'help_requested',
      timestamp: now,
      actor: 'careReceiver',
      note: eventNote,
    }

    setData((prev) => ({ ...prev, timeline: [newEvent, ...prev.timeline] }))

    const attempt = ++helpAttemptRef.current
    const crId = user?.care_relationship_id
    if (!crId) {
      setHelpDelivery('not_linked')
      return
    }

    // Keep trying until the server has the SOS, or it is resolved here. The
    // screen must never say it was sent before that.
    const deliver = async () => {
      setHelpDelivery('sending')
      let savedId: string | undefined
      let savedAt = now
      while (helpAttemptRef.current === attempt) {
        try {
          const res = await withTimeout(
            api.timeline.create({ care_relationship_id: crId, type: 'help_requested', note: eventNote }),
            HELP_TIMEOUT_MS
          )
          if (!res?.event?.id) throw new Error('SOS was not saved')
          savedId = String(res.event.id)
          savedAt = res.event.created_at || new Date().toISOString()
          break
        } catch (err) {
          console.warn('[Sahay SOS] not sent, retrying', err)
          if (helpAttemptRef.current !== attempt) return
          setHelpDelivery('failed')
          await new Promise((resolve) => setTimeout(resolve, HELP_RETRY_MS))
        }
      }
      if (!savedId) return

      if (helpAttemptRef.current !== attempt) {
        // Resolved on this phone while the request was on its way.
        const id = savedId
        safeApiCall(() => api.timeline.resolve(id, `${eventNote} (resolved)`, crId))
        return
      }

      const saved: TimelineEvent = { ...newEvent, id: savedId, timestamp: savedAt }
      setData((prev) => ({
        ...prev,
        timeline: [saved, ...prev.timeline.filter((e) => e.id !== tempId && e.id !== saved.id)],
      }))
      setHelpDelivery('sent')
      showNotification('Help requested', 'Your caregiver has been alerted.')

      safeApiCall(() => api.notifications.notifyCaregivers({
        care_relationship_id: crId,
        type: 'safety_alert',
        title: 'Help Requested',
        body: `${data.careReceiver?.name || 'Care Receiver'} requested help.`
      }))
    }
    void deliver()
  }, [data.careReceiver?.name, user?.care_relationship_id])

  /**
   * Resolves an active help request across devices by updating the database.
   */
  const resolveHelpRequest = useCallback(async (eventId?: string) => {
    // Immediately stop sirens and heartbeat audio alarms
    stopCaregiverEmergencySiren()
    stopHeartbeatPulse()
    helpAttemptRef.current++
    setHelpDelivery('idle')

    const crId = getCareRelId()

    const targets = data.timeline.filter((e) =>
      eventId ? e.id === eventId : e.type === 'help_requested' && !e.note?.includes('resolved')
    )

    // Optimistically resolve all matching unresolved help_requested events in local state
    // and reset any active escalating safety check
    setData((prev) => ({
      ...prev,
      timeline: prev.timeline.map((e) => {
        if (eventId ? e.id === eventId : (e.type === 'help_requested' && !e.note?.includes('resolved'))) {
          return {
            ...e,
            note: e.note ? (e.note.includes('resolved') ? e.note : `${e.note} (resolved)`) : 'resolved',
          }
        }
        return e
      }),
      safetyCheck: {
        ...prev.safetyCheck,
        status: 'idle',
        triggeredAt: null,
        lastPromptedAt: null,
      },
    }))

    broadcastCareSync('sos_resolved', { resolvedAt: new Date().toISOString() })
    if (targets.length === 0) {
      safeApiCall(() => api.timeline.resolve(undefined, 'resolved', crId))
    }
    for (const e of targets) {
      const note = e.note
        ? (e.note.includes('resolved') ? e.note : `${e.note} (resolved)`)
        : 'resolved'
      safeApiCall(() => api.timeline.resolve(e.id, note, crId))
    }
  }, [data.timeline, getCareRelId, broadcastCareSync])

  /**
   * Broadcasts an overdue dose alert to caregivers and creates a high-priority notification.
   */
  const reportOverdueDose = useCallback(
    (medicationId: string, delayMinutes: number) => {
      const med = data.medications.find((m) => m.id === medicationId)
      if (!med) return

      broadcastCareSync('dose_overdue', { id: medicationId, delayMinutes })

      if (caregiverId) {
        const careReceiverName = data.careReceiver?.name || 'Care Receiver'
        safeApiCall(() =>
          api.notifications.notifyCaregivers({
            care_relationship_id: crIdRef.current,
            type: 'safety_alert',
            title: 'Missed dose',
            body: `${careReceiverName} has not confirmed ${med.name} (${med.dosage}). Scheduled ${delayMinutes}m ago.`,
          })
        )
      }
    },
    [caregiverId, data.careReceiver?.name, data.medications, broadcastCareSync]
  )

  /**
   * Initiates a care handover to another designated person.
   */
  const startHandover = useCallback((targetName: string, endDate: string, secondaryEmail?: string, inviteCode?: string) => {
    setData((prev) => {
      const newEvent: TimelineEvent = {
        id: generateId(),
        type: 'handover_started',
        timestamp: new Date().toISOString(),
        note: `Handed over care to ${targetName}${secondaryEmail ? ` (${secondaryEmail})` : ''} until ${new Date(endDate).toLocaleDateString()}`,
        actor: 'caregiver',
      }
      return {
        ...prev,
        caregiver: prev.caregiver ? {
          ...prev.caregiver,
          handover: { isActive: true, targetName, endDate, secondaryEmail, inviteCode }
        } : {
          name: user?.name || 'Caregiver',
          setupComplete: true,
          roleStatus: 'active',
          handover: { isActive: true, targetName, endDate, secondaryEmail, inviteCode }
        },
        timeline: [...prev.timeline, newEvent],
      }
    })
    const crId = getCareRelId()
    if (crId) {
      safeApiCall(() =>
        api.handover.start({
          care_relationship_id: crId,
          to_person_name: targetName,
          end_date: endDate,
        })
      )
      if (realtimeChannelRef.current) {
        realtimeChannelRef.current.send({
          type: 'broadcast',
          event: 'handover_change',
          payload: { action: 'start', targetName, endDate },
        })
      }
    }
  }, [getCareRelId, getUserId, user?.name])

  /**
   * Terminates an active care handover and restores the primary caregiver.
   */
  const endHandover = useCallback(() => {
    setData((prev) => {
      const newEvent: TimelineEvent = {
        id: generateId(),
        type: 'handover_ended',
        timestamp: new Date().toISOString(),
        actor: 'caregiver',
        note: 'Care handover ended. Primary caregiver restored.',
      }
      return {
        ...prev,
        caregiver: prev.caregiver ? {
          ...prev.caregiver,
          handover: { isActive: false }
        } : null,
        timeline: [...prev.timeline, newEvent],
      }
    })

    const crId = getCareRelId()
    const userId = getUserId()
    if (crId && userId) {
      safeApiCall(async () => {
        const hId = await currentHandoverId(crId)
        if (hId) {
          await api.handover.end(hId)
        }
      })
      if (realtimeChannelRef.current) {
        realtimeChannelRef.current.send({
          type: 'broadcast',
          event: 'handover_change',
          payload: { action: 'end' },
        })
      }
    }
  }, [getCareRelId, getUserId])

  /**
   * Effect that continuously checks for care handover expiration.
   * If an active handover has passed its end date, it automatically triggers
   * endHandover() to restore the primary caregiver without requiring manual action.
   */
  useEffect(() => {
    if (!data.caregiver?.handover?.isActive || !data.caregiver.handover.endDate) return

    const checkExpiry = () => {
      if (data.caregiver?.handover?.isActive && data.caregiver.handover.endDate) {
        const endMs = new Date(data.caregiver.handover.endDate).getTime()
        if (!isNaN(endMs) && endMs <= Date.now()) {
          console.log('[Sahay Handover] Active handover end_date elapsed. Auto-expiring and restoring primary caregiver.')
          endHandover()
        }
      }
    }

    checkExpiry()
    const timer = setInterval(checkExpiry, 10000)
    return () => clearInterval(timer)
  }, [data.caregiver?.handover?.isActive, data.caregiver?.handover?.endDate, endHandover])

  /**
   * Pure getter that generates human-readable insights based on timeline patterns, adherence, and streaks.
   */
  const getHumanInsights = useCallback(() => {
    const insights: string[] = []
    const timeline = data.timeline || []
    const meds = data.medications || []
    const receiverName = data.careReceiver?.name || "The care receiver"

    // 1. Calculate 7-day adherence
    const weeklyData = getWeeklyAdherence()
    const totalTaken = weeklyData.reduce((sum, d) => sum + d.taken, 0)
    const totalPossible = weeklyData.reduce((sum, d) => sum + d.total, 0)
    const adherenceRate = totalPossible > 0 ? Math.round((totalTaken / totalPossible) * 100) : 0

    if (totalPossible > 0) {
      if (adherenceRate >= 85) {
        insights.push(`${receiverName} took ${adherenceRate}% of doses over the past 7 days.`)
      } else if (adherenceRate >= 60) {
        insights.push(`${adherenceRate}% of doses were taken over the past 7 days. A mid-day reminder may help.`)
      } else {
        insights.push(`Only ${adherenceRate}% of doses were recorded over the past 7 days. Check that the reminder times still suit the day.`)
      }
    }

    // 2. Timing patterns & evening vs morning habits
    const eveningMeds = meds.filter(m => m.timeOfDay === 'evening')
    const morningMeds = meds.filter(m => m.timeOfDay === 'morning')

    const eveningMisses = timeline.filter(e =>
      e.type === 'medication_skipped' ||
      (e.type === 'medication_taken' && new Date(e.timestamp).getHours() >= 21)
    )
    if (eveningMeds.length > 0 && eveningMisses.length >= 2) {
      insights.push("Evening doses are sometimes late or skipped.")
    } else if (morningMeds.length > 0 && morningMeds.every(m => m.taken)) {
      insights.push("All morning doses are taken today.")
    }

    // 3. Positive streak momentum
    if (data.currentStreak && data.currentStreak >= 2) {
      insights.push(`Medicine taken ${data.currentStreak} days in a row.`)
    }

    // 4. Prescription modifications
    const recentChanges = timeline.filter(e =>
      ['medication_added', 'medication_removed', 'dose_changed'].includes(e.type)
    )
    if (recentChanges.length > 0) {
      insights.push(`${recentChanges.length} recent ${recentChanges.length === 1 ? 'change' : 'changes'} to the medicines.`)
    }

    // Fallback if no specific patterns triggered yet
    if (insights.length === 0) {
      insights.push("Nothing unusual so far this week.")
    }

    return insights
  }, [data.timeline, data.medications, data.careReceiver?.name, data.currentStreak, getWeeklyAdherence])

  /**
   * Generates structured data for a doctor's visit summary for the specified day range (7, 14, or 30 days).
   */
  const getDoctorPrepData = useCallback((daysCount: number = 7) => {
    const timeline = data.timeline || []
    const notes = data.contextualNotes || []
    const wellness = data.wellnessEntries || []
    const cutoffTime = Date.now() - daysCount * 24 * 60 * 60 * 1000

    const recentNotes = notes
      .filter(n => new Date(n.createdAt).getTime() >= cutoffTime)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 10)
      .map(n => n.text)

    const changes = timeline
      .filter(t => t.type === 'dose_changed' && new Date(t.timestamp).getTime() >= cutoffTime)
      .slice(-10)
      .map(c => ({
        medicationName: c.medicationName || 'Unknown',
        date: new Date(c.timestamp).toLocaleDateString(),
        note: c.note || 'Dose changed'
      }))

    const wellnessTrend = wellness
      .filter(w => new Date(w.timestamp).getTime() >= cutoffTime)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, daysCount)
      .map(w => w.level)

    const closuresInRange = (data.dayClosures || []).filter(
      c => new Date(c.date).getTime() >= cutoffTime
    )

    let avgAdherence = 0
    let adherenceDetail = { taken: 0, scheduled: 0, closedDays: closuresInRange.length }

    if (closuresInRange.length > 0) {
      const totalTaken = closuresInRange.reduce((acc, c) => acc + c.takenCount, 0)
      const totalScheduled = closuresInRange.reduce((acc, c) => acc + (c.totalMeds || 1), 0)
      avgAdherence = totalScheduled > 0 ? Math.round((totalTaken / totalScheduled) * 100) : 100
      adherenceDetail = { taken: totalTaken, scheduled: totalScheduled, closedDays: closuresInRange.length }
    } else {
      const takenEvents = timeline.filter(
        t => t.type === 'medication_taken' && new Date(t.timestamp).getTime() >= cutoffTime
      ).length
      const skippedEvents = timeline.filter(
        t => t.type === 'medication_skipped' && new Date(t.timestamp).getTime() >= cutoffTime
      ).length

      const totalRecordedEvents = takenEvents + skippedEvents
      if (totalRecordedEvents > 0) {
        avgAdherence = Math.round((takenEvents / totalRecordedEvents) * 100)
        adherenceDetail = { taken: takenEvents, scheduled: totalRecordedEvents, closedDays: 0 }
      } else {
        const totalMeds = data.medications.length || 1
        const takenMeds = data.medications.filter(m => m.taken).length
        avgAdherence = Math.round((takenMeds / totalMeds) * 100)
        adherenceDetail = { taken: takenMeds, scheduled: totalMeds, closedDays: 0 }
      }
    }

    const wellnessInRange = wellness.filter(w => new Date(w.timestamp).getTime() >= cutoffTime)
    const totalWellnessChecks = wellnessInRange.length
    const wellnessCounts = wellnessInRange.reduce(
      (acc, w) => {
        if (w.level === 'great') acc.great++
        else if (w.level === 'okay') acc.okay++
        else if (w.level === 'notGreat') acc.notGreat++
        return acc
      },
      { great: 0, okay: 0, notGreat: 0 }
    )

    let wellnessLabel = 'No check-ins'
    if (wellnessCounts.notGreat > 0) {
      wellnessLabel = `${wellnessCounts.notGreat} unwell check-in${wellnessCounts.notGreat > 1 ? 's' : ''}`
    } else if (wellnessCounts.great > 0 && wellnessCounts.great >= wellnessCounts.okay) {
      const pct = Math.round((wellnessCounts.great / (totalWellnessChecks || 1)) * 100)
      wellnessLabel = `Mostly well (${pct}%)`
    } else if (totalWellnessChecks > 0) {
      wellnessLabel = 'Mostly okay'
    } else if (wellnessTrend.length > 0) {
      wellnessLabel = wellnessTrend[0] === 'great' ? 'Well' : wellnessTrend[0] === 'okay' ? 'Stable' : 'Needs Review'
    }

    return {
      observations: recentNotes.length > 0 ? recentNotes : notes.slice(0, 5).map(n => n.text),
      changes: changes.length > 0 ? changes : timeline.filter(t => t.type === 'dose_changed').slice(-5).map(c => ({
        medicationName: c.medicationName || 'Unknown',
        date: new Date(c.timestamp).toLocaleDateString(),
        note: c.note || 'Dose changed'
      })),
      wellnessTrend: wellnessTrend.length > 0 ? wellnessTrend : wellness.slice(0, 7).map(w => w.level),
      wellnessLabel,
      totalWellnessChecks,
      adherenceRate: avgAdherence,
      adherenceDetail,
      daysCount,
    }
  }, [data.timeline, data.contextualNotes, data.wellnessEntries, data.dayClosures, data.medications])

  /**
   * Dismisses the notification indicating that data has changed.
   */
  const dismissChangeIndicator = useCallback(() => {
    setData((prev) => ({
      ...prev,
      lastChangeNotifiedAt: undefined,
    }))
  }, [])

  /**
   * Effect that manages the safety check auto-escalation timer.
   */
  useEffect(() => {
    if (data.safetyCheck.status === 'pending_check') {
      const timer = setTimeout(() => {
        escalateSafetyCheck()
      }, 5 * 60 * 1000) // 5 minutes

      return () => clearTimeout(timer)
    }
  }, [data.safetyCheck.status, escalateSafetyCheck])

  /**
   * Effect that sets up a Supabase realtime channel for caregiver notifications.
   */
  useEffect(() => {
    if (!user || user.role !== 'caregiver') return

    const channel = supabase
      .channel(`caregiver-notifications-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`
        },
        (payload) => {
          console.log("Notification received:", payload)
          if (payload.new) {
            showNotification(
              payload.new.title,
              payload.new.body
            )
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user?.id, user?.role])

  /**
   * Refreshes medication, intake, and timeline data from the database.
   */
  const refreshRelationshipData = useCallback(async () => {
    if (!user?.care_relationship_id) return
    const crId = user.care_relationship_id
    const today = toLocalDateString()

    try {
      const [medsRes, logsRes, timelineRes, wellnessRes, handoverRes] = await Promise.allSettled([
        api.medications.list(crId),
        authFetch(`/api/medication-logs?care_relationship_id=${crId}&date=${today}`).then((r) => (r.ok ? r.json() : null)),
        api.timeline.list(crId),
        api.wellness.list(crId),
        api.handover.current(crId),
      ])

      const takenMedIds = new Set<string>()
      if (logsRes.status === 'fulfilled' && logsRes.value?.logs) {
        for (const l of logsRes.value.logs) {
          if (l.taken) takenMedIds.add(String(l.medication_id))
        }
      }

      let freshHandover: HandoverInfo | undefined = undefined
      if (handoverRes.status === 'fulfilled') {
        const h = handoverRes.value?.handover
        if (h && h.is_active !== false) {
          freshHandover = {
            isActive: true,
            targetName: h.to_person_name,
            endDate: h.end_date,
            inviteCode: data.careReceiver?.careCode || data.caregiver?.handover?.inviteCode || user?.care_code || undefined,
          }
        } else {
          freshHandover = { isActive: false }
        }
      }

      setData((prev) => {
        let updatedMeds: Medication[] = prev.medications
        let countChanged = false

        if (medsRes.status === 'fulfilled' && medsRes.value?.medications) {
          const freshMedsList = medsRes.value.medications
          countChanged = freshMedsList.length !== prev.medications.length

          updatedMeds = freshMedsList.map((m: any) => {
            const mId = String(m.id)
            const prevMed = prev.medications.find((p) => p.id === mId)
            const { cleanNotes, meta } = decodeMedicationNotes(m.notes)
            const localMeta = getLocalMedMeta(mId, m.name)

            const imageUrl = meta.imageUrl || prevMed?.imageUrl || localMeta?.imageUrl
            const color = meta.color || prevMed?.color || localMeta?.color || 'white'
            const shape = meta.shape || prevMed?.shape || localMeta?.shape || 'round'
            const foodInstruction = meta.foodInstruction || prevMed?.foodInstruction || localMeta?.foodInstruction
            const simpleExplanation = m.simple_explanation || meta.simpleExplanation || prevMed?.simpleExplanation || localMeta?.simpleExplanation
            const finalNotes = stripAllMeta(cleanNotes !== undefined ? cleanNotes : (prevMed?.notes || undefined))

            if (imageUrl || color || shape || foodInstruction || simpleExplanation) {
              saveLocalMedMeta(mId, m.name, { imageUrl, color, shape, foodInstruction, simpleExplanation })
            }

            return {
              id: mId,
              name: m.name,
              dosage: m.dosage,
              timeOfDay: m.time_of_day as TimeOfDay,
              time: m.time || undefined,
              notes: finalNotes,
              taken: takenMedIds.has(mId),
              lastUpdated: m.updated_at || m.created_at,
              refillDaysLeft: m.refill_days_left ?? undefined,
              pharmacistNote: m.pharmacist_note || undefined,
              simpleExplanation,
              imageUrl,
              color,
              shape,
              foodInstruction,
              streak: prevMed?.streak || 0,
              totalTaken: prevMed?.totalTaken || 0,
              lastTaken: takenMedIds.has(mId) ? today : prevMed?.lastTaken,
            }
          })
        } else {
          updatedMeds = prev.medications.map((m) => ({
            ...m,
            taken: takenMedIds.has(m.id),
          }))
        }

        const updatedTimeline = timelineRes.status === 'fulfilled'
          ? (timelineRes.value?.events || (Array.isArray(timelineRes.value) ? timelineRes.value : [])).map((e: any) => ({
            id: String(e.id),
            type: e.type as TimelineEventType,
            timestamp: e.created_at,
            medicationId: e.medication_id ? String(e.medication_id) : undefined,
            note: e.note || undefined,
            actor: e.actor_type as any,
          }))
          : prev.timeline

        const updatedWellness: WellnessEntry[] = wellnessRes.status === 'fulfilled'
          ? (wellnessRes.value.entries || []).map((w: any) => ({
            id: String(w.id),
            date: w.date,
            level: (w.level === 'not_great' ? 'notGreat' : w.level) as WellnessLevel,
            note: w.note || undefined,
            timestamp: w.created_at || w.date,
            isRead: false,
          }))
          : prev.wellnessEntries

        const todayWellness = updatedWellness.find((w) => w.date === today)

        return {
          ...prev,
          medications: updatedMeds,
          timeline: withMedicationNames(keepUnsavedHelp(updatedTimeline, prev.timeline), updatedMeds),
          wellnessEntries: updatedWellness,
          lastFineCheckIn: todayWellness ? (todayWellness.timestamp || today) : prev.lastFineCheckIn,
          lastChangeNotifiedAt: countChanged ? new Date().toISOString() : prev.lastChangeNotifiedAt,
          caregiver: prev.caregiver ? {
            ...prev.caregiver,
            ...(freshHandover !== undefined ? { handover: freshHandover } : {}),
          } : (freshHandover !== undefined ? {
            name: 'Caregiver',
            setupComplete: true,
            roleStatus: 'active' as CareRoleStatus,
            handover: freshHandover,
          } : null),
        }
      })
    } catch (err) {
      console.error('[Sahay] refreshRelationshipData failed:', err)
    }
  }, [user?.care_relationship_id])

  /**
   * Effect that sets up a Supabase realtime channel for live synchronization
   * of timeline events, medications, and medication intake logs across devices.
   */
  useEffect(() => {
    const crId = user?.care_relationship_id
    if (!crId) return

    const channel = supabase
      .channel(`care-sync-${crId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'timeline_events',
          filter: `care_relationship_id=eq.${crId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const raw = payload.new as any
            const newEvent: TimelineEvent = {
              id: String(raw.id),
              type: raw.type,
              timestamp: raw.created_at,
              note: raw.note || undefined,
              actor: raw.actor_type,
              medicationId: raw.medication_id ? String(raw.medication_id) : undefined,
            }
            setData((prev) => {
              const updatedTimeline = prev.timeline.some((e) => e.id === newEvent.id)
                ? prev.timeline
                : [newEvent, ...prev.timeline]

              // If event is medication intake, also update the local medication taken status
              let updatedMeds = prev.medications
              if (raw.type === 'medication_taken' && raw.medication_id) {
                const mId = String(raw.medication_id)
                updatedMeds = prev.medications.map((m) =>
                  m.id === mId ? { ...m, taken: true, lastTaken: raw.created_at } : m
                )
              } else if (raw.type === 'medication_skipped' && raw.medication_id) {
                const mId = String(raw.medication_id)
                updatedMeds = prev.medications.map((m) =>
                  m.id === mId ? { ...m, taken: false } : m
                )
              }

              return {
                ...prev,
                medications: updatedMeds,
                timeline: withMedicationNames(updatedTimeline, updatedMeds),
              }
            })
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const raw = payload.new as any
            setData((prev) => ({
              ...prev,
              timeline: prev.timeline.map((e) =>
                e.id === String(raw.id) ? { ...e, note: raw.note || undefined } : e
              ),
            }))
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'medications',
          filter: `care_relationship_id=eq.${crId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const raw = payload.new as any
            const mId = String(raw.id)
            const newMed: Medication = {
              id: mId,
              name: raw.name,
              dosage: raw.dosage,
              timeOfDay: raw.time_of_day as TimeOfDay,
              time: raw.time || undefined,
              notes: raw.notes || undefined,
              taken: false,
              lastUpdated: raw.updated_at || raw.created_at || new Date().toISOString(),
              refillDaysLeft: raw.refill_days_left ?? undefined,
              pharmacistNote: raw.pharmacist_note || undefined,
              simpleExplanation: raw.simple_explanation || undefined,
              streak: 0,
              totalTaken: 0,
            }
            setData((prev) => {
              if (prev.medications.some((m) => m.id === mId)) return prev
              return {
                ...prev,
                medications: [...prev.medications, newMed],
                lastChangeNotifiedAt: new Date().toISOString(),
              }
            })
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const raw = payload.new as any
            const mId = String(raw.id)
            setData((prev) => ({
              ...prev,
              medications: prev.medications.map((m) => {
                if (m.id !== mId) return m
                return {
                  ...m,
                  name: raw.name ?? m.name,
                  dosage: raw.dosage ?? m.dosage,
                  timeOfDay: (raw.time_of_day as TimeOfDay) ?? m.timeOfDay,
                  time: raw.time !== undefined ? raw.time : m.time,
                  notes: raw.notes !== undefined ? raw.notes : m.notes,
                  refillDaysLeft: raw.refill_days_left !== undefined ? (raw.refill_days_left ?? undefined) : m.refillDaysLeft,
                  pharmacistNote: raw.pharmacist_note !== undefined ? raw.pharmacist_note : m.pharmacistNote,
                  simpleExplanation: raw.simple_explanation !== undefined ? raw.simple_explanation : m.simpleExplanation,
                  lastUpdated: raw.updated_at || new Date().toISOString(),
                }
              }),
              lastChangeNotifiedAt: new Date().toISOString(),
            }))
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const raw = payload.old as any
            if (raw?.id) {
              const mId = String(raw.id)
              setData((prev) => ({
                ...prev,
                medications: prev.medications.filter((m) => m.id !== mId),
                lastChangeNotifiedAt: new Date().toISOString(),
              }))
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'medication_logs',
        },
        (payload) => {
          if ((payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && payload.new) {
            const raw = payload.new as any
            const mId = String(raw.medication_id)
            const today = toLocalDateString()
            const isToday = raw.date === today
            const isTaken = Boolean(raw.taken)

            if (isToday) {
              setData((prev) => {
                if (!prev.medications.some((m) => m.id === mId)) return prev
                return {
                  ...prev,
                  medications: prev.medications.map((m) => {
                    if (m.id !== mId) return m
                    return {
                      ...m,
                      taken: isTaken,
                      lastTaken: isTaken ? (raw.taken_at || raw.date || m.lastTaken) : m.lastTaken,
                      lastUpdated: new Date().toISOString(),
                    }
                  }),
                }
              })
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'wellness_entries',
          filter: `care_relationship_id=eq.${crId}`,
        },
        (payload) => {
          if ((payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && payload.new) {
            const raw = payload.new as any
            const normalizedLevel: WellnessLevel = raw.level === 'not_great' ? 'notGreat' : raw.level
            const newEntry: WellnessEntry = {
              id: String(raw.id),
              date: raw.date,
              level: normalizedLevel,
              note: raw.note || undefined,
              timestamp: raw.created_at || raw.date,
              isRead: false,
            }
            const today = toLocalDateString()
            setData((prev) => {
              const filtered = (prev.wellnessEntries || []).filter((e) => e.date !== raw.date && e.id !== String(raw.id))
              return {
                ...prev,
                lastFineCheckIn: raw.date === today ? (raw.created_at || new Date().toISOString()) : prev.lastFineCheckIn,
                wellnessEntries: [newEntry, ...filtered],
              }
            })
          }
        }
      )
      .on('broadcast', { event: 'medication_change' }, () => {
        refreshRelationshipData()
      })
      .on('broadcast', { event: 'intake_change' }, () => {
        refreshRelationshipData()
      })
      .on('broadcast', { event: 'wellness_change' }, () => {
        refreshRelationshipData()
      })
      .on('broadcast', { event: 'handover_change' }, () => {
        refreshRelationshipData()
      })
      .on('broadcast', { event: 'dose_overdue' }, () => {
        refreshRelationshipData()
      })
      .on('broadcast', { event: 'sos_resolved' }, () => {
        stopCaregiverEmergencySiren()
        stopHeartbeatPulse()
        refreshRelationshipData()
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'handovers',
          filter: `care_relationship_id=eq.${crId}`,
        },
        () => {
          refreshRelationshipData()
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          realtimeChannelRef.current = channel
        }
      })

    realtimeChannelRef.current = channel

    return () => {
      realtimeChannelRef.current = null
      supabase.removeChannel(channel)
    }
  }, [user?.care_relationship_id, refreshRelationshipData])

  /**
   * Effect that polls the server for relationship link updates for the care receiver.
   */
  useEffect(() => {
    if (!user) return

    const poll = () => {
      refreshUserFromDb()
    }

    if (!user.care_relationship_id) {
      poll()
      const interval = setInterval(poll, 3000)
      window.addEventListener('focus', poll)
      document.addEventListener('visibilitychange', poll)
      return () => {
        clearInterval(interval)
        window.removeEventListener('focus', poll)
        document.removeEventListener('visibilitychange', poll)
      }
    }

    window.addEventListener('focus', poll)
    document.addEventListener('visibilitychange', poll)

    return () => {
      window.removeEventListener('focus', poll)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [user?.id, user?.care_relationship_id, refreshUserFromDb])



  useEffect(() => {
    if (!user?.care_relationship_id) return

    refreshRelationshipData()
    const interval = setInterval(refreshRelationshipData, 3000)
    const onFocus = () => refreshRelationshipData()
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)

    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [user?.care_relationship_id, refreshRelationshipData])

  /**
   * The final context value provided to all consuming components.
   */
  const value: SahayContextValue = {
    data,
    isLoading,
    isDataLoading,
    user,
    signIn,
    signUp,
    logout,
    linkCareCode,
    refreshProfile: refreshUserFromDb,
    circles: (user?.circles || []).filter((c) => c.status === 'active'),
    pendingCircles: (user?.circles || []).filter((c) => c.status === 'pending'),
    switchCircle,
    canManage: user?.access === 'primary',
    setUserRole,
    setCaregiver,
    setCareReceiver,
    updateCaregiverStatus,
    setCareReceiverIndependence,
    addMedication,
    updateMedication,
    removeMedication,
    markMedicationTaken,
    updateRefillStatus,
    addTimelineEvent,
    addContextualNote,
    removeContextualNote,
    updatePharmacist,
    addPharmacistNote,
    closeDay,
    isDayClosed,
    getSuggestedCheckIn,
    dismissCheckInSuggestion,
    addEmergencyContact,
    removeEmergencyContact,
    setPrimaryContact,
    logWellness,
    getTodayWellness,
    getWellnessTrend,
    sendMessage,
    markMessageRead,
    getUnreadCount,
    getWeeklyAdherence,
    getMedicationStats,
    resetApp,
    triggerSafetyCheck,
    dismissSafetyCheck,
    escalateSafetyCheck,
    completeDailyCheckIn,
    requestHelp,
    helpDelivery,
    resolveHelpRequest,
    reportOverdueDose,
    startHandover,
    endHandover,
    getHumanInsights,
    getDoctorPrepData,
    dismissChangeIndicator,
    refreshRelationshipData,
  }

  return <SahayContext.Provider value={value}>{children}</SahayContext.Provider>
}
