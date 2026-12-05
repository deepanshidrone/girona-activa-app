'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { setLeadStatusAction } from '@/app/actions/leads'
import { LEAD_STATUSES, leadStatusInfo } from '@/lib/leads/status'

// Estado comercial (docs/spec-crm.md §17): se guarda al cambiarlo. Se usa en el
// detalle (con etiqueta y quién lo cambió) y en cada fila del listado (compacto).
export function StatusSelect({ leadId, status, footer = null, compact = false, leadName }: {
  leadId: string
  status: string
  footer?: string | null
  compact?: boolean
  leadName?: string
}) {
  const router = useRouter()
  const [value, setValue] = useState(status)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const id = `lead-status-${leadId}`

  async function change(next: string) {
    const prev = value
    setValue(next)
    setSaving(true)
    setError(null)
    const r = await setLeadStatusAction(leadId, next)
    setSaving(false)
    if (!r.ok) { setValue(prev); return setError(r.error) }
    router.refresh()
  }

  const info = leadStatusInfo(value)
  const select = (
    <select id={id} value={value} disabled={saving} onChange={e => change(e.target.value)}
      aria-label={compact ? `Estado de ${leadName ?? 'este lead'}` : undefined}
      className={compact
        ? `max-w-full rounded-full border border-white/10 text-[11px] font-semibold pl-2 pr-1 py-0.5 cursor-pointer focus:outline-none focus:border-[var(--brand)]/60 disabled:opacity-60 ${info.cls}`
        : `rounded-lg border border-white/10 text-sm font-semibold px-3 py-2 focus:outline-none focus:border-[var(--brand)]/60 disabled:opacity-60 bg-[#111111] ${info.cls}`}>
      {LEAD_STATUSES.map(s => <option key={s.key} value={s.key} className="bg-[#1C1C1C] text-white">{s.label}</option>)}
    </select>
  )

  if (compact) {
    return (
      <div className="flex flex-col gap-0.5 items-start">
        {select}
        {error && <span className="text-[11px] text-red-400">{error}</span>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-white/40">Estado</label>
      {select}
      {error ? <span className="text-xs text-red-400">{error}</span> : footer && <span className="text-xs text-white/35">{footer}</span>}
    </div>
  )
}
