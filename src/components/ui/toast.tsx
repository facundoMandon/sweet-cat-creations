
import * as React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Check, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/** `error` es alias de `danger` (compatibilidad). */
export type ToastVariant = 'success' | 'danger' | 'error' | 'warning' | 'info'
interface Toast {
  id: number
  message: string
  variant: ToastVariant
}

interface ToastContextValue {
  toast: (message: string, variant?: ToastVariant) => void
}

const ToastContext = React.createContext<ToastContextValue | null>(null)

export function useToast() {
  const ctx = React.useContext(ToastContext)
  if (!ctx) throw new Error('useToast debe usarse dentro de ToastProvider')
  return ctx
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<Toast[]>([])

  const toast = React.useCallback(
    (message: string, variant: ToastVariant = 'success') => {
      const id = Date.now() + Math.random()
      const v: ToastVariant = variant === 'error' ? 'danger' : variant
      setToasts((prev) => [...prev, { id, message, variant: v }])
      // Los errores y advertencias quedan más tiempo en pantalla.
      const ms = v === 'danger' || v === 'warning' ? 7000 : 3500
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, ms)
    },
    [],
  )

  const remove = (id: number) =>
    setToasts((prev) => prev.filter((t) => t.id !== id))

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              role={t.variant === 'danger' || t.variant === 'warning' ? 'alert' : 'status'}
              initial={{ opacity: 0, y: 30, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 350, damping: 25 }}
              className={cn(
                'pointer-events-auto flex max-w-xl items-center gap-3 rounded-3xl border-2 px-5 py-3 font-display text-sm font-semibold shadow-lg',
                t.variant === 'success' &&
                  'border-success/40 bg-card text-success-foreground',
                t.variant === 'danger' &&
                  'border-destructive/40 bg-card text-destructive',
                t.variant === 'warning' &&
                  'border-amber-400/60 bg-card text-amber-800',
                t.variant === 'info' && 'border-primary/40 bg-card text-foreground',
              )}
            >
              <span
                className={cn(
                  'grid size-6 shrink-0 place-items-center rounded-full text-white',
                  t.variant === 'success' && 'bg-success',
                  t.variant === 'danger' && 'bg-destructive',
                  t.variant === 'warning' && 'bg-amber-500',
                  t.variant === 'info' && 'bg-primary',
                )}
              >
                {t.variant === 'danger' ? (
                  <X className="size-3.5" />
                ) : t.variant === 'warning' ? (
                  <AlertTriangle className="size-3.5" />
                ) : t.variant === 'info' ? (
                  <Info className="size-3.5" />
                ) : (
                  <Check className="size-3.5" />
                )}
              </span>
              {t.message}
              <button
                onClick={() => remove(t.id)}
                aria-label="Cerrar notificación"
                className="ml-1 text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}
