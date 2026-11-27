import { create } from 'zustand'

interface ToastItem {
  id: number
  type: 'success' | 'error'
  message: string
}

interface ToastState {
  items: ToastItem[]
  push: (type: 'success' | 'error', message: string) => void
  remove: (id: number) => void
}

export const useToastStore = create<ToastState>((set) => ({
  items: [],
  push: (type, message) => {
    const id = Date.now() + Math.floor(Math.random() * 1000)
    set((s) => ({ items: [...s.items, { id, type, message }] }))
    setTimeout(() => {
      set((s) => ({ items: s.items.filter((x) => x.id !== id) }))
    }, 3500)
  },
  remove: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) }))
}))

export function ToastContainer() {
  const { items, remove } = useToastStore()
  if (items.length === 0) return null

  return (
    <div className="fixed bottom-10 left-4 z-50 flex flex-col gap-space-xs max-w-sm" dir="rtl">
      {items.map((item) => (
        <div
          key={item.id}
          onClick={() => remove(item.id)}
          className={`cursor-pointer px-space-md py-space-sm rounded-lg shadow-md font-label-md ${
            item.type === 'success'
              ? 'bg-primary-container text-on-primary'
              : 'bg-error text-on-error'
          }`}
        >
          {item.message}
        </div>
      ))}
    </div>
  )
}
