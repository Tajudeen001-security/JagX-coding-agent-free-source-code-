// YouTube OAuth + Data API v3 helpers. Server-only.
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const OAUTH_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const YT_UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos";
const YT_API_URL = "https://www.googleapis.com/youtube/v3";

export const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
].join(" ");

export function getRedirectUri(origin: string) {
  return `${origin}/api/public/youtube/callback`;
}

export function buildAuthUrl(origin: string, state: string) {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  if (!clientId) throw new Error("GOOGLE_OAUTH_CLIENT_ID not set");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(origin),
    response_type: "code",
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    scope: YOUTUBE_SCOPES,
    state,
  });
  return `${OAUTH_AUTH_URL}?${params}`;
}

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  token_type: string;
}

export async function exchangeCodeForTokens(code: string, origin: string): Promise<TokenResponse> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID!;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET!;
  const res = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: getRedirectUri(origin),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`Token exchange failed [${res.status}]: ${await res.text()}`);
  return res.json();
}

export async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID!;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET!;
  const res = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Refresh failed [${res.status}]: ${await res.text()}`);
  return res.json();
}

export async function fetchChannelInfo(accessToken: string) {
  const res = await fetch(`${YT_API_URL}/channels?part=snippet&mine=true`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Channel fetch failed [${res.status}]: ${await res.text()}`);
  const data = await res.json();
  const ch = data.items?.[0];
  if (!ch) return null;
  return {
    id: ch.id as string,
    title: ch.snippet?.title as string,
    thumbnail: (ch.snippet?.thumbnails?.default?.url ?? null) as string | null,
  };
}

export interface ChannelStats {
  subscriberCount: number | null;
  subscriberCountHidden: boolean;
  viewCount: number;
  videoCount: number;
}

