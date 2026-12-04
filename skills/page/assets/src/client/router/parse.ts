export interface Location {
  pathname: string
  search: string
}

export function parse(to: string): Location {
  const url = new URL(to, 'http://router.local')
  return { pathname: url.pathname, search: url.search }
}
