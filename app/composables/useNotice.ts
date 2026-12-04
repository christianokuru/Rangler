/** Lightweight storefront notices (the admin uses Nuxt UI toasts). Keeps catalogue pages' JS small. */
export interface Notice {
  id: number
  title: string
  tone: 'error' | 'success'
}

let nextId = 1

export function useNotice() {
  const notices = useState<Notice[]>('notices', () => [])
  function add(title: string, tone: Notice['tone'] = 'success') {
    const id = nextId++
    notices.value = [...notices.value.slice(-2), { id, title, tone }]
    setTimeout(() => dismiss(id), 5000)
  }
  function dismiss(id: number) {
    notices.value = notices.value.filter(n => n.id !== id)
  }
  return { notices, add, dismiss }
}
