import type { ButtonHTMLAttributes, ReactNode } from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  children: ReactNode
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-primary-container text-on-primary hover:bg-primary shadow-sm',
  secondary: 'bg-secondary-fixed text-on-secondary-fixed hover:bg-secondary-fixed-dim',
  danger: 'bg-error text-on-error hover:opacity-90',
  ghost: 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
}

export function Button({
  variant = 'primary',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      className={`h-[34px] px-space-md rounded-lg font-label-md transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-space-xs ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </button>
  )
}
