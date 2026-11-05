import { requireSupabase, supabase } from "./supabase";

const now = () => new Date().toISOString();
export const serverTimestamp = () => now();
export const increment = (by: number) => ({ __increment: by });
export const doc = (_db: any, ...parts: string[]) => ({ kind: "doc", parts });
export const collection = (_db: any, ...parts: string[]) => ({ kind: "collection", parts });
export const orderBy = (field: string, direction: "asc" | "desc" = "asc") => ({ type: "order", field, direction });
export const limit = (count: number) => ({ type: "limit", count });
export const query = (ref: any, ...constraints: any[]) => ({ ...ref, constraints });

function target(parts: string[]) {
  if (parts[0] === "plan_requests") return { table: "plan_requests", data: "request", id: parts[1], userId: null, conversationId: null };
  if (parts[0] === "settings") return { table: "app_settings", id: parts[1], userId: null, data: "settings", conversationId: null };
  if (parts[0] !== "users") throw new Error(`Unsupported data path: ${parts.join("/")}`);
  if (parts.length === 1) return { table: "profiles", data: "profile", id: null, userId: null, conversationId: null };
  const userId = parts[1];
  if (parts.length === 2) return { table: "profiles", id: userId, userId, data: "profile", conversationId: null };
  if (parts[2] === "conversations") {
    if (parts.length === 3) return { table: "conversations", userId, data: "conversation", id: null, conversationId: null };
    if (parts.length === 4) return { table: "conversations", id: parts[3], userId, data: "conversation", conversationId: null };
    if (parts[4] === "messages") {
      if (parts.length === 5) return { table: "messages", conversationId: parts[3], userId, data: "message", id: null };
      return { table: "messages", id: parts[5], conversationId: parts[3], userId, data: "message" };
    }
  }
  if (parts[2] === "usage") return { table: "daily_usage", id: parts[3], userId, data: "usage", conversationId: null };
  if (parts[2] === "planRequests") return { table: "plan_requests", id: parts[3], userId, data: "request", conversationId: null };
  throw new Error(`Unsupported data path: ${parts.join("/")}`);
}

const rowData = (row: any, t: any) => row?.data || {};

const toRow = (t: any, data: any) => {
  if (t.table === "app_settings") return { key: t.id, data };
  const row: any = { data };
  if (t.userId && t.table !== "profiles") row.user_id = t.userId;
  if (t.id && t.table !== "daily_usage") row.id = t.id;
  if (t.conversationId) row.conversation_id = t.conversationId;
  if (t.table === "daily_usage") row.day = t.id;
  return row;
};

const idOf = (row: any, t: any) => (t.table === "app_settings" ? row.key : t.table === "daily_usage" ? row.day : row.id);

function snapshot(row: any, t: any) {
  return {
    id: row ? idOf(row, t) : null,
    exists: () => Boolean(row),
    data: () => (row ? rowData(row, t) : undefined),
    ref: { parent: { parent: { id: row?.user_id } } },
  };
}

function unwrap(result: any) {
  if (result.error) throw result.error;
  return result.data;
}

function mergeData(oldData: any = {}, newData: any = {}) {
  const out = { ...oldData };
  for (const [key, val] of Object.entries(newData)) {
    out[key] = val && typeof val === "object" && "__increment" in val ? Number(oldData[key] || 0) + (val as any).__increment : val;
  }
  return out;
}

export async function getDoc(ref: any) {
  const t = target(ref.parts);
  const sb = requireSupabase();
  let req = sb.from(t.table).select("*").eq(t.table === "app_settings" ? "key" : t.table === "daily_usage" ? "day" : "id", t.id);
  if (t.userId && t.table !== "profiles") req = req.eq("user_id", t.userId);
  if (t.conversationId) req = req.eq("conversation_id", t.conversationId);
  const row = unwrap(await req.maybeSingle());
  return snapshot(row, t);
}

export async function getDocs(ref: any) {
  const t = target(ref.parts);
  const sb = requireSupabase();
  let req = sb.from(t.table).select("*");
  if (t.userId) req = req.eq(t.table === "profiles" ? "id" : "user_id", t.userId);
  if (t.conversationId) req = req.eq("conversation_id", t.conversationId);
  for (const c of ref.constraints || []) {
    if (c.type === "order") {
      req = req.order(c.field === "createdAt" ? "created_at" : c.field, { ascending: c.direction !== "desc" });
    } else if (c.type === "limit") {
      req = req.limit(c.count);
    }
  }
  const rows = unwrap(await req) || [];
  const docs = rows.map((row: any) => snapshot(row, t));
  return { docs, size: docs.length, empty: docs.length === 0 };
}

export async function addDoc(ref: any, payload: any) {
  const t = target(ref.parts);
  const sb = requireSupabase();
  const data = { createdAt: now(), ...payload };
  const row = toRow(t, data);
  const saved = unwrap(await sb.from(t.table).insert(row).select("*").single());
  return { id: idOf(saved, t) };
}

export async function setDoc(ref: any, payload: any, options: { merge?: boolean } = {}) {
  const t = target(ref.parts);
  const sb = requireSupabase();
  const old = await getDoc(ref);
  const oldData = options.merge ? old.data() || {} : {};
  const data = options.merge ? mergeData(oldData, payload) : payload;
  const row = toRow(t, { ...oldData, ...data, updatedAt: now() });
  const key = t.table === "app_settings" ? "key" : t.table === "daily_usage" ? "user_id,day" : "id";
  unwrap(await sb.from(t.table).upsert(row, { onConflict: key }));
}

export async function updateDoc(ref: any, payload: any) {
  return setDoc(ref, payload, { merge: true });
}

export async function deleteDoc(ref: any) {
  const t = target(ref.parts);
  const sb = requireSupabase();
  let req = sb.from(t.table).delete().eq(t.table === "app_settings" ? "key" : t.table === "daily_usage" ? "day" : "id", t.id);
  if (t.table === "profiles") {
    const { error } = await sb.rpc("delete_manshverse_user", { target_user: t.id });
    if (error) throw error;
    return;
  }
  if (t.userId && t.table !== "profiles") req = req.eq("user_id", t.userId);
  unwrap(await req);
}

export function onSnapshot(ref: any, next: (snap: any) => void, error: (err: any) => void = console.error) {
  let stopped = false;
  let refreshing = false;
  const refresh = async () => {
    if (stopped || refreshing) return;
    refreshing = true;
    try {
      if (ref.kind === "doc") {
        const snap = await getDoc(ref);
        next({ exists: snap.exists, data: snap.data, id: snap.id });
      } else {
        next(await getDocs(ref));
      }
    } catch (err) {
      error(err);
    } finally {
      refreshing = false;
    }
  };
  refresh();
  const timer = setInterval(refresh, 30000);
  const t = target(ref.parts);
  const channel = supabase?.channel(`watch-${Math.random()}`).on("postgres_changes", { event: "*", schema: "public", table: t.table }, refresh).subscribe();
  return () => {
    stopped = true;
    clearInterval(timer);
    if (channel) supabase.removeChannel(channel);
  };
}

export function collectionGroup(_db: any, group: string) {
  return { kind: "collection", parts: [group === "planRequests" ? "plan_requests" : group] };
}
