import { createFileRoute } from "@tanstack/react-router";

// Called by pg_cron every minute. Picks scheduled posts whose time has come
// and dispatches them. Concurrency-safe via status update guard.
export const Route = createFileRoute("/api/public/hooks/process-scheduled")({
  server: {
    handlers: {
      POST: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: due, error } = await supabaseAdmin
          .from("posts")
          .select("id")
          .eq("status", "scheduled")
          .lte("scheduled_for", new Date().toISOString())
          .limit(10);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        const { publishPostInternal } = await import("@/lib/publish.server");
        const processed: string[] = [];
        for (const row of due ?? []) {
          const { data: claimed } = await supabaseAdmin
            .from("posts")
            .update({ status: "uploading" })
            .eq("id", row.id)
            .eq("status", "scheduled")
            .select("id")
            .maybeSingle();
          if (!claimed) continue;
          processed.push(row.id);
          // fire and forget; error handled inside
          publishPostInternal(row.id).catch((e) => console.error("publish", row.id, e));
        }
        return Response.json({ processed });
      },
    },
  },
});
