'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { deleteClientAction } from '@/app/actions/delete-client'

export function DeleteClientButton({ clientId, clientName }: { clientId: string; clientName: string }) {
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    setLoading(true)
    // Si va bien, la acción redirige al listado desde el servidor (BUG-005)
    const result = await deleteClientAction(clientId)
    if (result?.error) {
      setError(result.error)
      setLoading(false)
      return
    }
  }

  if (confirming) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm text-white/60">¿Eliminar a {clientName}?</span>
        <button
          onClick={handleDelete}
          disabled={loading}
          className="text-sm font-medium text-white bg-red-500 hover:bg-red-600 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-60"
        >
          {loading ? 'Eliminando...' : 'Confirmar'}
        </button>
        <button
          onClick={() => setConfirming(false)}
          className="text-sm font-medium text-white/40 hover:text-white px-3 py-1.5 rounded-lg transition-colors"
        >
          Cancelar
        </button>
        {error && <p className="text-sm text-red-500">{error}</p>}
      </div>
    )
  }

  return (
    <button
      onClick={() => setConfirming(true)}
      className="flex items-center gap-1.5 text-sm font-medium text-red-500 hover:text-red-600 transition-colors"
    >
      <Trash2 className="h-4 w-4" />
      Eliminar cliente
    </button>
  )
}
