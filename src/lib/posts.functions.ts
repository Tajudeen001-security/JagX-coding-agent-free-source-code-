import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const getYouTubeConnectUrl = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { buildAuthUrl } = await import("./youtube.server");
    const origin = new URL(getRequest().url).origin;
    return { url: buildAuthUrl(origin, context.userId) };
  });

const TikTokUrlSchema = z.string().url().refine((u) => /tiktok\.com/i.test(u), "Not a TikTok URL");

export const generateMetadata = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ tiktokUrl: TikTokUrlSchema }).parse(input))
  .handler(async ({ data }) => {
    const { fetchTikTokInfo } = await import("./tiktok.server");
    const { generateViralMetadata } = await import("./ai-viral.server");
    try {
      const info = await fetchTikTokInfo(data.tiktokUrl);
      const meta = await generateViralMetadata({ caption: info.caption, author: info.author });
      return { info, meta };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new Error(`Failed to process TikTok link: ${msg}`);
    }
  });

export const createPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        tiktokUrl: TikTokUrlSchema,
        title: z.string().min(1).max(100),
        description: z.string().min(1).max(5000),
        tags: z.array(z.string()).max(30),
        tiktokInfo: z.object({
          videoUrl: z.string().url(),
          thumbnail: z.string().nullable(),
          author: z.string().nullable(),
          caption: z.string().nullable(),
        }),
        scheduledFor: z.string().datetime().nullable(),
        publishNow: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const status = data.publishNow ? "uploading" : data.scheduledFor ? "scheduled" : "draft";
    const { data: post, error } = await context.supabase
      .from("posts")
      .insert({
        user_id: context.userId,
        tiktok_url: data.tiktokUrl,
        tiktok_thumbnail: data.tiktokInfo.thumbnail,
        tiktok_author: data.tiktokInfo.author,
        tiktok_caption: data.tiktokInfo.caption,
        video_download_url: data.tiktokInfo.videoUrl,
        title: data.title,
        description: data.description,
        tags: data.tags,
        status,
        scheduled_for: data.scheduledFor,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    // Log creation event
    const { logPostEvent } = await import("./publish.server");
    await logPostEvent(post.id, context.userId, "info", "create", "Post created", {
      status,
      scheduledFor: data.scheduledFor,
    });
    if (data.publishNow) {
      const { publishPostInternal } = await import("./publish.server");
      publishPostInternal(post.id).catch((e) => console.error("publish failed", e));
    }
    return post;
  });

export const listPostLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ postId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: logs, error } = await context.supabase
      .from("post_logs")
      .select("*")
      .eq("post_id", data.postId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return logs ?? [];
  });

export const getPost = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: post, error } = await context.supabase
      .from("posts")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return post;
  });

export const listPosts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("posts")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const deletePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("posts").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const publishPostNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("posts")
      .update({ status: "uploading", scheduled_for: null, error_message: null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    const { publishPostInternal } = await import("./publish.server");
    publishPostInternal(data.id).catch((e) => console.error("publish failed", e));
    return { ok: true };
  });

export const getYouTubeAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("youtube_accounts")
      .select("channel_id, channel_title, channel_thumbnail, created_at")
      .maybeSingle();
    return data;
  });

export const getYouTubeStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: row } = await context.supabase
      .from("youtube_accounts")
      .select("access_token, refresh_token, token_expires_at")
      .maybeSingle();
    if (!row) return null;
    const { ensureFreshToken, fetchChannelStats, fetchRecentVideoStats } = await import("./youtube.server");
    const accessToken = await ensureFreshToken(row, async (t) => {
      await context.supabase
        .from("youtube_accounts")
        .update({ access_token: t.access_token, token_expires_at: t.expires_at })
        .eq("user_id", context.userId);
    });
    const [channel, recentVideos] = await Promise.all([
      fetchChannelStats(accessToken),
      fetchRecentVideoStats(accessToken, 6),
    ]);
    return { channel, recentVideos };
  });

export const disconnectYouTube = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase.from("youtube_accounts").delete().eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
