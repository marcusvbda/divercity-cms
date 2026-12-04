'use client'

import { useQuery } from '@tanstack/react-query'
import { GuestList, type GuestsResponse } from '@/app/c/[hash]/GuestList'

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  })
}

export function GuestsPage({ hash }: { hash: string }) {
  const { data, isLoading, error } = useQuery<GuestsResponse>({
    queryKey: ['client', 'contract', hash, 'guests'],
    queryFn: () =>
      fetch(`/api/client/contract/${hash}/guests`).then(async (r) => {
        if (!r.ok)
          throw new Error(
            (await r.json()).error ?? 'Erro ao carregar convidados'
          )
        return r.json()
      }),
  })

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground text-sm">Carregando...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <h1 className="text-xl font-bold">Lista de convidados indisponível</h1>
        <p className="text-muted-foreground mt-2 max-w-md text-sm">
          {error instanceof Error && error.message !== 'Not found'
            ? error.message
            : 'Este link não está disponível. Entre em contato com o Divercity Park.'}
        </p>
      </div>
    )
  }

  const { party } = data

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="mb-6 rounded-lg border bg-white p-5">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Divercity Park
        </p>
        <h1 className="mt-1 text-2xl font-bold">
          Festa de {party.customerName}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm first-letter:uppercase">
          {formatDate(party.date)} — das {formatTime(party.date)}
          {party.dateEnd ? ` às ${formatTime(party.dateEnd)}` : ''}
        </p>
        <p className="mt-3 text-sm">
          Preencha abaixo o nome de todas as crianças e adultos que irão à
          festa.
        </p>
      </div>
      <GuestList hash={hash} />
    </div>
  )
}
