import type { Metadata } from 'next'
import { GuestsPage } from './GuestsPage'

export const metadata: Metadata = {
  title: 'Lista de convidados — Divercity Park',
  robots: { index: false, follow: false },
}

export default async function ConvidadosPage({
  params,
}: {
  params: Promise<{ hash: string }>
}) {
  const { hash } = await params
  return <GuestsPage hash={hash} />
}
