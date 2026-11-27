import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, className = '', ...props },
  ref
) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="font-label-sm text-on-surface-variant">{label}</label>}
      <input
        ref={ref}
        {...props}
        className={`h-[34px] px-space-sm rounded-lg bg-surface-container-low border border-outline-variant text-body-md text-on-surface outline-none focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary/25 tabular-nums ${className}`}
      />
      {error && <span className="font-label-sm text-error">{error}</span>}
    </div>
  )
})

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, className = '', children, ...props },
  ref
) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="font-label-sm text-on-surface-variant">{label}</label>}
      <select
        ref={ref}
        {...props}
        className={`h-[34px] px-space-sm rounded-lg bg-surface-container-low border border-outline-variant text-body-md text-on-surface outline-none focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary/25 ${className}`}
      >
        {children}
      </select>
      {error && <span className="font-label-sm text-error">{error}</span>}
    </div>
  )
})
