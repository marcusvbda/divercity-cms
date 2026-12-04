'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  CircleIcon,
  ClockIcon,
  PartyPopperIcon,
  PhoneIcon,
  PrinterIcon,
} from 'lucide-react'
import { CONTRACT_PAYMENT_STATUS_LABELS } from '@/lib/contract-defaults'
import {
  PAYMENT_PLANS,
  buildPaymentChoiceValues,
  getPaymentPlanNotes,
} from '@/lib/payment-choice'
import type { Guest, Party } from '@/types/parties'

const MIN_ROWS = 25

const BRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function formatShortDate(value: string) {
  return new Date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  })
}

function formatPhone(value?: string | null) {
  const digits = (value ?? '')
    .replace(/\D/g, '')
    .replace(/^55(?=\d{10,11}$)/, '')
  if (digits.length === 11)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
  if (digits.length === 10)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return value ?? ''
}

function GuestRows({
  guests,
  color,
  total,
}: {
  guests: Guest[]
  color: string
  total: number
}) {
  return (
    <ol className="flex flex-col">
      {Array.from({ length: total }).map((_, index) => {
        const guest = guests[index]
        return (
          <li
            key={index}
            className="flex h-[7.4mm] break-inside-avoid items-center gap-2 border-b border-dashed border-gray-300"
          >
            <span
              className="font-heading flex size-[5mm] shrink-0 items-center justify-center rounded-full text-[8pt] font-bold text-white"
              style={{ backgroundColor: color }}
            >
              {index + 1}
            </span>
            <span className="size-[4.6mm] shrink-0 rounded-[1mm] border-[0.4mm] border-gray-400" />
            <span className="flex-1 truncate text-[10.5pt] font-semibold text-gray-800">
              {guest?.name ?? ''}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function ListColumn({
  title,
  color,
  guests,
  expected,
}: {
  title: string
  color: string
  guests: Guest[]
  expected?: number | null
}) {
  const rows = Math.max(MIN_ROWS, guests.length)
  return (
    <section className="flex-1">
      <div
        className="font-heading mb-1 flex items-center justify-between rounded-lg px-3 py-1.5 text-white"
        style={{ backgroundColor: color }}
      >
        <span className="text-[13pt] font-bold tracking-wide uppercase">
          {title}
        </span>
        <span className="text-[9pt] font-semibold opacity-90">
          {guests.length}
          {expected != null ? ` de ${expected}` : ''}
        </span>
      </div>
      <GuestRows guests={guests} color={color} total={rows} />
    </section>
  )
}

function InfoCard({
  title,
  color,
  children,
}: {
  title: string
  color: string
  children: React.ReactNode
}) {
  return (
    <section
      className="break-inside-avoid overflow-hidden rounded-xl border-2"
      style={{ borderColor: color }}
    >
      <h3
        className="font-heading px-4 py-1.5 text-[12pt] font-bold tracking-wide text-white uppercase"
        style={{ backgroundColor: color }}
      >
        {title}
      </h3>
      <div className="flex flex-col gap-1.5 px-4 py-3 text-[10.5pt] text-gray-800">
        {children}
      </div>
    </section>
  )
}

function Line({ label, value }: { label: string; value?: string | null }) {
  return (
    <p>
      <span className="font-semibold text-gray-500">{label}: </span>
      <span className="font-semibold">{value || 'A definir'}</span>
    </p>
  )
}

export function GuestListSheet({
  partyId,
  logoUrl,
}: {
  partyId: string
  logoUrl?: string
}) {
  const partyQuery = useQuery<Party>({
    queryKey: ['admin', 'parties', partyId],
    queryFn: () =>
      fetch(`/api/admin/parties/${partyId}`).then(async (r) => {
        if (!r.ok) throw new Error('Festa não encontrada')
        return r.json()
      }),
  })

  const guestsQuery = useQuery<{ guests: Guest[] }>({
    queryKey: ['admin', 'parties', partyId, 'guests'],
    queryFn: () =>
      fetch(`/api/admin/parties/${partyId}/guests`).then(async (r) => {
        if (!r.ok) throw new Error('Erro ao carregar convidados')
        return r.json()
      }),
  })

  const party = partyQuery.data
  const guests = guestsQuery.data?.guests ?? []

  if (partyQuery.isLoading || guestsQuery.isLoading) {
    return <p className="text-muted-foreground p-8 text-sm">Carregando...</p>
  }

  if (partyQuery.isError || !party) {
    return (
      <p className="text-destructive p-8 text-sm">
        Não foi possível carregar a festa.
      </p>
    )
  }

  const contract = party.contract
  const isSigned =
    contract?.status === 'signed' || contract?.status === 'completed'
  const isReservationPaid =
    contract?.paymentStatus === 'partial' || contract?.paymentStatus === 'paid'

  if (!isSigned || !isReservationPaid) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4 p-8">
        <h1 className="font-heading text-2xl font-bold">
          Lista de entrada indisponível
        </h1>
        <p className="text-sm text-gray-600">
          A lista é liberada quando o contrato está assinado e pelo menos a
          reserva foi paga.
        </p>
        <ul className="flex flex-col gap-2 text-sm">
          {[
            { ok: isSigned, label: 'Contrato assinado' },
            {
              ok: isReservationPaid,
              label: 'Reserva paga (pagamento parcial ou total)',
            },
          ].map((item) => (
            <li key={item.label} className="flex items-center gap-2">
              {item.ok ? (
                <CheckCircle2Icon className="size-4 text-green-600" />
              ) : (
                <CircleIcon className="size-4 text-gray-400" />
              )}
              {item.label}
            </li>
          ))}
        </ul>
        <Link
          href={`/admin/parties/${partyId}`}
          className="text-sm font-medium underline"
        >
          Voltar para a festa
        </Link>
      </div>
    )
  }

  const children = guests.filter((g) => g.type === 'child')
  const adults = guests.filter((g) => g.type === 'adult')
  const missingChildren = Math.max(
    0,
    (party.childrenCount ?? 0) - children.length
  )

  const paymentValues = buildPaymentChoiceValues(contract)
  const plan = PAYMENT_PLANS.find((p) => p.value === contract.paymentPlan)
  const planNotes = contract.paymentPlan
    ? getPaymentPlanNotes(contract.paymentPlan, party.childrenCount ?? 0)
    : []
  const contractValue =
    contract.value == null ? null : BRL.format(Number(contract.value))
  const timeRange = `${formatTime(party.date)}${party.dateEnd ? ` às ${formatTime(party.dateEnd)}` : ''}`

  return (
    <div className="min-h-screen bg-gray-100 print:bg-white">
      <style>{`@page { size: A4 portrait; margin: 8mm; } @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>

      <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-2 py-4 print:hidden">
        <Link
          href={`/admin/parties/${partyId}`}
          className="flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeftIcon className="size-4" />
          Voltar para a festa
        </Link>
        <div className="flex items-center gap-3">
          {missingChildren > 0 && (
            <span className="text-xs text-amber-700">
              Faltam {missingChildren}{' '}
              {missingChildren === 1 ? 'nome' : 'nomes'} de criança
            </span>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="bg-brand-pink flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white shadow hover:opacity-90"
          >
            <PrinterIcon className="size-4" />
            Imprimir / Salvar PDF
          </button>
        </div>
      </div>

      <article className="font-body mx-auto w-[210mm] bg-white p-[8mm] text-gray-900 shadow-lg print:w-auto print:p-0 print:shadow-none">
        <div className="mb-3 flex h-[3mm] overflow-hidden rounded-full">
          {['#12C7C8', '#8E4CCF', '#FF4F8A', '#9AD94B', '#FFD23F'].map((c) => (
            <span key={c} className="flex-1" style={{ backgroundColor: c }} />
          ))}
        </div>

        <header className="mb-3 flex items-center justify-between gap-4">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt="Divercity Park"
              className="h-[16mm] w-auto object-contain"
            />
          ) : (
            <span className="font-heading text-2xl font-bold">
              Divercity Park
            </span>
          )}
          <div className="text-right">
            <p className="font-heading text-[22pt] leading-none font-bold text-[#8E4CCF]">
              Lista de entrada
            </p>
            <p className="mt-1 text-[9pt] text-gray-500">
              Marque a chegada de cada convidado
            </p>
          </div>
        </header>

        <section className="mb-4 flex items-stretch gap-4 rounded-2xl border-2 border-[#FFD23F] bg-[#FFD23F]/15 px-5 py-3">
          <div className="flex flex-1 flex-col justify-center">
            <p className="flex items-center gap-1.5 text-[9pt] font-semibold tracking-wide text-gray-500 uppercase">
              <PartyPopperIcon className="size-3.5" />
              Festa de
            </p>
            <p className="font-heading text-[24pt] leading-tight font-bold text-gray-900">
              {party.customer?.name}
            </p>
          </div>
          <div className="flex flex-col justify-center gap-1 text-[10.5pt] font-semibold">
            <p className="flex items-center gap-2">
              <CalendarDaysIcon className="size-4 text-[#FF4F8A]" />
              <span className="first-letter:uppercase">
                {formatDate(party.date)}
              </span>
            </p>
            <p className="flex items-center gap-2">
              <ClockIcon className="size-4 text-[#12C7C8]" />
              {timeRange}
            </p>
            {party.customer?.phone && (
              <p className="flex items-center gap-2">
                <PhoneIcon className="size-4 text-[#8E4CCF]" />
                {formatPhone(party.customer.phone)}
              </p>
            )}
          </div>
        </section>

        <div className="flex gap-5">
          <ListColumn
            title="Crianças"
            color="#FF4F8A"
            guests={children}
            expected={party.childrenCount}
          />
          <ListColumn
            title="Adultos"
            color="#12C7C8"
            guests={adults}
            expected={party.adultsCount}
          />
        </div>

        <div className="mt-6 flex break-before-page flex-col gap-4 print:mt-0">
          <h2 className="font-heading text-[18pt] font-bold text-[#8E4CCF]">
            Informações da festa
          </h2>

          <p className="rounded-xl bg-[#FFD23F]/25 px-4 py-2.5 text-[11pt] font-bold text-gray-800">
            Os clientes levam as próprias bebidas e comidas.
          </p>

          <InfoCard title="Ingressos" color="#12C7C8">
            {plan ? (
              <>
                <p className="font-bold">
                  {paymentValues.contrato_forma_pagamento ||
                    paymentValues.contrato_opcao_pagamento}
                </p>
                {planNotes.map((note) => (
                  <p key={note} className="text-gray-700">
                    {note}
                  </p>
                ))}
              </>
            ) : (
              <p className="text-gray-500">
                Forma de pagamento dos ingressos ainda não escolhida.
              </p>
            )}
          </InfoCard>

          <InfoCard title="Salão" color="#FF4F8A">
            <Line label="Valor do contrato" value={contractValue} />
            <Line
              label="Pagamento"
              value={CONTRACT_PAYMENT_STATUS_LABELS[contract.paymentStatus]}
            />
            {contract.paymentStatus === 'partial' && (
              <>
                <Line
                  label="Entrada"
                  value={
                    contract.entryAmount
                      ? `${BRL.format(Number(contract.entryAmount))}${contract.entryDate ? ` em ${formatShortDate(contract.entryDate)}` : ''}`
                      : null
                  }
                />
                <Line
                  label="Quitação"
                  value={
                    contract.settlementAmount
                      ? `${BRL.format(Number(contract.settlementAmount))}${contract.settlementDate ? ` em ${formatShortDate(contract.settlementDate)}` : ''}`
                      : null
                  }
                />
              </>
            )}
          </InfoCard>

          <InfoCard title="Decoração" color="#9AD94B">
            <Line label="Decoradores" value={party.decorationBy} />
            <Line
              label="Horário da decoração"
              value={
                party.decorationSetupTime
                  ? `a partir das ${party.decorationSetupTime}`
                  : null
              }
            />
            <Line
              label="Retirada do material"
              value={party.decorationRemovalTime}
            />
          </InfoCard>

          <section className="break-inside-avoid">
            <h3 className="font-heading mb-1 text-[12pt] font-bold text-gray-700">
              Observações
            </h3>
            <div className="flex flex-col">
              {Array.from({ length: 8 }).map((_, index) => (
                <span
                  key={index}
                  className="h-[9mm] border-b border-dashed border-gray-300"
                />
              ))}
            </div>
          </section>
        </div>

        <footer className="mt-4 text-center text-[8pt] text-gray-400">
          Divercity Park · gerado em {new Date().toLocaleDateString('pt-BR')}
        </footer>
      </article>
      <div className="h-8 print:hidden" />
    </div>
  )
}
