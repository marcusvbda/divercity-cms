'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQuery, useMutation } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Contract, ContractVariableType, Party } from '@/types/parties'
import { INTAKE_FIELDS, buildContractValues, buildDefaultValues, getCustomerField, getDefaultVariableLabel, isAdultsCountVariable, isChildrenCountVariable, MAX_PARTICIPANTS, MIN_CHILDREN, isFullName, isRequiredIntakeField, utcDateInput } from '@/lib/contract-defaults'
import { renderContractBody } from '@/lib/contract-render'
import { ContractPreview } from '@/components/ui/contract-preview'
import { DIGITAL_SIGNATURE_ENABLED } from '@/lib/digital-signature'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  CARD_INSTALLMENTS,
  PAYMENT_METHODS,
  PAYMENT_PLANS,
  getPaymentPlanNotes,
  validatePaymentChoice,
} from '@/lib/payment-choice'
import { GuestList } from './GuestList'

type Props = { hash: string }


function getDefaultInputProps(key: string) {
  if (isChildrenCountVariable(key)) return { type: 'number', inputMode: 'numeric' as const, min: MIN_CHILDREN, max: MAX_PARTICIPANTS, step: 1 }
  if (isAdultsCountVariable(key)) return { type: 'number', inputMode: 'numeric' as const, min: 0, max: MAX_PARTICIPANTS, step: 1 }
  if (key === 'festa_date') return { type: 'date' }
  if (key === 'festa_starttime' || key === 'festa_endtime') return { type: 'time' }
  const field = getCustomerField(key)
  if (field === 'email') return { type: 'email' }
  if (field === 'phone') return { type: 'tel', inputMode: 'tel' as const }
  if (field === 'zipCode') return { type: 'text', inputMode: 'numeric' as const, maxLength: 9 }
  if (field === 'state') return { type: 'text', maxLength: 2 }
  return { type: 'text' }
}

