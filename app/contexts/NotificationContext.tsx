'use client'

import { createContext, useContext, useState, useCallback, useRef, ReactNode } from 'react'

export type NotificationType = 'success' | 'error' | 'warning' | 'info'

export interface Notification {
  id: string
  type: NotificationType
  message: string
  duration?: number
}

interface NotificationContextType {
  notifications: Notification[]
  showNotification: (type: NotificationType, message: string, duration?: number) => void
  dismissNotification: (id: string) => void
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined)

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[]>([])

  // What is on screen, keyed by type and message, with its dismiss timer.
  const shown = useRef(new Map<string, { id: string; timer?: ReturnType<typeof setTimeout> }>())

  const dismissNotification = useCallback((id: string) => {
    for (const [key, entry] of shown.current) {
      if (entry.id !== id) continue
      clearTimeout(entry.timer)
      shown.current.delete(key)
    }
    setNotifications(prev => prev.filter(n => n.id !== id))
  }, [])

  // Errors stay up longer: they say what to do next, so they take longer to act on.
  const showNotification = useCallback((type: NotificationType, message: string, duration: number = type === 'error' ? 10000 : 5000) => {
    // Several requests failing the same way is one message, not a stack of them.
    const key = `${type}:${message}`
    const existing = shown.current.get(key)
    clearTimeout(existing?.timer)

    const id = existing?.id ?? `notification-${Date.now()}-${Math.random()}`
    const timer = duration > 0 ? setTimeout(() => dismissNotification(id), duration) : undefined
    shown.current.set(key, { id, timer })
    if (!existing) setNotifications(prev => [...prev, { id, type, message, duration }])
  }, [dismissNotification])

  return (
    <NotificationContext.Provider value={{ notifications, showNotification, dismissNotification }}>
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotification() {
  const context = useContext(NotificationContext)
  if (!context) {
    throw new Error('useNotification must be used within NotificationProvider')
  }
  return context
}