export async function fetchChannelStats(accessToken: string): Promise<ChannelStats | null> {
  const res = await fetch(`${YT_API_URL}/channels?part=statistics&mine=true`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Channel stats fetch failed [${res.status}]: ${await res.text()}`);
  const data = await res.json();
  const stats = data.items?.[0]?.statistics;
  if (!stats) return null;
  return {
    subscriberCount: stats.hiddenSubscriberCount ? null : Number(stats.subscriberCount ?? 0),
    subscriberCountHidden: Boolean(stats.hiddenSubscriberCount),
    viewCount: Number(stats.viewCount ?? 0),
    videoCount: Number(stats.videoCount ?? 0),
  };
}

export interface RecentVideo {
  videoId: string;
  title: string;
  thumbnail: string | null;
  publishedAt: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
}

export async function fetchRecentVideoStats(accessToken: string, max = 6): Promise<RecentVideo[]> {
  // 1) Find the channel's "uploads" playlist.
  const chRes = await fetch(`${YT_API_URL}/channels?part=contentDetails&mine=true`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!chRes.ok) throw new Error(`Channel lookup failed [${chRes.status}]: ${await chRes.text()}`);
  const chData = await chRes.json();
  const uploadsId: string | undefined = chData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsId) return [];

  // 2) List the most recent uploaded video IDs.
  const plRes = await fetch(
    `${YT_API_URL}/playlistItems?part=snippet&playlistId=${uploadsId}&maxResults=${max}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!plRes.ok) throw new Error(`Playlist fetch failed [${plRes.status}]: ${await plRes.text()}`);
  const plData = await plRes.json();
  const items: Array<{ snippet: { title: string; publishedAt: string; thumbnails?: Record<string, { url: string }>; resourceId: { videoId: string } } }> = plData.items ?? [];
  const videoIds = items.map((i) => i.snippet.resourceId.videoId).filter(Boolean);
  if (videoIds.length === 0) return [];

  // 3) Pull view/like/comment counts for those videos in one call.
  const statsRes = await fetch(`${YT_API_URL}/videos?part=statistics&id=${videoIds.join(",")}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!statsRes.ok) throw new Error(`Video stats fetch failed [${statsRes.status}]: ${await statsRes.text()}`);
  const statsData = await statsRes.json();
  const statsById = new Map<string, { viewCount?: string; likeCount?: string; commentCount?: string }>(
    (statsData.items ?? []).map((v: { id: string; statistics: { viewCount?: string; likeCount?: string; commentCount?: string } }) => [v.id, v.statistics]),
  );

  return items.map((i) => {
    const id = i.snippet.resourceId.videoId;
    const s = statsById.get(id) ?? {};
    return {
      videoId: id,
      title: i.snippet.title,
      thumbnail: i.snippet.thumbnails?.medium?.url ?? i.snippet.thumbnails?.default?.url ?? null,
      publishedAt: i.snippet.publishedAt,
      viewCount: Number(s.viewCount ?? 0),
      likeCount: Number(s.likeCount ?? 0),
      commentCount: Number(s.commentCount ?? 0),
    };
  });
}

export interface BestTimeSlot {
  dayOfWeek: string; // "Mon".."Sun"
  hourUtc: number;
  avgViews: number;
  sampleSize: number;
}

/** Groups recent videos by publish day-of-week + hour (UTC) and ranks by average views. */
export function computeBestPostingTimes(videos: RecentVideo[]): BestTimeSlot[] {
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const buckets = new Map<string, { total: number; count: number; day: string; hour: number }>();
  for (const v of videos) {
    const d = new Date(v.publishedAt);
    const key = `${d.getUTCDay()}-${d.getUTCHours()}`;
    const b = buckets.get(key) ?? { total: 0, count: 0, day: DAYS[d.getUTCDay()], hour: d.getUTCHours() };
    b.total += v.viewCount;
    b.count += 1;
    buckets.set(key, b);
  }
  return [...buckets.values()]
    .map((b) => ({ dayOfWeek: b.day, hourUtc: b.hour, avgViews: Math.round(b.total / b.count), sampleSize: b.count }))
    .sort((a, b) => b.avgViews - a.avgViews)
    .slice(0, 3);
}

export async function ensureFreshToken(row: {
  access_token: string;
  refresh_token: string;
  token_expires_at: string;
}, saveUpdated: (t: { access_token: string; expires_at: string }) => Promise<void>) {
  const expiresAt = new Date(row.token_expires_at).getTime();
  if (Date.now() < expiresAt - 60_000) return row.access_token;
  const t = await refreshAccessToken(row.refresh_token);
  const newExpiry = new Date(Date.now() + t.expires_in * 1000).toISOString();
  await saveUpdated({ access_token: t.access_token, expires_at: newExpiry });
  return t.access_token;
}

export async function uploadVideoToYouTube(opts: {
  accessToken: string;
  videoUrl: string;
  title: string;
  description: string;
  tags: string[];
}): Promise<{ videoId: string }> {
  // Download video from source
  const dl = await fetch(opts.videoUrl);
  if (!dl.ok) throw new Error(`Video download failed [${dl.status}]`);
  const videoBytes = new Uint8Array(await dl.arrayBuffer());

  const metadata = {
    snippet: {
      title: opts.title.slice(0, 100),
      description: opts.description.slice(0, 5000),
      tags: opts.tags.slice(0, 30),
      categoryId: "22", // People & Blogs
    },
    status: { privacyStatus: "public", selfDeclaredMadeForKids: false },
  };

  // Multipart related upload
  const boundary = `----YTBoundary${crypto.randomUUID()}`;
  const enc = new TextEncoder();
  const partHeader = enc.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify(metadata) +
    `\r\n--${boundary}\r\nContent-Type: video/mp4\r\n\r\n`,
  );
  const partFooter = enc.encode(`\r\n--${boundary}--\r\n`);
  const body = new Uint8Array(partHeader.length + videoBytes.length + partFooter.length);
  body.set(partHeader, 0);
  body.set(videoBytes, partHeader.length);
  body.set(partFooter, partHeader.length + videoBytes.length);

  const res = await fetch(`${YT_UPLOAD_URL}?uploadType=multipart&part=snippet,status`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${opts.accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!res.ok) throw new Error(`YouTube upload failed [${res.status}]: ${await res.text()}`);
  const json = await res.json();
  return { videoId: json.id as string };
}
