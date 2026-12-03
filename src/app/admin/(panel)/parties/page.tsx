'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon, ListIcon, CalendarIcon, EyeIcon, TriangleAlertIcon } from 'lucide-react'
import { Button } from '@/components/admin/ui/button'
import { Badge } from '@/components/admin/ui/badge'
import { DataTable } from '@/components/admin/data-table'
import { Skeleton } from '@/components/admin/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/admin/ui/tabs'
import { EventCalendar } from '@/components/admin/calendar/event-calendar'
import type { CalendarEvent, CalendarEventColor } from '@/components/admin/calendar/calendar-types'
import type { Party, PartyStatus, ContractStatus, ContractPaymentStatus } from '@/types/parties'
import { CONTRACT_PAYMENT_STATUS_LABELS } from '@/lib/contract-defaults'
import { getPartyPendencies } from '@/lib/party-pendencies'
import { ContractStatusSelect, PartyStatusSelect } from '@/components/admin/status-selects'
import type { Column } from '@/components/admin/data-table'

const EVENT_COLOR: Record<PartyStatus, CalendarEventColor> = {
  pending: 'family',
  confirmed: 'holiday',
  completed: 'business',
  cancelled: 'etc',
}

const DEFAULT_DURATION_MS = 4 * 60 * 60 * 1000

function toCalendarEvent(party: Party): CalendarEvent {
  const start = new Date(party.date)
  const end = party.dateEnd ? new Date(party.dateEnd) : new Date(start.getTime() + DEFAULT_DURATION_MS)

  return {
    id: String(party.id),
    title: party.customer?.name ?? 'Festa',
    start,
    end,
    color: EVENT_COLOR[party.status],
    strikethrough: party.status === 'cancelled',
  }
}

const PAYMENT_STATUS_VARIANT: Record<ContractPaymentStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  unpaid: 'outline',
  partial: 'secondary',
  paid: 'default',
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

const columns: Column<Party>[] = [
  {
    key: 'date',
    header: 'Data',
    sortable: true,
    render: r => (
      <div className="flex flex-col gap-0.5">
        <span className="whitespace-nowrap">
          {new Date(r.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
        </span>
        <span className="text-muted-foreground text-xs">
          {new Date(r.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
    ),
  },
  {
    key: 'customer',
    header: 'Cliente / Contrato',
    render: r => (
      <div className="flex flex-col items-start gap-1">
        <span className="font-medium">{r.customer?.name}</span>
        <span className="text-muted-foreground text-xs">{r.contractTemplate?.name}</span>
        {r.contract ? (
          <ContractStatusSelect contractId={r.contract.id} value={r.contract.status} />
        ) : (
          <span className="text-muted-foreground text-xs">Sem contrato</span>
        )}
      </div>
    ),
  },
  {
    key: 'payment',
    header: 'Valor / Pagamento',
    render: r => (
      <div className="flex flex-col items-start gap-1">
        {r.contract?.value != null ? (
          <span className="whitespace-nowrap">{BRL.format(Number(r.contract.value))}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
        {r.contract && (
          <Badge variant={PAYMENT_STATUS_VARIANT[r.contract.paymentStatus]}>
            {CONTRACT_PAYMENT_STATUS_LABELS[r.contract.paymentStatus]}
          </Badge>
        )}
      </div>
    ),
  },
  {
    key: 'pendencies',
    header: 'Pendências',
    render: r => {
      const pendencies = getPartyPendencies(r)
      if (r.status === 'cancelled') return <span className="text-muted-foreground">—</span>
      if (pendencies.length === 0) return <Badge variant="outline">Em dia</Badge>
      return (
        <div className="flex flex-col items-start gap-1">
          <Badge variant="destructive">
            <TriangleAlertIcon className="size-3" />
            {pendencies.length} {pendencies.length === 1 ? 'pendência' : 'pendências'}
          </Badge>
          <ul className="text-muted-foreground flex flex-col text-xs">
            {pendencies.map(p => (
              <li key={p.key} title={p.detail}>
                {p.label}
              </li>
            ))}
          </ul>
        </div>
      )
    },
  },
  {
    key: 'status',
    header: 'Festa',
    sortable: true,
    render: r => <PartyStatusSelect partyId={r.id} value={r.status} />,
  },
]

export default function PartiesPage() {
  const [view, setView] = useState<'list' | 'calendar'>('list')

  const { data, isLoading, isError } = useQuery<{ data: Party[] }>({
    queryKey: ['admin', 'parties', 'calendar'],
    queryFn: () => fetch('/api/admin/parties?perPage=100').then(r => r.json()),
    enabled: view === 'calendar',
  })

  const calendarEvents = (data?.data ?? []).map(toCalendarEvent)

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Agenda</h1>
          <p className="text-muted-foreground text-sm">Festas cadastradas no Divercity Park</p>
        </div>
        <div className="flex items-center gap-2">
          <Tabs value={view} onValueChange={value => setView(value as 'list' | 'calendar')}>
            <TabsList>
              <TabsTrigger value="list">
                <ListIcon className="size-4" />
                Lista
              </TabsTrigger>
              <TabsTrigger value="calendar">
                <CalendarIcon className="size-4" />
                Calendário
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {view === 'list' && (
            <Button nativeButton={false} render={<Link href="/admin/parties/new" />}>
              <PlusIcon className="size-4" />
              Nova festa
            </Button>
          )}
        </div>
      </div>

      {view === 'calendar' ? (
        isLoading ? (
          <Skeleton className="h-150 w-full rounded-lg" />
        ) : isError ? (
          <p className="text-destructive text-sm">Não foi possível carregar a agenda.</p>
        ) : (
          <EventCalendar
            events={calendarEvents}
            newEventHref="/admin/parties/new"
            newEventLabel="Nova festa"
            getEventHref={event => `/admin/parties/${event.id}`}
          />
        )
      ) : (
        <DataTable<Party>
          queryKey={['admin', 'parties']}
          endpoint="/api/admin/parties"
          columns={columns}
          filters={[
            { key: 'customerName', placeholder: 'Buscar por cliente...', type: 'search' },
            {
              key: 'status',
              type: 'select',
              placeholder: 'Status da festa',
              options: [
                { label: 'Todos os status', value: '' },
                { label: 'Pendente', value: 'pending' },
                { label: 'Confirmada', value: 'confirmed' },
                { label: 'Realizada', value: 'completed' },
                { label: 'Cancelada', value: 'cancelled' },
              ],
            },
            { key: 'date', type: 'date' },
          ]}
          actions={party => (
            <Button variant="outline" nativeButton={false} render={<Link href={`/admin/parties/${party.id}`} />}>
              <EyeIcon className="size-4" />
              Ver
            </Button>
          )}
        />
      )}
    </div>
  )
}
