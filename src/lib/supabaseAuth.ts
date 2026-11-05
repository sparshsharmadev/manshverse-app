import { requireSupabase } from "./supabase";

const client = () => requireSupabase();
export const auth = {
  get currentUser() {
    return null; // dynamic via getSession or onAuthStateChanged
  }
};

export const oauthErrorMessage = (provider: string, error: any) => {
  const label = provider === "google" ? "Google" : "GitHub";
  const detail = `${error?.message || ""} ${error?.code || ""}`;
  if (error?.status === 0 || /fetch|network|offline/i.test(detail)) return "Couldn't reach the sign-in service. Check your connection and try again.";
  if (/provider.*(?:not enabled|disabled)|unsupported provider/i.test(detail)) return `${label} sign-in is not enabled in the Supabase Auth settings.`;
  if (/redirect.*(?:not allowed|allowlist|whitelist)/i.test(detail)) return `The ${label} sign-in return URL is not allowed in Supabase Auth settings.`;
  if (/redirect_uri_mismatch/i.test(detail)) return `The ${label} OAuth callback URL does not match its provider configuration.`;
  return `${label} sign-in couldn't be completed. Check the provider configuration and try again.`;
};

export const toCompatUser = (user: any) => {
  if (!user) return null;
  return {
    ...user,
    uid: user.id,
    displayName: user.user_metadata?.display_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "User",
    photoURL: user.user_metadata?.avatar_url || user.user_metadata?.picture || "",
    emailVerified: Boolean(user.email_confirmed_at),
    providerData: [{ providerId: user.app_metadata?.provider || "email" }],
  };
};

const withUser = async (result: any) => {
  if (result.error) throw result.error;
  return { ...result.data, user: toCompatUser(result.data.user) };
};

export const onAuthStateChanged = (unused: any, callback: (user: any) => void) => {
  const sb = client();
  sb.auth.getSession().then(({ data }) => callback(toCompatUser(data.session?.user)));
  const { data: { subscription } } = sb.auth.onAuthStateChange((_event, session) => {
    callback(toCompatUser(session?.user));
  });
  return () => subscription.unsubscribe();
};

export const createUserWithEmailAndPassword = async (_auth: any, email: string, password: string, metadata: any = {}) => {
  return withUser(await client().auth.signUp({
    email,
    password,
    options: { data: metadata }
  }));
};

export const signInWithEmailAndPassword = async (_auth: any, email: string, password: string) => {
  try {
    return await withUser(await client().auth.signInWithPassword({ email, password }));
  } catch (error: any) {
    if (error?.code === "email_not_confirmed") {
      error.code = "auth/email-not-verified";
      error.email = email;
    }
    throw error;
  }
};

export const signOut = async (_auth?: any) => {
  const { error } = await client().auth.signOut();
  if (error) throw error;
};

export const updateProfile = async (user: any, data: { displayName?: string; photoURL?: string }) => {
  const sb = client();
  const activeUser = user || (await sb.auth.getUser()).data.user;
  const attrs: any = {};
  const currentMeta = activeUser?.user_metadata || {};
  if (data.displayName !== undefined) {
    attrs.data = { ...currentMeta, display_name: data.displayName, full_name: data.displayName };
  }
  if (data.photoURL !== undefined) {
    attrs.data = { ...(attrs.data || currentMeta), avatar_url: data.photoURL };
  }
  const { error } = await sb.auth.updateUser(attrs);
  if (error) throw error;
};

export const sendEmailVerification = async (user: any) => {
  const { error } = await client().auth.resend({ type: "signup", email: user.email });
  if (error) throw error;
};

export const sendPasswordResetEmail = async (_auth: any, email: string) => {
  const { error } = await client().auth.resetPasswordForEmail(email);
  if (error) throw error;
};

export const updatePassword = async (_user: any, password: string) => {
  const { error } = await client().auth.updateUser({ password });
  if (error) throw error;
};

export const EmailAuthProvider = {
  credential: (email: string, password: string) => ({ email, password })
};

export const reauthenticateWithCredential = async (_user: any, credential: { email: string; password: string }) => {
  const { error } = await client().auth.signInWithPassword(credential);
  if (error) throw error;
};

export async function getApiAuthHeaders(): Promise<Record<string, string>> {
  const session = (await client().auth.getSession()).data.session;
  if (!session?.access_token) return {};
  return { Authorization: `Bearer ${session.access_token}` };
}
