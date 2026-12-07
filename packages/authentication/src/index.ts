import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type {
  AssignedBatch,
  AssignedReceipt,
  Database,
  UserContext,
} from '@receipts/shared-types';

const contextSchema = z.object({
  user_id: z.uuid(),
  organization_id: z.uuid(),
  display_name: z.string().min(1),
  role: z.enum(['ADMIN', 'EMPLOYEE', 'ACCOUNTANT', 'SUPERVISOR', 'COLLECTOR']),
  permissions: z.array(
    z.enum([
      'progress.read',
      'finance.read',
      'assignment.manage',
      'accounts.manage',
      'documents.read',
      'assigned.read',
      'collection.edit',
      'assignment.delegate',
    ]),
  ),
});

export type AuthProblem =
  'credentials' | 'connection' | 'unauthorized' | 'service';
export class AuthenticationError extends Error {
  constructor(readonly problem: AuthProblem) {
    super(problem);
  }
}

export interface Authentication {
  restore(): Promise<UserContext | null>;
  signIn(email: string, password: string): Promise<UserContext>;
  signOut(): Promise<void>;
  assignedBatches(): Promise<AssignedBatch[]>;
  assignedReceipts(batch: string): Promise<AssignedReceipt[]>;
}

export function createAuthentication(
  url: string,
  publishableKey: string,
): Authentication {
  const origin = new URL(url).origin;
  const makeClient = () =>
    createClient<Database>(origin, publishableKey, {
      auth: {
        persistSession: false,
        detectSessionInUrl: false,
        autoRefreshToken: true,
      },
      global: {
        fetch: (input, init) => {
          const target = new URL(
            input instanceof Request ? input.url : String(input),
          );
          if (target.origin !== origin)
            return Promise.reject(new Error('Unexpected service origin'));
          const timeout = AbortSignal.timeout(10000);
          const signal = init?.signal
            ? AbortSignal.any([timeout, init.signal])
            : timeout;
          return fetch(input, { ...init, signal, redirect: 'error' });
        },
      },
    });
  let client = makeClient();

  async function restore(): Promise<UserContext | null> {
    const current = client;
    const { data, error } = await current.auth.getSession();
    if (error)
      throw new AuthenticationError(
        error.status ? 'unauthorized' : 'connection',
      );
    const session = data.session;
    if (!session || current !== client) return null;
    const { data: rawContext, error: contextError } = await current.rpc(
      'get_current_user_context',
    );
    if (current !== client) return null;
    if (contextError) {
      throw new AuthenticationError(
        contextError.code === '42501' || contextError.code === 'PGRST301'
          ? 'unauthorized'
          : contextError.code
            ? 'service'
            : 'connection',
      );
    }
    const decoded = contextSchema.safeParse(rawContext);
    if (!decoded.success || decoded.data.user_id !== session.user.id)
      throw new AuthenticationError('unauthorized');
    return decoded.data;
  }

  return {
    restore,
    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        const problem =
          error.code === 'invalid_credentials'
            ? 'credentials'
            : error.code === 'user_banned'
              ? 'unauthorized'
              : !error.status || error.status >= 500
                ? 'connection'
                : 'service';
        throw new AuthenticationError(problem);
      }
      const context = await restore();
      if (!context) throw new AuthenticationError('unauthorized');
      return context;
    },
    async signOut() {
      const previous = client;
      client = makeClient();
      await previous.auth.stopAutoRefresh();
      const { error } = await previous.auth.signOut({ scope: 'local' });
      if (error) throw new AuthenticationError('connection');
    },
    async assignedBatches() {
      const { data, error } = await client.rpc('get_assigned_batches', {});
      if (error)
        throw new AuthenticationError(
          error.code === '42501' ? 'unauthorized' : 'connection',
        );
      return data ?? [];
    },
    async assignedReceipts(batch) {
      const { data, error } = await client.rpc('get_assigned_receipts', {
        p_batch: batch,
      });
      if (error)
        throw new AuthenticationError(
          error.code === '42501' ? 'unauthorized' : 'connection',
        );
      return data ?? [];
    },
  };
}
