import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/paystack/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        const { verifyPaystackWebhookSignature } = await import("@/lib/billing.server");
        const signature = request.headers.get("x-paystack-signature");
        const valid = await verifyPaystackWebhookSignature(rawBody, signature);
        if (!valid) return new Response("Invalid signature", { status: 401 });

        const event = JSON.parse(rawBody);
        if (event.event === "charge.success") {
          const userId: string | undefined = event.data?.metadata?.user_id;
          const customerCode: string | undefined = event.data?.customer?.customer_code;
          const authCode: string | undefined = event.data?.authorization?.authorization_code;
          if (userId) {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const periodEnd = new Date();
            periodEnd.setUTCDate(periodEnd.getUTCDate() + 30);
            await supabaseAdmin.from("subscriptions").upsert(
              {
                user_id: userId,
                plan: "pro",
                paystack_customer_code: customerCode ?? null,
                paystack_authorization_code: authCode ?? null,
                current_period_end: periodEnd.toISOString(),
                updated_at: new Date().toISOString(),
              },
              { onConflict: "user_id" },
            );
          }
        }
        return new Response("ok", { status: 200 });
      },
    },
  },
});
