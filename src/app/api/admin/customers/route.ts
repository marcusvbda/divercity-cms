import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { CustomerSchema } from '@/lib/schemas/parties'
import { customerErrorResponse } from '@/lib/customer-errors'
import { requireRole } from '@/lib/authz'

export async function GET(req: NextRequest) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const page = Number(req.nextUrl.searchParams.get('page') ?? '1')
  const perPage = Math.min(Number(req.nextUrl.searchParams.get('perPage') ?? '15'), 100)
  const search = req.nextUrl.searchParams.get('search') ?? ''
  const sort = req.nextUrl.searchParams.get('sort') ?? 'name'
  const dir = (req.nextUrl.searchParams.get('dir') ?? 'asc') as 'asc' | 'desc'

  const allowedSort: Record<string, boolean> = { name: true, cpf: true, createdAt: true }
  const orderBy = allowedSort[sort] ? { [sort]: dir } : { name: 'asc' as const }

  const where = search
    ? {
        OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { cpf: { contains: search, mode: 'insensitive' as const } },
        ],
      }
    : undefined

  const [data, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy,
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.customer.count({ where }),
  ])

  return NextResponse.json({
    data,
    pagination: { page, perPage, total, totalPages: Math.ceil(total / perPage) },
  })
}

export async function POST(req: NextRequest) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const body = await req.json()
  const parsed = CustomerSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }
  try {
    const customer = await prisma.customer.create({ data: { ...parsed.data, cpf: parsed.data.cpf || null } })
    return NextResponse.json(customer, { status: 201 })
  } catch (err) {
    return customerErrorResponse(err)
  }
}
