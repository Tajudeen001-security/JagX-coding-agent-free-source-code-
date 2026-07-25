import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getBillingStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getPlan, getUsage, FREE_LIMITS, PRO_PLAN_PRICE_NGN } = await import("./billing.server");
    const email = (context.claims as { email?: string }).email ?? null;
    const [plan, usage] = await Promise.all([
      getPlan(context.supabase, context.userId, email),
      getUsage(context.supabase, context.userId),
    ]);
    return { plan, usage, limits: FREE_LIMITS, priceNgn: PRO_PLAN_PRICE_NGN };
  });

export const createUpgradeCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = (context.claims as { email?: string }).email;
    if (!email) throw new Error("No email on account — cannot start checkout.");
    const { initializePaystackTransaction } = await import("./billing.server");
    const origin = new URL(getRequest().url).origin;
    const tx = await initializePaystackTransaction({ email, userId: context.userId, origin });
    return { authorizationUrl: tx.authorization_url };
  });
