import { createClient } from '@supabase/supabase-js'

// Cliente admin con SECRET_KEY — solo usar en Server Actions / Server Components
// NUNCA importar en Client Components
// Usa la clave nueva (sb_secret_…), como los scripts y los tests; la antigua
// service_role (JWT) queda de respaldo mientras siga configurada en Vercel.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  )
}
