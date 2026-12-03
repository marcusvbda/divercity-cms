'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeftIcon, PencilIcon } from 'lucide-react'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/admin/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/admin/ui/card'
import { Skeleton } from '@/components/admin/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/admin/ui/tabs'
import type { Contract, ContractStatus, ContractTemplate, Customer, Party } from '@/types/parties'

type CustomerParty = Party & { contract: Contract; contractTemplate: ContractTemplate | null }
type CustomerDetails = Customer & { parties: CustomerParty[] }

const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  draft: 'Rascunho',
  pending: 'Pendente',
  in_review: 'Em revisão',
  signed: 'Assinado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
}

function formatCPF(cpf: string) {
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

function formatPhone(phone: string | null | undefined) {
  if (!phone) return '—'
  return phone.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
}

function formatCEP(cep: string | null | undefined) {
  if (!cep) return '—'
  return cep.replace(/^(\d{5})(\d{3})$/, '$1-$2')
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm font-medium break-words whitespace-pre-wrap">{value}</dd>
    </div>
  )
}

function ContractSummary({ party }: { party: CustomerParty }) {
  const { contract, contractTemplate } = party

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>{contractTemplate?.name ?? 'Contrato sem modelo'}</CardTitle>
            <CardDescription>Festa em {formatDate(party.date)}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{CONTRACT_STATUS_LABELS[contract.status]}</Badge>
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/admin/parties/${party.id}`} />}>
              Ver festa
            </Button>
          </div>
        </div>
      </CardHeader>
    </Card>
  )
}

export default function CustomerDetailsPage() {
  const { id } = useParams<{ id: string }>()

  const { data: customer, isLoading } = useQuery<CustomerDetails>({
    queryKey: ['admin', 'customers', id, 'details'],
    queryFn: () => fetch(`/api/admin/customers/${id}/details`).then((r) => r.json()),
  })

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-60 w-full" />
      </div>
    )
  }

  if (!customer?.id) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
        <p className="text-muted-foreground text-sm">Cliente não encontrado.</p>
        <Button variant="outline" className="w-fit" nativeButton={false} render={<Link href="/admin/customers" />}>
          <ArrowLeftIcon className="size-4" />
          Voltar
        </Button>
      </div>
    )
  }

  const parties = customer.parties ?? []

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{customer.name}</h1>
          <p className="text-muted-foreground text-sm">Detalhes do cliente</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href="/admin/customers" />}>
            <ArrowLeftIcon className="size-4" />
            Voltar
          </Button>
          <Button nativeButton={false} render={<Link href={`/admin/customers/${customer.id}`} />}>
            <PencilIcon className="size-4" />
            Editar
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cadastro</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Info label="Nome" value={customer.name} />
            <Info label="CPF" value={customer.cpf ? formatCPF(customer.cpf) : '—'} />
            <Info label="Email" value={customer.email || '—'} />
            <Info label="Telefone" value={formatPhone(customer.phone)} />
            <Info label="RG" value={customer.rg || '—'} />
            <Info label="CEP" value={formatCEP(customer.zipCode)} />
            <Info label="Endereço" value={customer.address || '—'} />
            <Info label="Número" value={customer.addressNumber || '—'} />
            <Info label="Complemento" value={customer.complement || '—'} />
            <Info label="Bairro" value={customer.neighborhood || '—'} />
            <Info label="Cidade" value={customer.city || '—'} />
            <Info label="Estado" value={customer.state || '—'} />
          </dl>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Contratos</h2>
        {parties.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nenhum contrato vinculado a este cliente.</p>
        ) : parties.length === 1 ? (
          <ContractSummary party={parties[0]} />
        ) : (
          <Tabs defaultValue={String(parties[0].id)}>
            <TabsList>
              {parties.map((party) => (
                <TabsTrigger key={party.id} value={String(party.id)}>
                  {formatDate(party.date)}
                </TabsTrigger>
              ))}
            </TabsList>
            {parties.map((party) => (
              <TabsContent key={party.id} value={String(party.id)}>
                <ContractSummary party={party} />
              </TabsContent>
            ))}
          </Tabs>
        )}
      </div>
    </div>
  )
}
