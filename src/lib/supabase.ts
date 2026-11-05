import { createClient } from "@supabase/supabase-js";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const SUPABASE_URL = "https://lugfhifmetszgshhyqcw.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_4mbBtnFscS5meRndgD3YFA_WL-SKSzk";
export const API_BASE_URL = "https://www.manshverse.site";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export function requireSupabase() {
  if (!supabase) throw new Error("Supabase is not initialized.");
  return supabase;
}

export const currentUser = async () => (await requireSupabase().auth.getUser()).data.user;
export const isAdmin = (user: any) => user?.app_metadata?.role === "admin";
