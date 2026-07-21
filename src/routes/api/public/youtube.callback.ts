import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/youtube/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state"); // user id
        const err = url.searchParams.get("error");
        if (err) return htmlPage(`YouTube connect failed: ${err}`, false);
        if (!code || !state) return htmlPage("Missing code or state.", false);
        try {
          const { exchangeCodeForTokens, fetchChannelInfo } = await import("@/lib/youtube.server");
          const tokens = await exchangeCodeForTokens(code, url.origin);
          if (!tokens.refresh_token) {
            return htmlPage(
              "Google did not return a refresh token. Revoke the app in your Google account (myaccount.google.com/permissions) then try connecting again.",
              false,
            );
          }
          const channel = await fetchChannelInfo(tokens.access_token);
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();
          const { error } = await supabaseAdmin.from("youtube_accounts").upsert(
            {
              user_id: state,
              access_token: tokens.access_token,
              refresh_token: tokens.refresh_token,
              token_expires_at: expiresAt,
              scope: tokens.scope,
              channel_id: channel?.id ?? null,
              channel_title: channel?.title ?? null,
              channel_thumbnail: channel?.thumbnail ?? null,
            },
            { onConflict: "user_id" },
          );
          if (error) return htmlPage(`Save failed: ${error.message}`, false);
          return htmlPage(`Connected to ${channel?.title ?? "your channel"}!`, true);
        } catch (e) {
          return htmlPage(e instanceof Error ? e.message : String(e), false);
        }
      },
    },
  },
});

function htmlPage(msg: string, ok: boolean) {
  const bg = ok ? "#0b1c11" : "#1c0b12";
  const color = ok ? "#7ee787" : "#ff7a90";
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><title>YouTube ${ok ? "Connected" : "Failed"}</title>
    <style>body{margin:0;font-family:Inter,system-ui;background:${bg};color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px}
    .card{max-width:480px;text-align:center}h1{color:${color};margin:0 0 12px;font-size:22px}p{color:#cbd5e1;margin:0 0 20px;line-height:1.5}
    a{display:inline-block;padding:10px 20px;border-radius:10px;background:#f43f5e;color:#fff;text-decoration:none;font-weight:600}</style></head>
    <body><div class="card"><h1>${ok ? "✓ YouTube connected" : "✗ Connect failed"}</h1><p>${msg}</p>
    <a href="/dashboard">Back to app</a></div>
    <script>setTimeout(()=>{window.location.href="/dashboard"},${ok ? 1200 : 4000})</script></body></html>`,
    { status: ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}
