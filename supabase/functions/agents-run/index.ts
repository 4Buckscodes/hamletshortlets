import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleAgentsRun } from './handler.ts';
import type { AgentDb } from '../_shared/agents/orchestrator.ts';

interface Runtime {
  env: { get(name: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
}

const runtime = (globalThis as unknown as { Deno?: Runtime }).Deno;

if (runtime) {
  runtime.serve(async (req: Request) => {
    const url = runtime.env.get('SUPABASE_URL');
    const serviceKey = runtime.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const db = url && serviceKey
      ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
      : null;
    return handleAgentsRun(req, {
      internalDispatchSecret: runtime.env.get('HAMLET_INTERNAL_DISPATCH_SECRET'),
      verifyVaultDispatchSecret: async (candidate: string) => {
        if (!db) return false;
        const { data, error } = await db.rpc('verify_hamlet_email_dispatch_secret', { candidate_secret: candidate });
        return !error && data === true;
      },
      db: db as unknown as AgentDb | null,
      llm: { apiKey: runtime.env.get('GROQ_API_KEY'), model: runtime.env.get('GROQ_MODEL') },
    });
  });
}
