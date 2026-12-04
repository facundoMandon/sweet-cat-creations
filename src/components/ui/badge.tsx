import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 font-sans text-xs font-bold',
  {
    variants: {
      variant: {
        default: 'bg-primary/12 text-secondary-foreground',
        secondary: 'bg-secondary text-secondary-foreground',
        success: 'bg-success/15 text-success-foreground',
        warning: 'bg-warning/15 text-warning-foreground',
        info: 'bg-info/12 text-info-foreground',
        danger: 'bg-destructive/12 text-destructive',
        muted: 'bg-muted text-muted-foreground',
        dark: 'bg-foreground text-background',
        outline: 'bg-card/95 text-foreground shadow-[inset_0_0_0_1.5px_var(--color-border)]',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export function Badge({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}
