import { metadataCorsOptionsRequestHandler, protectedResourceHandler } from 'mcp-handler'
import { SUPABASE_ISSUER } from '@/lib/mcp/auth'

const handler = protectedResourceHandler({ authServerUrls: [SUPABASE_ISSUER] })
const preflight = metadataCorsOptionsRequestHandler()

export { handler as GET, preflight as OPTIONS }
