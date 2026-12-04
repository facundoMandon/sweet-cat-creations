
import * as React from 'react'
import { cn } from '@/lib/utils'

const baseField =
  'w-full rounded-[14px] border-[1.5px] border-input bg-card px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground transition-colors outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60 aria-[invalid=true]:border-destructive aria-[invalid=true]:focus:ring-destructive/15'

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(baseField, 'h-11', className)} {...props} />
))
Input.displayName = 'Input'

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(baseField, 'min-h-24 resize-y', className)}
    {...props}
  />
))
Textarea.displayName = 'Textarea'

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      baseField,
      "h-11 cursor-pointer appearance-none select-chevron pr-10",
      className,
    )}
    {...props}
  >
    {children}
  </select>
))
Select.displayName = 'Select'

export function Label({
  className,
  children,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        'mb-1.5 block font-display text-sm font-semibold text-foreground',
        className,
      )}
      {...props}
    >
      {children}
    </label>
  )
}

export function Field({
  label,
  children,
  hint,
  htmlFor,
  error,
  required,
}: {
  label?: string
  children: React.ReactNode
  hint?: string
  htmlFor?: string
  /** Mensaje de error que se muestra debajo del campo, en rojo. */
  error?: string | undefined
  /** Agrega un asterisco a la etiqueta. */
  required?: boolean
}) {
  return (
    <div className="w-full">
      {label ? (
        <Label htmlFor={htmlFor}>
          {label}
          {required ? <span className="ml-0.5 text-destructive">*</span> : null}
        </Label>
      ) : null}
      {children}
      {error ? (
        <p role="alert" className="mt-1 text-xs font-semibold text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
}

/** Alerta en línea para formularios y pantallas. */
export function InlineAlert({
  variant = 'info',
  children,
  className,
}: {
  variant?: 'success' | 'danger' | 'warning' | 'info'
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      role={variant === 'danger' || variant === 'warning' ? 'alert' : 'status'}
      className={cn(
        'rounded-2xl border-2 px-4 py-3 text-sm font-semibold',
        variant === 'success' && 'border-success/40 bg-success/10 text-success-foreground',
        variant === 'danger' && 'border-destructive/40 bg-destructive/10 text-destructive',
        variant === 'warning' && 'border-amber-400/60 bg-amber-50 text-amber-800',
        variant === 'info' && 'border-primary/30 bg-accent text-foreground',
        className,
      )}
    >
      {children}
    </div>
  )
}
