'use client'

import { Input } from '@/components/admin/ui/input'
import { Label } from '@/components/admin/ui/label'

export type PartialPaymentValues = {
  entryAmount: string
  entryDate: string
  settlementAmount: string
  settlementDate: string
}

type Props = {
  idPrefix: string
  values: PartialPaymentValues
  onChange: (values: PartialPaymentValues) => void
  errors: Partial<Record<keyof PartialPaymentValues, string>>
  disabled?: boolean
  contractValue: number | null
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function toCents(value: string) {
  const n = Number(value)
  return value.trim() !== '' && Number.isFinite(n) ? Math.round(n * 100) : null
}

export function PartialPaymentFields({ idPrefix, values, onChange, errors, disabled, contractValue }: Props) {
  const set = (key: keyof PartialPaymentValues, value: string) => onChange({ ...values, [key]: value })

  const entry = toCents(values.entryAmount)
  const settlement = toCents(values.settlementAmount)
  const total = contractValue !== null ? Math.round(contractValue * 100) : null
  const showMismatch = entry !== null && settlement !== null && total !== null && entry + settlement !== total

  function renderRow(
    title: string,
    amountKey: 'entryAmount' | 'settlementAmount',
    dateKey: 'entryDate' | 'settlementDate',
  ) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{title}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idPrefix}-${amountKey}`}>Valor *</Label>
            <div className="relative">
              <span className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm">
                R$
              </span>
              <Input
                id={`${idPrefix}-${amountKey}`}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                className="pl-9"
                placeholder="0,00"
                value={values[amountKey]}
                disabled={disabled}
                onChange={(e) => set(amountKey, e.target.value)}
                aria-invalid={!!errors[amountKey]}
              />
            </div>
            {errors[amountKey] && <p className="text-destructive text-xs">{errors[amountKey]}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idPrefix}-${dateKey}`}>Data *</Label>
            <Input
              id={`${idPrefix}-${dateKey}`}
              type="date"
              value={values[dateKey]}
              disabled={disabled}
              onChange={(e) => set(dateKey, e.target.value)}
              aria-invalid={!!errors[dateKey]}
            />
            {errors[dateKey] && <p className="text-destructive text-xs">{errors[dateKey]}</p>}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border p-4">
      {renderRow('Entrada', 'entryAmount', 'entryDate')}
      {renderRow('Quitação', 'settlementAmount', 'settlementDate')}
      {showMismatch && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Entrada + quitação somam {BRL.format((entry! + settlement!) / 100)}, diferente do valor do contrato (
          {BRL.format(total! / 100)}).
        </p>
      )}
    </div>
  )
}
