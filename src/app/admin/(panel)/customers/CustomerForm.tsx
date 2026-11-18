'use client'

import Link from 'next/link'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/admin/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/admin/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/admin/ui/field'
import { Input } from '@/components/admin/ui/input'
import { CustomerSchema, type CustomerInput } from '@/lib/schemas/parties'

function formatPhone(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

function formatCPF(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

function formatCEP(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 8)
  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`
}

type Props = {
  title: string
  description?: string
  defaultValues?: Partial<CustomerInput>
  onSubmit: (data: CustomerInput) => void
  isLoading?: boolean
}

export function CustomerForm({ title, description, defaultValues, onSubmit, isLoading }: Props) {
  const { register, handleSubmit, control, formState: { errors } } = useForm<CustomerInput>({
    resolver: zodResolver(CustomerSchema),
    defaultValues,
  })

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="name">Nome *</FieldLabel>
              <Input id="name" {...register('name')} placeholder="Nome completo" aria-invalid={!!errors.name} />
              {errors.name && <FieldError>{errors.name.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.cpf}>
              <FieldLabel htmlFor="cpf">CPF *</FieldLabel>
              <Controller
                name="cpf"
                control={control}
                render={({ field }) => (
                  <Input
                    id="cpf"
                    placeholder="000.000.000-00"
                    maxLength={14}
                    aria-invalid={!!errors.cpf}
                    value={formatCPF(field.value ?? '')}
                    onChange={e => field.onChange(e.target.value.replace(/\D/g, '').slice(0, 11))}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {errors.cpf && <FieldError>{errors.cpf.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.email}>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input id="email" type="email" {...register('email')} placeholder="email@exemplo.com" aria-invalid={!!errors.email} />
              {errors.email && <FieldError>{errors.email.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.phone}>
              <FieldLabel htmlFor="phone">Telefone</FieldLabel>
              <Controller
                name="phone"
                control={control}
                render={({ field }) => (
                  <Input
                    id="phone"
                    placeholder="(11) 99999-9999"
                    maxLength={15}
                    aria-invalid={!!errors.phone}
                    value={formatPhone(field.value ?? '')}
                    onChange={e => field.onChange(e.target.value.replace(/\D/g, '').slice(0, 11))}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {errors.phone && <FieldError>{errors.phone.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.rg}>
              <FieldLabel htmlFor="rg">RG</FieldLabel>
              <Input id="rg" {...register('rg')} placeholder="RG" aria-invalid={!!errors.rg} />
              {errors.rg && <FieldError>{errors.rg.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.zipCode}>
              <FieldLabel htmlFor="zipCode">CEP</FieldLabel>
              <Controller
                name="zipCode"
                control={control}
                render={({ field }) => (
                  <Input
                    id="zipCode"
                    placeholder="00000-000"
                    maxLength={9}
                    aria-invalid={!!errors.zipCode}
                    value={formatCEP(field.value ?? '')}
                    onChange={e => field.onChange(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {errors.zipCode && <FieldError>{errors.zipCode.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.address}>
              <FieldLabel htmlFor="address">Endereço</FieldLabel>
              <Input id="address" {...register('address')} placeholder="Rua, avenida..." aria-invalid={!!errors.address} />
              {errors.address && <FieldError>{errors.address.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.addressNumber}>
              <FieldLabel htmlFor="addressNumber">Número</FieldLabel>
              <Input id="addressNumber" {...register('addressNumber')} placeholder="Número" aria-invalid={!!errors.addressNumber} />
              {errors.addressNumber && <FieldError>{errors.addressNumber.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.complement}>
              <FieldLabel htmlFor="complement">Complemento</FieldLabel>
              <Input id="complement" {...register('complement')} placeholder="Apto, bloco..." aria-invalid={!!errors.complement} />
              {errors.complement && <FieldError>{errors.complement.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.neighborhood}>
              <FieldLabel htmlFor="neighborhood">Bairro</FieldLabel>
              <Input id="neighborhood" {...register('neighborhood')} placeholder="Bairro" aria-invalid={!!errors.neighborhood} />
              {errors.neighborhood && <FieldError>{errors.neighborhood.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.city}>
              <FieldLabel htmlFor="city">Cidade</FieldLabel>
              <Input id="city" {...register('city')} placeholder="Cidade" aria-invalid={!!errors.city} />
              {errors.city && <FieldError>{errors.city.message}</FieldError>}
            </Field>

            <Field data-invalid={!!errors.state}>
              <FieldLabel htmlFor="state">Estado</FieldLabel>
              <Controller
                name="state"
                control={control}
                render={({ field }) => (
                  <Input
                    id="state"
                    placeholder="UF"
                    maxLength={2}
                    aria-invalid={!!errors.state}
                    value={field.value ?? ''}
                    onChange={e => field.onChange(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2))}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {errors.state && <FieldError>{errors.state.message}</FieldError>}
            </Field>
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href="/admin/customers" />}>
            Cancelar
          </Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading ? 'Salvando...' : 'Salvar'}
          </Button>
        </CardFooter>
      </Card>
    </form>
  )
}
