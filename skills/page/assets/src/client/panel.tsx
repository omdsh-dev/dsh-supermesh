import type { ReactNode } from 'react'
import { <Domain>Detail } from '@/client/pages/domain/detail/page'
import { <Domain> } from '@/client/pages/domain/page'
import { Route } from '@/client/router/route'
import { Routes } from '@/client/router/routes'

export function Panel(): ReactNode {
  return (
    <Routes>
      <Route path="/domain" element={<Domain />} />
      <Route path="/domain/:id" element={<DomainDetail />} />
    </Routes>
  )
}
