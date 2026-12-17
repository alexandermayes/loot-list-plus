'use client'

import { useNotification, NotificationType } from '@/app/contexts/NotificationContext'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { HugeiconsIcon } from '@hugeicons/react'
import { CheckmarkCircle01Icon, Cancel01Icon, AlertCircleIcon, InformationCircleIcon } from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button'

/**
 * Toast notification styles - matches inline alert styling. In light mode the
 * toast has its own solid surface under the tint: it can appear over a modal's
 * dark overlay, where dark status text would be unreadable. Dark mode stays
 * see-through. Info has no tint, because accent text loses contrast on one.
 */
const getNotificationStyles = (type: NotificationType) => {
  switch (type) {
    case 'success':
      return 'bg-success/10 border-success/30 text-success'
    case 'error':
      return 'bg-destructive/10 border-destructive/30 text-destructive'
    case 'warning':
      return 'bg-warning/10 border-warning/30 text-warning'
    case 'info':
      return 'dark:bg-background/80 border-accent/30 text-accent'
  }
}

const getNotificationIcon = (type: NotificationType) => {
  switch (type) {
    case 'success':
      return <HugeiconsIcon icon={CheckmarkCircle01Icon} size={20} />
    case 'error':
      return <HugeiconsIcon icon={Cancel01Icon} size={20} />
    case 'warning':
      return <HugeiconsIcon icon={AlertCircleIcon} size={20} />
    case 'info':
      return <HugeiconsIcon icon={InformationCircleIcon} size={20} />
  }
}

export default function NotificationContainer() {
  const { notifications, dismissNotification } = useNotification()
  const [visibleNotifications, setVisibleNotifications] = useState<string[]>([])
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  useEffect(() => {
    // Animate in new notifications
    notifications.forEach(notification => {
      if (!visibleNotifications.includes(notification.id)) {
        setTimeout(() => {
          setVisibleNotifications(prev => [...prev, notification.id])
        }, 10)
      }
    })

    // Remove from visible list when dismissed
    const currentIds = notifications.map(n => n.id)
    setVisibleNotifications(prev => prev.filter(id => currentIds.includes(id)))
  }, [notifications])

  if (!mounted) return null

  // A direct child of body, so an open dialog can leave it out of what it makes
  // inert. The live region is always there: one added together with its first
  // message is often not read out.
  return createPortal(
    <div data-toast-region role="status" aria-live="polite" aria-atomic="false" className="fixed top-4 left-1/2 -translate-x-1/2 z-[10000] flex flex-col gap-2 pointer-events-none w-full max-w-2xl px-4">
      {notifications.map((notification) => {
        const isVisible = visibleNotifications.includes(notification.id)
        return (
          <div
            key={notification.id}
            role={notification.type === 'error' ? 'alert' : undefined}
            className={`
              pointer-events-auto rounded-xl shadow-lg bg-background dark:bg-transparent backdrop-blur-md
              transition-all duration-300 ease-out motion-reduce:transition-none
              ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}
            `}
          >
            <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${getNotificationStyles(notification.type)}`}>
              <div className="flex-shrink-0">
                {getNotificationIcon(notification.type)}
              </div>
              <div className="flex-1 text-sm font-medium">
                {notification.message}
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => dismissNotification(notification.id)}
                className="flex-shrink-0 w-6 h-6 min-h-0 hover:opacity-70"
                aria-label="Dismiss"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </Button>
            </div>
          </div>
        )
      })}
    </div>,
    document.body
  )
}
