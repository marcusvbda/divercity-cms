import { Suspense } from 'react'
import { ConsentScreen } from './ConsentScreen'

export const metadata = {
  title: { absolute: 'Autorizar acesso — Admin Divercity' },
  robots: { index: false, follow: false },
}

export default function ConsentPage() {
  return (
    <Suspense>
      <ConsentScreen />
    </Suspense>
  )
}
