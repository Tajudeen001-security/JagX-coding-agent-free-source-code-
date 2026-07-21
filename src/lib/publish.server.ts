// Server-only: performs the actual YouTube upload for a queued post.
import { ensureFreshToken, uploadVideoToYouTube } from "./youtube.server";

type Level = "info" | "warn" | "error";

async function log(
  admin: Awaited<ReturnType<typeof getAdmin>>,
  postId: string,
  userId: string,
  level: Level,
  step: string,
  message: string,
  details?: unknown,
) {
  try {
    await admin.from("post_logs").insert({
      post_id: postId,
      user_id: userId,
      level,
      step,
      message,
      details: (details ?? null) as never,
    });
  } catch (e) {
    console.error("post_logs insert failed", e);
  }
}

async function getAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function logPostEvent(
  postId: string,
  userId: string,
  level: Level,
  step: string,
  message: string,
  details?: unknown,
) {
  const admin = await getAdmin();
  await log(admin, postId, userId, level, step, message, details);
}

export async function publishPostInternal(postId: string) {
  const admin = await getAdmin();
  const { data: post, error } = await admin.from("posts").select("*").eq("id", postId).single();
  if (error || !post) throw new Error("post not found");
  const uid = post.user_id;

  await log(admin, postId, uid, "info", "publish.start", "Starting YouTube upload");

  const { data: acct, error: acctErr } = await admin
    .from("youtube_accounts")
    .select("*")
    .eq("user_id", uid)
    .single();
  if (acctErr || !acct) {
    const msg = "YouTube not connected. Connect your channel first.";
    await log(admin, postId, uid, "error", "publish.no_account", msg);
    await admin.from("posts").update({ status: "failed", error_message: msg }).eq("id", postId);
    return;
  }

  try {
    await log(admin, postId, uid, "info", "youtube.token", "Refreshing YouTube access token if needed");
    const accessToken = await ensureFreshToken(
      {
        access_token: acct.access_token,
        refresh_token: acct.refresh_token,
        token_expires_at: acct.token_expires_at,
      },
      async (t) => {
        await admin
          .from("youtube_accounts")
          .update({ access_token: t.access_token, token_expires_at: t.expires_at })
          .eq("user_id", uid);
      },
    );

    if (!post.video_download_url) throw new Error("Missing video download URL from TikTok");

    await log(admin, postId, uid, "info", "youtube.upload", "Uploading video to YouTube", {
      title: post.title,
      tagCount: (post.tags ?? []).length,
    });

    const { videoId } = await uploadVideoToYouTube({
      accessToken,
      videoUrl: post.video_download_url,
      title: post.title,
      description: post.description,
      tags: post.tags ?? [],
    });

    await admin
      .from("posts")
      .update({ status: "published", youtube_video_id: videoId, error_message: null })
      .eq("id", postId);
    await log(admin, postId, uid, "info", "publish.success", "Published successfully", {
      youtube_video_id: videoId,
      url: `https://youtu.be/${videoId}`,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await log(admin, postId, uid, "error", "publish.failed", msg);
    await admin.from("posts").update({ status: "failed", error_message: msg }).eq("id", postId);
  }
}
