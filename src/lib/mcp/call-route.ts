import { NextRequest } from 'next/server'

export type RouteHandler = (req: NextRequest, ctx: never) => Response | Promise<Response>

export type RouteCall = {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH'
  path: string
  query?: Record<string, string | number | undefined>
  body?: unknown
  params?: Record<string, string>
  omitKeys?: string[]
}

function omit(value: unknown, keys: string[]): unknown {
  if (Array.isArray(value)) return value.map((item) => omit(item, keys))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !keys.includes(key))
        .map(([key, item]) => [key, omit(item, keys)]),
    )
  }
  return value
}

export async function callRoute(handler: RouteHandler, call: RouteCall) {
  const url = new URL(call.path, 'http://mcp.internal')
  for (const [key, value] of Object.entries(call.query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  }

  const request = new NextRequest(url, {
    method: call.method,
    ...(call.body !== undefined && {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(call.body),
    }),
  })

  const response = await handler(request, { params: Promise.resolve(call.params ?? {}) } as never)
  const text = await response.text()

  let data: unknown = text
  try {
    data = JSON.parse(text)
  } catch {}

  return {
    ok: response.ok,
    status: response.status,
    data: call.omitKeys ? omit(data, call.omitKeys) : data,
  }
}
