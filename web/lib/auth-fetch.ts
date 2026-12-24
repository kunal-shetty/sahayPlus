/**
 * @file auth-fetch.ts
 * @description fetch() that sends the signed-in user's Supabase access token,
 * so API routes can tell who is calling.  Use it for every /api request.
 */

import { supabase } from "./supabase-client";

/** The current access token (refreshed by supabase-js when needed). */
export async function getAccessToken(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
}

/** fetch() with `Authorization: Bearer <token>` added when signed in. */
export async function authFetch(
    input: string,
    init: RequestInit = {},
): Promise<Response> {
    const token = await getAccessToken();
    const headers = new Headers(init.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(input, { ...init, headers });
}
