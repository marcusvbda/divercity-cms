'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useSearchParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { supabaseBrowser } from '@/lib/supabase-browser'
import { loginSchema, type LoginFormData } from '@/lib/schemas/auth'
import { AuthCard } from '@/components/admin/auth-card'
import { AuthPasswordInput } from '@/components/admin/auth-password-input'
import { Button } from '@/components/admin/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/admin/ui/field'
import { Input } from '@/components/admin/ui/input'

const CAPABILITIES = [
  'Ver a agenda de festas, contratos, clientes e modelos de contrato',
  'Criar e editar festas, clientes e dados de contrato (variáveis, valor e pagamento)',
  'Gerar o link do contrato para o cliente e marcar o contrato como enviado',
]

const RESTRICTIONS = 'Não exclui nem cancela nada e não marca contratos como assinados. Isso só é feito no painel.'

type Eligibility = { eligible: boolean }

function LoginStep({ onSignedIn }: { onSignedIn: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({ resolver: zodResolver(loginSchema) })

  const { mutate, isPending } = useMutation({
    mutationFn: async (data: LoginFormData) => {
      const { error } = await supabaseBrowser.auth.signInWithPassword({
        email: data.identifier,
        password: data.password,
      })
      if (error) throw new Error('E-mail ou senha inválidos')
    },
    onSuccess: onSignedIn,
    onError: (err: Error) => setServerError(err.message),
  })

  return (
    <AuthCard
      title="Entrar para autorizar"
      description="Use a mesma conta que você usa no painel do Divercity Park."
    >
      <form onSubmit={handleSubmit((data) => mutate(data))}>
        <FieldGroup className="gap-4">
          <Field data-invalid={!!errors.identifier}>
            <FieldLabel className="leading-5" htmlFor="identifier">
              E-mail
            </FieldLabel>
            <Input
              id="identifier"
              type="email"
              autoComplete="email"
              disabled={isPending}
              aria-invalid={!!errors.identifier}
              {...register('identifier')}
            />
            <FieldError errors={[errors.identifier]} />
          </Field>
          <Field data-invalid={!!errors.password}>
            <FieldLabel className="leading-5" htmlFor="password">
              Senha
            </FieldLabel>
            <AuthPasswordInput
              id="password"
              autoComplete="current-password"
              disabled={isPending}
              aria-invalid={!!errors.password}
              {...register('password')}
            />
            <FieldError errors={[errors.password]} />
          </Field>
          {serverError && <p className="text-destructive text-center text-sm">{serverError}</p>}
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="animate-spin" />
                Entrando...
              </>
            ) : (
              'Entrar'
            )}
          </Button>
        </FieldGroup>
      </form>
    </AuthCard>
  )
}

export function ConsentScreen() {
  const authorizationId = useSearchParams().get('authorization_id')
  const queryClient = useQueryClient()

  const sessionQuery = useQuery({
    queryKey: ['oauth', 'session'],
    queryFn: async () => (await supabaseBrowser.auth.getSession()).data.session,
  })
  const token = sessionQuery.data?.access_token

  const eligibilityQuery = useQuery<Eligibility>({
    queryKey: ['oauth', 'eligibility', token],
    enabled: !!token,
    queryFn: () =>
      fetch('/api/oauth/eligibility', { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
  })
  const eligible = eligibilityQuery.data?.eligible === true

  const detailsQuery = useQuery({
    queryKey: ['oauth', 'details', authorizationId],
    enabled: !!authorizationId && eligible,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabaseBrowser.auth.oauth.getAuthorizationDetails(authorizationId!)
      if (error) throw new Error(error.message)
      return data
    },
  })

  const decision = useMutation({
    mutationFn: async (action: 'approve' | 'deny') => {
      const oauth = supabaseBrowser.auth.oauth
      const { data, error } =
        action === 'approve'
          ? await oauth.approveAuthorization(authorizationId!)
          : await oauth.denyAuthorization(authorizationId!)
      if (error) throw new Error(error.message)
      return data.redirect_url
    },
    onSuccess: (redirectUrl) => {
      window.location.href = redirectUrl
    },
  })

  const signOut = useMutation({
    mutationFn: () => supabaseBrowser.auth.signOut(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['oauth'] }),
  })

  if (!authorizationId) {
    return <AuthCard title="Pedido inválido" description="Esta página só abre a partir de um pedido de autorização." />
  }

  if (sessionQuery.isPending) {
    return (
      <AuthCard title="Carregando...">
        <Loader2 className="mx-auto animate-spin" />
      </AuthCard>
    )
  }

  if (!token) {
    return <LoginStep onSignedIn={() => queryClient.invalidateQueries({ queryKey: ['oauth'] })} />
  }

  if (eligibilityQuery.isPending) {
    return (
      <AuthCard title="Verificando conta...">
        <Loader2 className="mx-auto animate-spin" />
      </AuthCard>
    )
  }

  if (!eligible) {
    return (
      <AuthCard
        title="Conta sem permissão"
        description="Só administradores do painel podem conectar aplicativos ao Divercity Park."
      >
        <Button variant="outline" className="w-full" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
          Entrar com outra conta
        </Button>
      </AuthCard>
    )
  }

  if (detailsQuery.isPending) {
    return (
      <AuthCard title="Carregando pedido...">
        <Loader2 className="mx-auto animate-spin" />
      </AuthCard>
    )
  }

  if (detailsQuery.isError) {
    return <AuthCard title="Pedido inválido ou expirado" description={detailsQuery.error.message} />
  }

  const details = detailsQuery.data
  if ('redirect_url' in details) {
    return (
      <AuthCard title="Acesso já autorizado">
        <Button className="w-full" nativeButton={false} render={<a href={details.redirect_url} />}>
          Continuar
        </Button>
      </AuthCard>
    )
  }

  const returnHost = new URL(details.redirect_uri).host

  return (
    <AuthCard
      title={`Autorizar ${details.client.name}`}
      description={`Conectado como ${details.user.email}. Depois de autorizar, você volta para ${returnHost}.`}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 text-sm">
          <p className="font-medium">Este aplicativo poderá:</p>
          <ul className="text-muted-foreground list-disc space-y-1 pl-5">
            {CAPABILITIES.map((capability) => (
              <li key={capability}>{capability}</li>
            ))}
          </ul>
          <p className="text-muted-foreground text-xs">{RESTRICTIONS}</p>
        </div>

        {decision.isError && <p className="text-destructive text-sm">{decision.error.message}</p>}

        <div className="flex gap-3">
          <Button
            variant="outline"
            className="flex-1"
            disabled={decision.isPending}
            onClick={() => decision.mutate('deny')}
          >
            Cancelar
          </Button>
          <Button className="flex-1" disabled={decision.isPending} onClick={() => decision.mutate('approve')}>
            {decision.isPending ? <Loader2 className="animate-spin" /> : 'Autorizar'}
          </Button>
        </div>
      </div>
    </AuthCard>
  )
}
