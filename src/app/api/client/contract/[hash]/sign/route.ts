import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { createSigningSession } from '@/lib/docusign'
import { renderContractBody } from '@/lib/contract-render'
import type { ContractVariableType } from '@/types/parties'
import { DIGITAL_SIGNATURE_ENABLED } from '@/lib/digital-signature'
import { buildContractValues, buildDefaultValues } from '@/lib/contract-defaults'

export async function POST(req: NextRequest, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params

  if (!DIGITAL_SIGNATURE_ENABLED) {
    return NextResponse.json({ error: 'Assinatura digital indisponível no momento' }, { status: 403 })
  }

  const contract = await prisma.contract.findUnique({
    where: { clientToken: hash },
    include: { party: { include: { customer: true, contractTemplate: true } } },
  })

  if (!contract || !contract.clientLinkOpen) {
    return NextResponse.json({ error: 'Contrato não encontrado' }, { status: 404 })
  }
  if (contract.status === 'signed') {
    return NextResponse.json({ error: 'Contrato já assinado' }, { status: 400 })
  }
  if (contract.status === 'cancelled' || contract.party.status === 'cancelled') {
    return NextResponse.json({ error: 'Esta reserva foi cancelada' }, { status: 400 })
  }
  const template = contract.party.contractTemplate
  if (!template) {
    return NextResponse.json({ error: 'Contrato ainda sem modelo definido' }, { status: 422 })
  }
  if (!contract.party.customer.email) {
    return NextResponse.json({ error: 'Cliente sem e-mail cadastrado' }, { status: 422 })
  }

  const { party } = contract
  const { customer } = party

  const defaultValues = buildDefaultValues(party as unknown as Parameters<typeof buildDefaultValues>[0], contract.value)
  const userValues = contract.fieldValues as Record<string, string>
  const mergedValues = { ...defaultValues, ...userValues, ...buildContractValues(contract) }

  const contractHtml = renderContractBody(
    contract.body,
    mergedValues,
    template.variableTypes as Record<string, ContractVariableType>,
    { highlightMissing: false },
  )

  const appUrl = process.env.NEXT_PUBLIC_APP_URL!
  const returnUrl = `${appUrl}/c/${hash}?ds_event=signing_complete`

  const { envelopeId, signingUrl } = await createSigningSession({
    signerName: customer.name,
    signerEmail: customer.email!,
    clientUserId: hash,
    contractHtml,
    contractTitle: template.name,
    returnUrl,
  })

  await prisma.contract.update({
    where: { id: contract.id },
    data: { docusignEnvelopeId: envelopeId, status: 'in_review' },
  })

  return NextResponse.json({ url: signingUrl })
}