export function ClientPortal({ hash }: Props) {
  const searchParams = useSearchParams()
  const dsEvent = searchParams.get('ds_event')

  const [stepOverride, setStepOverride] = useState<number | null>(null)
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({})
  const [showChildrenError, setShowChildrenError] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [showPaymentError, setShowPaymentError] = useState(false)
  const [paymentDraft, setPaymentDraft] = useState<{ plan: string; method: string; installments: string } | null>(null)

  const {
    data: contract,
    isLoading,
    error,
  } = useQuery<Contract>({
    queryKey: ['client', 'contract', hash],
    queryFn: () =>
      fetch(`/api/client/contract/${hash}`).then(async (r) => {
        if (!r.ok) throw new Error('not_found')
        return r.json()
      }),
    retry: false,
  })

  const saveMutation = useMutation({
    mutationFn: ({
      values,
      payment,
    }: {
      values: Record<string, string>
      payment?: { plan: string; method: string; installments: number | null }
    }) =>
      fetch(`/api/client/contract/${hash}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fieldValues: values, payment }),
      }).then(async (r) => {
        if (!r.ok) {
          const body = await r.json().catch(() => null)
          throw new Error(typeof body?.error === 'string' ? body.error : 'Erro ao salvar seus dados')
        }
        return r.json()
      }),
    onSuccess: () => {
      setSubmitted(true)
    },
  })

  const signMutation = useMutation({
    mutationFn: () =>
      fetch(`/api/client/contract/${hash}/sign`, { method: 'POST' }).then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error ?? 'Erro ao iniciar assinatura')
        return r.json() as Promise<{ url: string }>
      }),
    onSuccess: ({ url }) => {
      window.location.href = url
    },
  })

  // Derived values computed unconditionally (safe before hooks)
  const existingValues = (contract?.fieldValues as Record<string, string>) ?? {}
  const contractParty = (contract as Contract & { party?: Party & { contractTemplate?: { variables?: string[]; body?: string; variableTypes?: Record<string, ContractVariableType>; variableLabels?: Record<string, string> } } })?.party
  const template = contractParty?.contractTemplate
  const defaultValues = contractParty ? buildDefaultValues(contractParty as unknown as Parameters<typeof buildDefaultValues>[0]) : {}
  const mergedValues = { ...defaultValues, ...existingValues, ...(contract ? buildContractValues(contract) : {}) }

  const variableTypes = template?.variableTypes ?? {}
  const labelFor = (v: string) => getDefaultVariableLabel(v)
  const editableVars = INTAKE_FIELDS
  const paymentChoice = paymentDraft ?? {
    plan: contract?.paymentPlan ?? '',
    method: contract?.paymentMethod ?? '',
    installments: contract?.cardInstallments ? String(contract.cardInstallments) : '',
  }
  const paymentPayload = {
    plan: paymentChoice.plan,
    method: paymentChoice.method,
    installments: paymentChoice.method === 'card' && paymentChoice.installments ? Number(paymentChoice.installments) : null,
  }
  const paymentError = validatePaymentChoice(paymentPayload)
  const defaultStep = dsEvent === 'signing_complete' ? 4 : 1
  const step = stepOverride ?? defaultStep
  const totalSteps = 2 + (DIGITAL_SIGNATURE_ENABLED ? 1 : 0)
  const stepNumber = (n: number) => n
  const inputValue = (v: string) => {
    if (fieldValues[v] !== undefined) return fieldValues[v]
    if (v === 'festa_date') return utcDateInput(contractParty?.date)
    return mergedValues[v] ?? ''
  }
  const childrenVar = editableVars.find(isChildrenCountVariable)
  const childrenInvalid =
    childrenVar !== undefined && !(/^\d+$/.test(inputValue(childrenVar).trim()) && Number(inputValue(childrenVar)) >= MIN_CHILDREN)
  const adultsVar = editableVars.find(isAdultsCountVariable)
  const adultsInvalid =
    adultsVar !== undefined && inputValue(adultsVar).trim() !== '' && !/^\d+$/.test(inputValue(adultsVar).trim())
  const participantsTotal =
    (childrenVar !== undefined ? Number(inputValue(childrenVar)) || 0 : 0) +
    (adultsVar !== undefined ? Number(inputValue(adultsVar)) || 0 : 0)
  const missingRequiredVars = editableVars.filter(
    (v) => isRequiredIntakeField(v) && inputValue(v).trim() === '',
  )
  const nameIncomplete = !missingRequiredVars.includes('cliente_name') && !isFullName(inputValue('cliente_name'))
  const hasFieldErrors = missingRequiredVars.length > 0 || nameIncomplete
  const participantsTooMany = participantsTotal > MAX_PARTICIPANTS

  const completeMutation = useMutation({
    mutationFn: () =>
      fetch(`/api/client/contract/${hash}/complete`, { method: 'POST' }).then((r) => r.json()),
  })

  // Quando volta do DocuSign, confirma assinatura e atualiza contrato + festa
  useEffect(() => {
    if (dsEvent === 'signing_complete') {
      completeMutation.mutate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground text-sm">Carregando...</p>
      </div>
    )
  }

  if (submitted) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-4">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-950/30">
            <svg
              className="h-8 w-8 text-green-600 dark:text-green-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold">Respostas enviadas!</h1>
          <p className="text-muted-foreground mt-3 text-sm">Recebemos as suas respostas.</p>
          <p className="text-muted-foreground mt-2 text-xs">
            Em caso de dúvidas, entre em contato com o Divercity Park.
          </p>
        </div>
      </div>
    )
  }

  if (error || !contract || !contract.clientLinkOpen) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4">
        <div className="text-center">
          <h1 className="text-xl font-bold">Link Indisponível</h1>
          <p className="text-muted-foreground mt-2 text-sm">
            Este link está indisponível no momento. Por favor, entre em contato com o Divercity
            Park.
          </p>
        </div>
      </div>
    )
  }

  if (contract.status === 'cancelled' || contractParty?.status === 'cancelled') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4">
        <div className="text-center">
          <h1 className="text-xl font-bold">Reserva cancelada</h1>
          <p className="text-muted-foreground mt-2 text-sm">
            Esta reserva foi cancelada. Se você acredita que isso é um engano, entre em contato
            com o Divercity Park.
          </p>
        </div>
      </div>
    )
  }

  if (contract.status === 'signed' || contract.status === 'completed') {
    const renderedBody = renderContractBody(contract.body, mergedValues, variableTypes, { highlightMissing: true })
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="mb-6 rounded-lg bg-green-50 p-4 text-center dark:bg-green-950/20">
          <p className="font-semibold text-green-700 dark:text-green-400">Contrato assinado</p>
        </div>
        <ContractPreview html={renderedBody} />
        <GuestList hash={hash} />
      </div>
    )
  }

  if (step === 1) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="mb-8">
          <h1 className="text-xl font-bold">Preencha seus dados</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Complete as informações do seu contrato.
          </p>
        </div>

        <div className="flex flex-col gap-4">
          {editableVars.map((variable) => {
            const inputProps = getDefaultInputProps(variable)
            return (
              <div key={variable} className="flex flex-col gap-1.5">
                <Label htmlFor={`var-${variable}`}>
                  {labelFor(variable)}
                  {(isChildrenCountVariable(variable) || isRequiredIntakeField(variable)) && ' *'}
                </Label>
                <Input
                  id={`var-${variable}`}
                  {...inputProps}
                  required={isChildrenCountVariable(variable) || isRequiredIntakeField(variable)}
                  placeholder={labelFor(variable)}
                  value={inputValue(variable)}
                  onChange={(e) =>
                    setFieldValues((prev) => ({ ...prev, [variable]: e.target.value }))
                  }
                />
                {isAdultsCountVariable(variable) && showChildrenError && adultsInvalid && (
                  <p className="text-xs text-red-700">Informe a quantidade de adultos (0 ou mais).</p>
                )}
                {isChildrenCountVariable(variable) && showChildrenError && childrenInvalid && (
                  <p className="text-xs text-red-700">
                    Informe a quantidade de crianças (mínimo {MIN_CHILDREN}).
                  </p>
                )}
                {showChildrenError && missingRequiredVars.includes(variable) && (
                  <p className="text-xs text-red-700">Campo obrigatório.</p>
                )}
                {variable === 'cliente_name' && showChildrenError && nameIncomplete && (
                  <p className="text-xs text-red-700">Informe o nome completo (nome e sobrenome).</p>
                )}
                {isChildrenCountVariable(variable) && Number(inputValue(variable)) > 10 && (
                  <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/20 dark:text-amber-400">
                    Atenção: se comparecerem menos crianças do que a quantidade informada, o valor dos
                    passaportes não será reembolsado.
                  </p>
                )}
              </div>
            )
          })}

          {participantsTooMany && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/20 dark:text-amber-400">
              A soma de adultos e crianças não pode ultrapassar {MAX_PARTICIPANTS} pessoas. Atualmente são{' '}
              {participantsTotal}.
            </p>
          )}

          <div className="flex flex-col gap-4 rounded-lg border p-4">
            <div>
              <p className="text-sm font-semibold">Forma de pagamento *</p>
              <p className="text-muted-foreground text-xs">Escolha uma das opções:</p>
            </div>
            <RadioGroup
              value={paymentChoice.plan}
              onValueChange={(plan) => setPaymentDraft({ ...paymentChoice, plan: String(plan) })}
            >
              {PAYMENT_PLANS.map((plan) => (
                <div key={plan.value} className="flex items-start gap-3">
                  <RadioGroupItem value={plan.value} id={`plan-${plan.value}`} className="mt-1" />
                  <Label htmlFor={`plan-${plan.value}`} className="flex flex-col items-start gap-0.5 font-normal">
                    <span className="font-medium">
                      Opção {plan.number} | {plan.title}
                    </span>
                    <span className="text-muted-foreground text-xs">{plan.description}</span>
                  </Label>
                </div>
              ))}
            </RadioGroup>

            {paymentChoice.plan && (
              <div className="flex flex-col gap-1 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/20 dark:text-amber-400">
                {getPaymentPlanNotes(paymentChoice.plan, childrenVar ? Number(inputValue(childrenVar)) || 0 : 0).map((note) => (
                  <p key={note}>{note}</p>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium">Como deseja pagar?</p>
              <RadioGroup
                value={paymentChoice.method}
                onValueChange={(method) =>
                  setPaymentDraft({
                    ...paymentChoice,
                    method: String(method),
                    installments: method === 'card' ? paymentChoice.installments : '',
                  })
                }
              >
                {PAYMENT_METHODS.map((method) => (
                  <div key={method.value} className="flex items-center gap-3">
                    <RadioGroupItem value={method.value} id={`method-${method.value}`} />
                    <Label htmlFor={`method-${method.value}`} className="font-normal">
                      {method.label}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </div>

            {paymentChoice.method === 'card' && (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium">Parcelamento no cartão</p>
                <RadioGroup
                  className="flex gap-4"
                  value={paymentChoice.installments}
                  onValueChange={(installments) =>
                    setPaymentDraft({ ...paymentChoice, installments: String(installments) })
                  }
                >
                  {CARD_INSTALLMENTS.map((n) => (
                    <div key={n} className="flex items-center gap-2">
                      <RadioGroupItem value={String(n)} id={`installments-${n}`} />
                      <Label htmlFor={`installments-${n}`} className="font-normal">
                        {n}x
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>
            )}

            {showPaymentError && paymentError && <p className="text-xs text-red-700">{paymentError}</p>}
          </div>

          <Button
            className="mt-2"
            onClick={() => {
              if (hasFieldErrors || childrenInvalid || adultsInvalid) {
                setShowChildrenError(true)
                return
              }
              if (participantsTooMany) return
              if (paymentError) {
                setShowPaymentError(true)
                return
              }
              saveMutation.mutate({
                values: Object.fromEntries(
                  editableVars
                    .map((v) => [v, inputValue(v).trim()] as const)
                    .filter(([, value]) => value !== ''),
                ),
                payment: paymentPayload,
              })
            }}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? 'Enviando...' : 'Enviar respostas'}
          </Button>
          {saveMutation.error && (
            <p className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
              {(saveMutation.error as Error).message}
            </p>
          )}
        </div>
      </div>
    )
  }

  if (step === 4) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-4">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-950/30">
            <svg
              className="h-8 w-8 text-green-600 dark:text-green-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold">Contrato assinado!</h1>
          <p className="text-muted-foreground mt-3 text-sm">
            Recebemos sua assinatura. Nossa equipe irá revisar e confirmar sua festa em breve.
          </p>
          <p className="text-muted-foreground mt-2 text-xs">
            Em caso de dúvidas, entre em contato com o Divercity Park.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="mb-8">
        <div className="text-muted-foreground mb-2 text-xs">Passo {stepNumber(3)} de {totalSteps}</div>
        <h1 className="text-xl font-bold">Assinar contrato</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Assine digitalmente para confirmar o seu contrato.
        </p>
      </div>

      <div className="mb-6 rounded-lg border p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-950/30">
            <svg
              className="h-5 w-5 text-blue-600 dark:text-blue-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
              />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium">Assinatura segura via DocuSign</p>
            <p className="text-muted-foreground text-xs">
              Você será redirecionado para assinar o contrato digitalmente.
            </p>
          </div>
        </div>
        <ul className="text-muted-foreground space-y-1.5 text-xs">
          <li className="flex items-center gap-2">
            <span className="h-1 w-1 shrink-0 rounded-full bg-current" />
            Assinatura com validade jurídica
          </li>
          <li className="flex items-center gap-2">
            <span className="h-1 w-1 shrink-0 rounded-full bg-current" />
            Processo 100% digital, sem papel
          </li>
          <li className="flex items-center gap-2">
            <span className="h-1 w-1 shrink-0 rounded-full bg-current" />
            Cópia enviada por e-mail após assinatura
          </li>
        </ul>
      </div>

      {signMutation.error && (
        <p className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/20 dark:text-red-400">
          {(signMutation.error as Error).message}
        </p>
      )}

      <div className="flex gap-3">
        <Button variant="outline" onClick={() => setStepOverride(2)}>
          Voltar
        </Button>
        <Button onClick={() => signMutation.mutate()} disabled={signMutation.isPending} className="flex-1">
          {signMutation.isPending ? 'Abrindo DocuSign...' : 'Assinar contrato'}
        </Button>
      </div>
    </div>
  )
}
