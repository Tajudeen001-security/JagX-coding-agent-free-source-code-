// TikTok metadata + downloadable video URL via RapidAPI (tiktok-scraper7).
// Free tier friendly; if the user picked a different RapidAPI TikTok API, they can
// swap the host/path here.
const RAPIDAPI_HOST = "tiktok-scraper7.p.rapidapi.com";

export interface TikTokInfo {
  videoUrl: string;         // direct .mp4 (no watermark)
  thumbnail: string | null;
  author: string | null;
  caption: string | null;
}

export async function fetchTikTokInfo(url: string): Promise<TikTokInfo> {
  const key = process.env.RAPIDAPI_TIKTOK_KEY;
  if (!key) throw new Error("RAPIDAPI_TIKTOK_KEY not set");
  const endpoint = `https://${RAPIDAPI_HOST}/?url=${encodeURIComponent(url)}&hd=1`;
  const res = await fetch(endpoint, {
    headers: { "x-rapidapi-key": key, "x-rapidapi-host": RAPIDAPI_HOST },
  });
  if (!res.ok) throw new Error(`TikTok fetch failed [${res.status}]: ${await res.text()}`);
  const json = await res.json();
  const d = json?.data ?? json;
  const videoUrl: string | undefined = d?.hdplay || d?.play || d?.wmplay;
  if (!videoUrl) throw new Error("TikTok API did not return a video URL. Check your RapidAPI subscription.");
  return {
    videoUrl,
    thumbnail: d?.cover ?? d?.origin_cover ?? null,
    author: d?.author?.nickname ?? d?.author?.unique_id ?? null,
    caption: d?.title ?? null,
  };
}
