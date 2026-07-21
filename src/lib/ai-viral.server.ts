// Generates viral YouTube metadata from a TikTok caption using NVIDIA NIM
// (https://build.nvidia.com) — an OpenAI-compatible API in front of open-source
// models. Using Z.ai's open-weight GLM-5.2 here.
export interface ViralMeta {
  title: string;
  description: string;
  tags: string[];
}

const NVIDIA_API_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_MODEL = "z-ai/glm-5.2"; // open-weight GLM model, served via NVIDIA NIM

export async function generateViralMetadata(input: {
  caption: string | null;
  author: string | null;
}): Promise<ViralMeta> {
  const key = process.env.NVIDIA_API_KEY;
  if (!key) throw new Error("NVIDIA_API_KEY missing. Get a free key at https://build.nvidia.com");

  const prompt = `You are a YouTube Shorts growth expert. Given this TikTok, craft metadata engineered to go VIRAL on YouTube Shorts.

TikTok caption: ${input.caption ?? "(none)"}
Creator: ${input.author ?? "unknown"}

Rules:
- Title: <= 90 chars, hook-first, curiosity gap, use emoji sparingly, include #shorts
- Description: 3-6 punchy lines with a strong hook, a call-to-action (Subscribe), then a wall of relevant hashtags
- Tags: 15-25 tightly relevant YouTube tags (short phrases, lowercase, no # prefix)

Return ONLY JSON: {"title": string, "description": string, "tags": string[]}`;

  const res = await fetch(NVIDIA_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: NVIDIA_MODEL,
      messages: [
        { role: "system", content: "You output ONLY valid JSON. No prose, no markdown fences." },
        { role: "user", content: prompt },
      ],
      temperature: 0.7,
      top_p: 0.9,
      max_tokens: 4096, // glm-5.2 is a reasoning model — give it room to think before the JSON
      seed: 42,
      response_format: { type: "json_object" },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    if (res.status === 429) throw new Error("AI rate limit — please retry in a moment.");
    if (res.status === 401) throw new Error("Invalid NVIDIA_API_KEY — check your key at build.nvidia.com.");
    throw new Error(`AI request failed [${res.status}]: ${body}`);
  }
  const json = await res.json();
  let text: string = json.choices?.[0]?.message?.content ?? "{}";
  // GLM-5.2 reasons before answering; strip any <think>...</think> block and
  // markdown fences some open-weight models still wrap output in.
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
  let parsed: ViralMeta;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("AI returned invalid JSON");
  }
  return {
    title: String(parsed.title ?? "").slice(0, 100),
    description: String(parsed.description ?? "").slice(0, 5000),
    tags: Array.isArray(parsed.tags) ? parsed.tags.map((t) => String(t)).slice(0, 30) : [],
  };
}
