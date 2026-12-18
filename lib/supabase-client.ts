/**
 * @file supabase-client.ts
 * @description Initializes and exports the Supabase client for browser-side operations.
 * This client uses the anonymous key and respects Row Level Security (RLS)
 * policies configured in the Supabase database.  It holds the signed-in
 * session (email + password login) and is used for realtime updates.
 */

import { createClient } from "@supabase/supabase-js";

// Environment variables for Supabase connection
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** localStorage key for the session (fixed, so tests can seed a session). */
export const AUTH_STORAGE_KEY = "sahay-auth";

/**
 * The Supabase client instance used throughout the client-side application.
 * Respects RLS policies for secure data access.
 */
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        storageKey: AUTH_STORAGE_KEY,
        persistSession: true,
        autoRefreshToken: true,
    },
});
