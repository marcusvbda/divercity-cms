'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  CopyIcon,
  MessageCircleIcon,
  PlusIcon,
  PrinterIcon,
  XIcon,
} from 'lucide-react'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import type { Guest, GuestType, Party } from '@/types/parties'

type GuestsResponse = { guests: Guest[]; total: number; limit: number }

const COLUMNS: { type: GuestType; title: string; placeholder: string }[] = [
  { type: 'child', title: 'Crianças', placeholder: 'Nome da criança' },
  { type: 'adult', title: 'Adultos', placeholder: 'Nome do adulto' },
]

function GuestColumn({
  title,
  placeholder,
  guests,
  expected,
  disabled,
  onAdd,
  onRemove,
}: {
  title: string
  placeholder: string
  guests: Guest[]
  expected?: number | null
  disabled: boolean
  onAdd: (name: string) => Promise<void>
  onRemove: (guestId: number) => void
}) {
  const [name, setName] = useState('')

  async function submit() {
    const value = name.trim()
    if (!value) return
    await onAdd(value)
    setName('')
  }

  return (
    <div className="flex flex-1 flex-col gap-2">
      <h3 className="text-sm font-medium">
        {title} ({guests.length}
        {expected != null ? ` de ${expected} contratadas` : ''})
      </h3>
      <ol className="flex flex-col gap-1">
        {guests.map((guest, index) => (
          <li
            key={guest.id}
            className="bg-muted/40 flex items-center gap-2 rounded-md px-2 py-1 text-sm"
          >
            <span className="text-muted-foreground w-6 shrink-0 text-xs">
              {index + 1}.
            </span>
            <span className="flex-1">{guest.name}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Remover ${guest.name}`}
              onClick={() => onRemove(guest.id)}
            >
              <XIcon />
            </Button>
          </li>
        ))}
        {guests.length === 0 && (
          <li className="text-muted-foreground text-xs">
            Nenhum nome cadastrado.
          </li>
        )}
      </ol>
      <div className="flex gap-2">
        <Input
          value={name}
          placeholder={placeholder}
          maxLength={120}
          disabled={disabled}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void submit()
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !name.trim()}
          onClick={() => void submit()}
        >
          <PlusIcon className="size-4" />
          Adicionar
        </Button>
      </div>
    </div>
  )
}

export function GuestsEditor({
  party,
}: {
  party: Partial<Party> & { id: number }
}) {
  const queryClient = useQueryClient()
  const queryKey = ['admin', 'parties', String(party.id), 'guests']

  const { data, isLoading } = useQuery<GuestsResponse>({
    queryKey,
    queryFn: () =>
      fetch(`/api/admin/parties/${party.id}/guests`).then(async (r) => {
        if (!r.ok)
          throw new Error(
            (await r.json().catch(() => null))?.error ??
              'Erro ao carregar convidados'
          )
        return r.json()
      }),
  })

  function refresh() {
    queryClient.invalidateQueries({ queryKey })
    queryClient.invalidateQueries({ queryKey: ['admin', 'parties'] })
  }

  const addMutation = useMutation({
    mutationFn: async (payload: { name: string; type: GuestType }) => {
      const r = await fetch(`/api/admin/parties/${party.id}/guests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await r.json().catch(() => null)
      if (!r.ok)
        throw new Error(
          typeof json?.error === 'string'
            ? json.error
            : 'Erro ao adicionar convidado'
        )
      return json as Guest
    },
    onSuccess: refresh,
    onError: (error: Error) => toast.error(error.message),
  })

  const removeMutation = useMutation({
    mutationFn: async (guestId: number) => {
      const r = await fetch(
        `/api/admin/parties/${party.id}/guests/${guestId}`,
        { method: 'DELETE' }
      )
      if (!r.ok)
        throw new Error(
          (await r.json().catch(() => null))?.error ??
            'Erro ao remover convidado'
        )
    },
    onSuccess: refresh,
    onError: (error: Error) => toast.error(error.message),
  })

  const contract = party.contract
  const canShare =
    contract?.status === 'signed' || contract?.status === 'completed'
  const canGenerateList =
    canShare &&
    (contract?.paymentStatus === 'partial' ||
      contract?.paymentStatus === 'paid')

  async function getGuestsUrl() {
    let token = contract?.clientToken
    if (!token) {
      const result = await fetch(
        `/api/admin/contracts/${contract?.id}/generate-token`,
        { method: 'POST' }
      ).then((r) => r.json())
      token = result.clientToken
      queryClient.invalidateQueries({
        queryKey: ['admin', 'parties', String(party.id)],
      })
    }
    return `${window.location.origin}/convidados/${token}`
  }

  const copyMutation = useMutation({
    mutationFn: getGuestsUrl,
    onSuccess: (url) => {
      navigator.clipboard.writeText(url)
      toast.success('Link copiado para a área de transferência!')
    },
    onError: () => toast.error('Erro ao gerar link'),
  })

  const whatsappMutation = useMutation({
    mutationFn: getGuestsUrl,
    onSuccess: (url) => {
      const phoneDigits = party.customer?.phone?.replace(/\D/g, '') ?? ''
      const message = `Olá ${party.customer?.name ?? ''}! Para organizarmos a sua festa no Divercity Park, preencha neste link o nome das crianças e dos adultos que irão à festa: ${url}`
      window.open(
        `https://api.whatsapp.com/send/?phone=55${phoneDigits}&text=${encodeURIComponent(message)}`,
        '_blank',
        'noopener,noreferrer'
      )
    },
    onError: () => toast.error('Erro ao preparar envio'),
  })

  const guests = data?.guests ?? []
  const limitReached = !!data && data.total >= data.limit

  return (
    <div className="flex flex-col gap-4 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Nomes dos convidados</h3>
          <p className="text-muted-foreground text-xs">
            O cliente também pode preencher pelo link. Máximo de{' '}
            {data?.limit ?? 50} participantes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canShare || copyMutation.isPending}
            title={
              canShare
                ? undefined
                : 'Disponível depois que o contrato for marcado como assinado'
            }
            onClick={() => copyMutation.mutate()}
          >
            <CopyIcon className="size-4" />
            Copiar link
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={
              !canShare || !party.customer?.phone || whatsappMutation.isPending
            }
            title={
              !canShare
                ? 'Disponível depois que o contrato for marcado como assinado'
                : !party.customer?.phone
                  ? 'Cliente sem telefone cadastrado'
                  : undefined
            }
            onClick={() => whatsappMutation.mutate()}
          >
            <MessageCircleIcon className="size-4" />
            Enviar por WhatsApp
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!canGenerateList}
            title={
              canGenerateList
                ? undefined
                : 'Disponível com contrato assinado e pelo menos a reserva paga'
            }
            onClick={() =>
              window.open(
                `/admin/parties/${party.id}/convidados`,
                '_blank',
                'noopener,noreferrer'
              )
            }
          >
            <PrinterIcon className="size-4" />
            Gerar lista de entrada
          </Button>
        </div>
      </div>

      {isLoading ? (
        <p className="text-muted-foreground text-sm">
          Carregando convidados...
        </p>
      ) : (
        <div className="flex flex-col gap-6 sm:flex-row">
          {COLUMNS.map((column) => (
            <GuestColumn
              key={column.type}
              title={column.title}
              placeholder={column.placeholder}
              guests={guests.filter((g) => g.type === column.type)}
              expected={
                column.type === 'child'
                  ? party.childrenCount
                  : party.adultsCount
              }
              disabled={limitReached || addMutation.isPending}
              onAdd={(name) =>
                addMutation
                  .mutateAsync({ name, type: column.type })
                  .then(() => undefined)
              }
              onRemove={(guestId) => removeMutation.mutate(guestId)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
