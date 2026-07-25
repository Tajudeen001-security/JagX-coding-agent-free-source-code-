import type { SupabaseClient } from "@supabase/supabase-js";

// Accounts signing in with these emails always get Pro, regardless of payment status.
const PREMIUM_ALLOWLIST = new Set([
  "gbadamositajudeeneh@gmail.com",
  "gbadamositajudeenwan@gmail.com",
  "jagwazorld@gmail.com",
]);

export type Plan = "free" | "pro";

export const FREE_LIMITS = {
  generationsPerMonth: 5,
  postsPerMonth: 5,
};

export function monthKey(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function getPlan(
  supabase: SupabaseClient,
  userId: string,
  email: string | null | undefined,
): Promise<Plan> {
  if (email && PREMIUM_ALLOWLIST.has(email.toLowerCase())) return "pro";
  const { data } = await supabase
    .from("subscriptions")
    .select("plan, current_period_end")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return "free";
  if (data.plan !== "pro") return "free";
  if (data.current_period_end && new Date(data.current_period_end).getTime() < Date.now()) return "free";
  return "pro";
}

export async function getUsage(supabase: SupabaseClient, userId: string) {
  const key = monthKey();
  const { data } = await supabase
    .from("usage_counters")
    .select("generations_count, posts_count, bulk_imports_count")
    .eq("user_id", userId)
    .eq("month_key", key)
    .maybeSingle();
  return {
    generationsCount: data?.generations_count ?? 0,
    postsCount: data?.posts_count ?? 0,
    bulkImportsCount: data?.bulk_imports_count ?? 0,
  };
}

/** Throws if a free-plan user has hit their monthly cap for `field`. */
export async function assertUnderLimit(
  supabase: SupabaseClient,
  userId: string,
  plan: Plan,
  field: "generations" | "posts",
) {
  if (plan === "pro") return;
  const usage = await getUsage(supabase, userId);
  const limit = field === "generations" ? FREE_LIMITS.generationsPerMonth : FREE_LIMITS.postsPerMonth;
  const count = field === "generations" ? usage.generationsCount : usage.postsCount;
  if (count >= limit) {
    throw new Error(
      `UPGRADE_REQUIRED: Free plan limit reached (${limit} ${field}/month). Upgrade to Pro for unlimited ${field}.`,
    );
  }
}

export async function incrementUsage(
  supabase: SupabaseClient,
  userId: string,
  field: "generations" | "posts" | "bulk_imports",
) {
  const key = monthKey();
  const column = `${field}_count`;
  const { data: existing } = await supabase
    .from("usage_counters")
    .select(column)
    .eq("user_id", userId)
    .eq("month_key", key)
    .maybeSingle();
  const current = (existing as Record<string, number> | null)?.[column] ?? 0;
  await supabase
    .from("usage_counters")
    .upsert({ user_id: userId, month_key: key, [column]: current + 1 }, { onConflict: "user_id,month_key" });
}

// ---- Paystack ----
const PAYSTACK_API = "https://api.paystack.co";
export const PRO_PLAN_PRICE_NGN = 2500; // per month, adjust as you like

export async function initializePaystackTransaction(opts: { email: string; userId: string; origin: string }) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) throw new Error("PAYSTACK_SECRET_KEY missing. Create a Starter Business account at paystack.com.");
  const res = await fetch(`${PAYSTACK_API}/transaction/initialize`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: opts.email,
      amount: PRO_PLAN_PRICE_NGN * 100, // kobo
      currency: "NGN",
      callback_url: `${opts.origin}/dashboard?upgraded=1`,
      metadata: { user_id: opts.userId },
    }),
  });
  if (!res.ok) throw new Error(`Paystack init failed [${res.status}]: ${await res.text()}`);
  const json = await res.json();
  return json.data as { authorization_url: string; access_code: string; reference: string };
}

export async function verifyPaystackWebhookSignature(rawBody: string, signature: string | null): Promise<boolean> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret || !signature) return false;
  const cryptoMod = await import("node:crypto");
  const hash = cryptoMod.createHmac("sha512", secret).update(rawBody).digest("hex");
  return hash === signature;
}
