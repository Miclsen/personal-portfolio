import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const BUCKET = 'portfolio';
export const configured = Boolean(url && key);
export const supabase = configured
  ? createClient(url as string, key as string, { auth: { flowType: 'pkce' } })
  : null;

/** Public URL of a file stored in the portfolio bucket. */
export const fileUrl = (path: string): string => `${url}/storage/v1/object/public/${BUCKET}/${path}`;
