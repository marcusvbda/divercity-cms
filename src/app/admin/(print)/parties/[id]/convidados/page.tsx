import type { Metadata } from 'next'
import { getContentType } from '@/lib/cms'
import { GuestListSheet } from './GuestListSheet'

export const metadata: Metadata = {
  title: 'Lista de entrada — Divercity Park',
  robots: { index: false, follow: false },
}

export default async function GuestListPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const navbar = await getContentType('NavBar')
  const logoUrl = navbar?.Logo?.url?.value as string | undefined

  return <GuestListSheet partyId={id} logoUrl={logoUrl} />
}
