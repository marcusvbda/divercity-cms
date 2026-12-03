'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { BanIcon, Trash2Icon, TriangleAlertIcon } from 'lucide-react'
import { Skeleton } from '@/components/admin/ui/skeleton'
import { Button } from '@/components/admin/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/admin/ui/tabs'
import { PartyForm } from '../PartyForm'
import { PartyStatusSelect } from '@/components/admin/status-selects'
import type { PartyFormData } from '../PartyForm'
import { PartyContractTab } from './PartyContractTab'
import { getPartyPendencies } from '@/lib/party-pendencies'
import type { Party } from '@/types/parties'

export default function EditPartyPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const router = useRouter()

  const { data: party, isLoading } = useQuery<Party>({
    queryKey: ['admin', 'parties', id],
    queryFn: () => fetch(`/api/admin/parties/${id}`).then(r => r.json()),
  })

  const mutation = useMutation({
    mutationFn: (data: PartyFormData) =>
      fetch(`/api/admin/parties/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }).then(r => r.json()),
    onSuccess: (result) => {
      if (result?.id) {
        queryClient.invalidateQueries({ queryKey: ['admin', 'parties'] })
        toast.success('Festa atualizada')
      } else {
        toast.error(result?.error ?? 'Erro ao atualizar festa')
      }
    },
    onError: () => toast.error('Erro ao atualizar festa'),
  })

  const cancelMutation = useMutation({
    mutationFn: () =>
      fetch(`/api/admin/parties/${id}/cancel`, { method: 'POST' }).then(r => r.json()),
    onSuccess: (result) => {
      if (result?.id) {
        queryClient.setQueryData(['admin', 'parties', id], result)
        queryClient.invalidateQueries({ queryKey: ['admin', 'parties'] })
        toast.success('Festa cancelada')
      } else {
        toast.error(result?.error ?? 'Erro ao cancelar festa')
      }
    },
    onError: () => toast.error('Erro ao cancelar festa'),
  })

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/admin/parties/${id}`, { method: 'DELETE' })
      const json = await r.json().catch(() => null)
      if (!r.ok) throw new Error(json?.error)
      return json
    },
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['admin', 'parties', id] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'parties'] })
      toast.success('Festa excluída')
      router.push('/admin/parties')
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao excluir festa'),
  })

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-6">
        <Skeleton className="h-8 w-48" />
        <div className="flex max-w-xl flex-col gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
        </div>
      </div>
    )
  }

  const pendencies = party ? getPartyPendencies(party) : []

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">Festa — {party?.customer?.name}</h1>
            {party?.status && (
              <PartyStatusSelect partyId={party.id} value={party.status} />
            )}
          </div>
          <p className="text-muted-foreground text-sm">
            {party?.date && new Date(party.date).toLocaleDateString('pt-BR', {
              day: '2-digit', month: 'long', year: 'numeric',
            })}
          </p>
        </div>

        {party?.status && party.status !== 'cancelled' && party.status !== 'completed' && (
          <Button
            variant="outline"
            className="border-destructive text-destructive hover:bg-destructive/10"
            disabled={cancelMutation.isPending}
            onClick={() => {
              if (confirm('Cancelar esta festa? Isso também cancela o contrato em andamento, se houver.')) {
                cancelMutation.mutate()
              }
            }}
          >
            <BanIcon className="size-4" />
            {cancelMutation.isPending ? 'Cancelando...' : 'Cancelar festa'}
          </Button>
        )}

        {party?.status === 'cancelled' && (
          <Button
            variant="destructive"
            disabled={deleteMutation.isPending}
            onClick={() => {
              if (confirm('Excluir esta festa? O contrato e a lista de convidados também serão excluídos. Esta ação não pode ser desfeita.')) {
                deleteMutation.mutate()
              }
            }}
          >
            <Trash2Icon className="size-4" />
            {deleteMutation.isPending ? 'Excluindo...' : 'Excluir festa'}
          </Button>
        )}
      </div>

      {pendencies.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="flex items-center gap-2 font-medium">
            <TriangleAlertIcon className="size-4" />
            {pendencies.length} {pendencies.length === 1 ? 'pendência' : 'pendências'} nesta festa
          </p>
          <ul className="mt-2 flex list-disc flex-col gap-0.5 pl-6">
            {pendencies.map(p => (
              <li key={p.key}>
                {p.label}
                {p.detail && <span className="text-amber-800"> — {p.detail}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Tabs defaultValue="dados">
        <TabsList>
          <TabsTrigger value="dados">Dados</TabsTrigger>
          <TabsTrigger value="contrato">Contrato</TabsTrigger>
        </TabsList>

        <TabsContent value="dados" className="mt-4">
          <PartyForm
            mode="edit"
            defaultValues={party}
            onSubmit={mutation.mutate}
            isLoading={mutation.isPending}
          />
        </TabsContent>

        <TabsContent value="contrato" className="mt-4">
          <PartyContractTab partyId={id} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
