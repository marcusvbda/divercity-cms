'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/admin/ui/select'
import type { ContractStatus, PartyStatus } from '@/types/parties'

export const PARTY_STATUS_LABELS: Record<PartyStatus, string> = {
  pending: 'Pendente',
  confirmed: 'Confirmada',
  cancelled: 'Cancelada',
  completed: 'Realizada',
}

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  draft: 'Rascunho',
  pending: 'Pendente',
  in_review: 'Em revisão',
  signed: 'Assinado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
}

const SELECTABLE_CONTRACT_STATUSES: ContractStatus[] = ['draft', 'pending', 'signed']

type StatusSelectProps<T extends string> = {
  value: T
  labels: Record<T, string>
  options: T[]
  endpoint: string
  errorMessage: string
  successMessage: string
  invalidateKeys: string[][]
  ariaLabel: string
}

function StatusSelect<T extends string>({
  value,
  labels,
  options,
  endpoint,
  errorMessage,
  successMessage,
  invalidateKeys,
  ariaLabel,
}: StatusSelectProps<T>) {
  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationFn: (status: T) =>
      fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }).then(async (r) => ({ ok: r.ok, body: await r.json().catch(() => null) })),
    onSuccess: ({ ok, body }) => {
      if (ok) {
        toast.success(successMessage)
        invalidateKeys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }))
      } else {
        toast.error(typeof body?.error === 'string' ? body.error : errorMessage)
      }
    },
    onError: () => toast.error(errorMessage),
  })

  const items = options.includes(value) ? options : [value, ...options]

  return (
    <Select
      value={value}
      onValueChange={(next) => next && next !== value && mutation.mutate(next as T)}
      disabled={mutation.isPending}
    >
      <SelectTrigger size="sm" className="h-7 w-auto min-w-28 gap-1 text-xs" aria-label={ariaLabel}>
        <SelectValue>{labels[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item} value={item}>
            {labels[item]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function PartyStatusSelect({ partyId, value }: { partyId: number; value: PartyStatus }) {
  return (
    <StatusSelect<PartyStatus>
      value={value}
      labels={PARTY_STATUS_LABELS}
      options={['pending', 'confirmed', 'completed', 'cancelled']}
      endpoint={`/api/admin/parties/${partyId}/status`}
      successMessage="Status da festa atualizado"
      errorMessage="Erro ao atualizar status da festa"
      invalidateKeys={[['admin', 'parties'], ['admin', 'contracts']]}
      ariaLabel="Status da festa"
    />
  )
}

export function ContractStatusSelect({ contractId, value }: { contractId: number; value: ContractStatus }) {
  return (
    <StatusSelect<ContractStatus>
      value={value}
      labels={CONTRACT_STATUS_LABELS}
      options={SELECTABLE_CONTRACT_STATUSES}
      endpoint={`/api/admin/contracts/${contractId}/status`}
      successMessage="Status do contrato atualizado"
      errorMessage="Erro ao atualizar status do contrato"
      invalidateKeys={[['admin', 'parties'], ['admin', 'contracts']]}
      ariaLabel="Status do contrato"
    />
  )
}
