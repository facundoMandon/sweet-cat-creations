
import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-sans font-extrabold transition-all outline-none select-none focus-visible:ring-4 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-[0_8px_18px_-10px_var(--color-primary)] hover:brightness-110 active:translate-y-px',
        dark: 'bg-foreground text-background hover:bg-foreground/90 active:translate-y-px',
        secondary:
          'bg-secondary text-secondary-foreground hover:brightness-[0.97] active:translate-y-px',
        success:
          'bg-success text-white shadow-[0_8px_18px_-10px_var(--color-success)] hover:brightness-110 active:translate-y-px',
        outline:
          'bg-card text-foreground shadow-[inset_0_0_0_1.5px_var(--color-input)] hover:shadow-[inset_0_0_0_1.5px_var(--color-foreground)]',
        ghost: 'text-foreground hover:bg-accent hover:text-accent-foreground',
        destructive:
          'bg-destructive/12 text-destructive hover:bg-destructive hover:text-destructive-foreground',
        link: 'text-primary underline-offset-4 hover:underline shadow-none',
      },
      size: {
        default: 'h-11 px-6 text-sm [&_svg]:size-4',
        sm: 'h-9 px-4 text-sm [&_svg]:size-4',
        lg: 'h-13 px-8 text-base [&_svg]:size-5',
        icon: 'size-11 [&_svg]:size-5',
        'icon-sm': 'size-9 [&_svg]:size-4',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
)
Button.displayName = 'Button'

export { Button, buttonVariants }
