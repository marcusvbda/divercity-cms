'use client'

import Link from 'next/link'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PlusIcon, PencilIcon, TrashIcon } from 'lucide-react'
import { Button } from '@/components/admin/ui/button'
import { Badge } from '@/components/admin/ui/badge'
import { DataTable } from '@/components/admin/data-table'
import { toast } from 'sonner'
import type { ContractTemplate } from '@/types/parties'
import type { Column } from '@/components/admin/data-table'

function extractAllVars(body: string): string[] {
  const matches = body.match(/\{\{(\w+)\}\}/g) ?? []
  return [...new Set(matches.map(m => m.replace(/[{}]/g, '')))]
}

function isDefault(v: string) {
  return v.startsWith('cliente_') || v.startsWith('festa_')
}

const columns: Column<ContractTemplate>[] = [
  {
    key: 'name',
    header: 'Nome',
    sortable: true,
    render: r => (
      <div className="flex items-center gap-2">
        <span className="font-medium">{r.name}</span>
        {r.isDefault && <Badge>Padrão</Badge>}
      </div>
    ),
  },
  {
    key: 'variables',
    header: 'Variáveis',
    render: r => {
      const all = extractAllVars(r.body ?? '')
      if (all.length === 0) return <span className="text-muted-foreground text-xs">Nenhuma</span>
      return (
        <div className="flex flex-wrap gap-1">
          {all.map(v => (
            <Badge
              key={v}
              variant={isDefault(v) ? 'outline' : 'secondary'}
              className="font-mono text-xs"
            >
              {`{{${v}}}`}
            </Badge>
          ))}
        </div>
      )
    },
  },
]

export default function ContractTemplatesPage() {
  const queryClient = useQueryClient()

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`/api/admin/contract-templates/${id}`, { method: 'DELETE' })
      const json = await r.json().catch(() => null)
      if (!r.ok) throw new Error(json?.error)
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'contract-templates'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'parties'] })
      toast.success('Modelo removido')
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao remover modelo'),
  })

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Modelos de Contrato</h1>
          <p className="text-muted-foreground text-sm">Templates reutilizáveis com variáveis dinâmicas</p>
        </div>
        <Button nativeButton={false} render={<Link href="/admin/contract-templates/new" />}>
          <PlusIcon className="size-4" />
          Novo modelo
        </Button>
      </div>

      <DataTable<ContractTemplate>
        queryKey={['admin', 'contract-templates']}
        endpoint="/api/admin/contract-templates"
        columns={columns}
        filters={[{ key: 'search', placeholder: 'Buscar por nome...', type: 'search' }]}
        actions={template => (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" nativeButton={false} render={<Link href={`/admin/contract-templates/${template.id}`} />}>
              <PencilIcon className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (confirm('Remover este modelo? Festas canceladas vinculadas a ele também serão excluídas.')) {
                  deleteMutation.mutate(template.id)
                }
              }}
            >
              <TrashIcon className="size-4 text-destructive" />
            </Button>
          </div>
        )}
      />
    </div>
  )
}
