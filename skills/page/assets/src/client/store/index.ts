import { defineStore } from '@deepseek-ai/dsh-client-store'

export const store = defineStore({
  init: () => ({
    router: {
      pathname: '/',
      search: '',
      history: [] as string[],
    },
  }),
  actions: {
    navigate: (draft, pathname: string, search = '', replace = false) => {
      if (!replace)
        draft.router.history.push(`${draft.router.pathname}${draft.router.search}`)
      draft.router.pathname = pathname
      draft.router.search = search
    },
    back: (draft) => {
      const previous = draft.router.history.pop()
      if (!previous)
        return
      const url = new URL(previous, 'http://router.local')
      draft.router.pathname = url.pathname
      draft.router.search = url.search
    },
  },
})
