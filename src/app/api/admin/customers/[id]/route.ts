import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { CustomerSchema } from '@/lib/schemas/parties'
import { customerErrorResponse } from '@/lib/customer-errors'
import { requireRole } from '@/lib/authz'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const { id } = await params
  const customer = await prisma.customer.findUnique({ where: { id: Number(id) } })
  if (!customer) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(customer)
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const { id } = await params
  const body = await req.json()
  const parsed = CustomerSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }
  try {
    const customer = await prisma.customer.update({
      where: { id: Number(id) },
      data: { ...parsed.data, cpf: parsed.data.cpf || null },
    })
    return NextResponse.json(customer)
  } catch (err) {
    return customerErrorResponse(err)
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const { id } = await params
  await prisma.customer.delete({ where: { id: Number(id) } })
  return NextResponse.json({ success: true })
}
