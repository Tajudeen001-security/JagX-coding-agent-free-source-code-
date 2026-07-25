import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Loader2, LogOut, Youtube, Sparkles, Trash2, Send, Calendar as CalIcon, X, Play, ExternalLink,
  Users, Eye, Film, ThumbsUp, MessageCircle, Crown, Lock, Code2, ChevronDown, Clock, ListPlus,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  createPost, deletePost, disconnectYouTube, generateMetadata, getYouTubeConnectUrl,
  getYouTubeAccount, getYouTubeStats, listPosts, publishPostNow, bulkGenerateMetadata,
} from "@/lib/posts.functions";
import { getBillingStatus, createUpgradeCheckout } from "@/lib/billing.functions";

function formatCompact(n: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export const Route = createFileRoute("/_authenticated/dashboard")({ component: Dashboard });

type Meta = { title: string; description: string; tags: string[] };
type TikTokInfo = { videoUrl: string; thumbnail: string | null; author: string | null; caption: string | null };

function Dashboard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = Route.useRouteContext().user;

  const getYT = useServerFn(getYouTubeAccount);
  const getStatsFn = useServerFn(getYouTubeStats);
  const listFn = useServerFn(listPosts);
  const genFn = useServerFn(generateMetadata);
  const createFn = useServerFn(createPost);
  const delFn = useServerFn(deletePost);
  const publishFn = useServerFn(publishPostNow);
  const disconnFn = useServerFn(disconnectYouTube);
  const connectUrlFn = useServerFn(getYouTubeConnectUrl);
  const billingFn = useServerFn(getBillingStatus);
  const upgradeFn = useServerFn(createUpgradeCheckout);
  const bulkFn = useServerFn(bulkGenerateMetadata);

  const billingQuery = useQuery({ queryKey: ["billing"], queryFn: () => billingFn() });
  const upgradeMut = useMutation({
    mutationFn: () => upgradeFn(),
    onSuccess: (res) => { window.location.href = res.authorizationUrl; },
    onError: (e: Error) => toast.error(e.message),
  });

  const [showRaw, setShowRaw] = useState(false);
  const [rawOutput, setRawOutput] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const bulkMut = useMutation({
    mutationFn: (urls: string[]) => bulkFn({ data: { tiktokUrls: urls } }),
    onSuccess: (res) => {
      const ok = res.results.filter((r) => r.ok).length;
      const fail = res.results.length - ok;
      toast.success(`Generated ${ok} draft${ok === 1 ? "" : "s"}${fail ? `, ${fail} failed` : ""}`);
      setBulkOpen(false);
      setBulkText("");
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const ytQuery = useQuery({ queryKey: ["yt"], queryFn: () => getYT() });
  const statsQuery = useQuery({
    queryKey: ["yt-stats"],
    queryFn: () => getStatsFn(),
    enabled: !!ytQuery.data,
    refetchInterval: 60_000,
  });
  const postsQuery = useQuery({ queryKey: ["posts"], queryFn: () => listFn(), refetchInterval: 5000 });

  const [tiktokUrl, setTiktokUrl] = useState("");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [tiktokInfo, setTiktokInfo] = useState<TikTokInfo | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [schedule, setSchedule] = useState("");

  const generateMut = useMutation({
    mutationFn: (url: string) => genFn({ data: { tiktokUrl: url } }),
    onSuccess: (res) => {
      setMeta(res.meta);
      setTiktokInfo(res.info);
      setRawOutput(res.raw);
      setShowRaw(false);
      setDialogOpen(true);
      qc.invalidateQueries({ queryKey: ["billing"] });
    },
    onError: (e: Error) => {
      if (e.message.startsWith("UPGRADE_REQUIRED")) {
        toast.error("Free plan limit reached this month — upgrade to Pro for unlimited generations.");
      } else {
        toast.error(e.message);
      }
    },
  });

  const createMut = useMutation({
    mutationFn: (args: { publishNow: boolean; scheduledFor: string | null }) => {
      if (!meta || !tiktokInfo) throw new Error("no meta");
      return createFn({
        data: {
          tiktokUrl,
          title: meta.title,
          description: meta.description,
          tags: meta.tags,
          tiktokInfo,
          scheduledFor: args.scheduledFor,
          publishNow: args.publishNow,
        },
      });
    },
    onSuccess: () => {
      toast.success("Queued!");
      setDialogOpen(false);
      setTiktokUrl(""); setMeta(null); setTiktokInfo(null); setSchedule("");
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["billing"] });
    },
    onError: (e: Error) => {
      if (e.message.startsWith("UPGRADE_REQUIRED")) {
        toast.error("Free plan limit reached this month — upgrade to Pro for unlimited posts.");
      } else {
        toast.error(e.message);
      }
    },
  });

  const delMut = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["posts"] }),
  });
  const publishMut = useMutation({
    mutationFn: (id: string) => publishFn({ data: { id } }),
    onSuccess: () => { toast.success("Publishing…"); qc.invalidateQueries({ queryKey: ["posts"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const disconnMut = useMutation({
    mutationFn: () => disconnFn(),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["yt"] }); toast.success("Disconnected"); },
  });

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  }

  async function connectYouTube() {
    try {
      const { url } = await connectUrlFn();
      window.location.href = url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to start OAuth");
    }
  }

  const yt = ytQuery.data;
  const posts = postsQuery.data ?? [];
  const billing = billingQuery.data;
  const isPro = billing?.plan === "pro";

  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2 font-display font-bold">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">J</span>
            JagX Posters
          </div>
          <div className="flex items-center gap-3">
            {billing && (
              isPro ? (
                <Badge className="gap-1 bg-primary/20 text-primary hover:bg-primary/20"><Crown className="h-3 w-3" />Pro</Badge>
              ) : (
                <Badge variant="secondary">Free</Badge>
              )
            )}
            <span className="hidden text-xs text-muted-foreground sm:inline">{user.email}</span>
            <Button variant="ghost" size="sm" onClick={signOut}><LogOut className="h-4 w-4" /></Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {/* YouTube status */}
        <section className="panel mb-8 flex flex-wrap items-center gap-4 p-5">
          <Youtube className="h-8 w-8 text-primary" />
          <div className="flex-1 min-w-[200px]">
            {yt ? (
              <>
                <div className="font-semibold">Connected: {yt.channel_title}</div>
                <div className="text-xs text-muted-foreground">Uploads will publish to this channel.</div>
              </>
            ) : (
              <>
                <div className="font-semibold">YouTube not connected</div>
                <div className="text-xs text-muted-foreground">Connect your channel to enable uploads.</div>
              </>
            )}
          </div>
          {yt ? (
            <Button variant="outline" size="sm" onClick={() => disconnMut.mutate()}>Disconnect</Button>
          ) : (
            <Button onClick={connectYouTube} className="glow"><Youtube className="mr-2 h-4 w-4" />Connect YouTube</Button>
          )}
        </section>

        {/* Premium / billing */}
        {billing && !isPro && (
          <section className="panel mb-8 overflow-hidden border-primary/30 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-lg font-bold"><Crown className="h-5 w-5 text-primary" />Go Pro — ₦{billing.priceNgn.toLocaleString()}/month</div>
                <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                  <li>• Unlimited generations & posts (no monthly cap)</li>
                  <li>• Richer AI metadata: more tags, longer descriptions</li>
                  <li>• Bulk TikTok import — paste up to 10 links at once</li>
                  <li>• Deeper analytics: best time to post, 20-video breakdown</li>
                </ul>
              </div>
              <Button onClick={() => upgradeMut.mutate()} disabled={upgradeMut.isPending} className="glow shrink-0">
                {upgradeMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Crown className="mr-2 h-4 w-4" />}
                Upgrade with Paystack
              </Button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                  <span>Generations this month</span>
                  <span>{billing.usage.generationsCount}/{billing.limits.generationsPerMonth}</span>
                </div>
                <Progress value={(billing.usage.generationsCount / billing.limits.generationsPerMonth) * 100} />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                  <span>Posts this month</span>
                  <span>{billing.usage.postsCount}/{billing.limits.postsPerMonth}</span>
                </div>
                <Progress value={(billing.usage.postsCount / billing.limits.postsPerMonth) * 100} />
              </div>
            </div>
          </section>
        )}

        {/* Channel analytics */}
        {yt && (
          <section className="mb-8">
            <h2 className="mb-4 text-xl font-bold">Channel analytics</h2>
            {statsQuery.isLoading ? (
              <div className="text-sm text-muted-foreground">Loading analytics…</div>
            ) : statsQuery.isError ? (
              <div className="panel p-4 text-sm text-destructive">
                Couldn't load analytics: {(statsQuery.error as Error).message}
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <StatCard
                    icon={Users}
                    label="Subscribers"
                    value={
                      statsQuery.data?.channel?.subscriberCountHidden
                        ? "Hidden"
                        : statsQuery.data?.channel
                          ? formatCompact(statsQuery.data.channel.subscriberCount ?? 0)
                          : "—"
                    }
                  />
                  <StatCard icon={Eye} label="Total views" value={statsQuery.data?.channel ? formatCompact(statsQuery.data.channel.viewCount) : "—"} />
                  <StatCard icon={Film} label="Videos" value={statsQuery.data?.channel ? formatCompact(statsQuery.data.channel.videoCount) : "—"} />
                </div>
                {statsQuery.data?.recentVideos && statsQuery.data.recentVideos.length > 0 && (
                  <div className="panel mt-4 divide-y divide-border">
                    {statsQuery.data.recentVideos.map((v) => (
                      <a
                        key={v.videoId}
                        href={`https://youtu.be/${v.videoId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-3 p-3 hover:bg-accent/50"
                      >
                        {v.thumbnail && <img src={v.thumbnail} alt="" className="h-12 w-20 rounded object-cover" />}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{v.title}</div>
                          <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" />{formatCompact(v.viewCount)}</span>
                            <span className="inline-flex items-center gap-1"><ThumbsUp className="h-3 w-3" />{formatCompact(v.likeCount)}</span>
                            <span className="inline-flex items-center gap-1"><MessageCircle className="h-3 w-3" />{formatCompact(v.commentCount)}</span>
                          </div>
                        </div>
                      </a>
                    ))}
                  </div>
                )}

                {isPro ? (
                  statsQuery.data?.bestTimes && statsQuery.data.bestTimes.length > 0 && (
                    <div className="panel mt-4 p-4">
                      <div className="mb-2 flex items-center gap-2 font-semibold"><Clock className="h-4 w-4 text-primary" />Best times to post</div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {statsQuery.data.bestTimes.map((t, i) => (
                          <div key={i} className="rounded-md bg-accent/50 p-3 text-center">
                            <div className="text-sm font-bold">{t.dayOfWeek} {t.hourUtc}:00 UTC</div>
                            <div className="text-xs text-muted-foreground">avg {formatCompact(t.avgViews)} views ({t.sampleSize} video{t.sampleSize === 1 ? "" : "s"})</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                ) : (
                  <div className="panel mt-4 flex items-center justify-between gap-4 border-dashed p-4">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Lock className="h-4 w-4" />"Best time to post" analysis is a Pro feature.
                    </div>
                    <Button size="sm" variant="outline" onClick={() => upgradeMut.mutate()}>Upgrade</Button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Submit form */}
        <section className="panel mb-8 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">New post</h2>
              <p className="mt-1 text-sm text-muted-foreground">Paste a TikTok URL — we'll fetch the video and generate viral metadata.</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { if (!isPro) { upgradeMut.mutate(); return; } setBulkOpen((o) => !o); }}
            >
              {isPro ? <ListPlus className="mr-2 h-4 w-4" /> : <Lock className="mr-2 h-4 w-4" />}
              Bulk import{!isPro && " (Pro)"}
            </Button>
          </div>
          {bulkOpen && isPro && (
            <div className="mt-4 rounded-md border border-dashed border-border p-4">
              <Label>Paste up to 10 TikTok URLs, one per line</Label>
              <Textarea
                rows={4}
                className="mt-2"
                placeholder={"https://www.tiktok.com/@user/video/...\nhttps://vt.tiktok.com/..."}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
              />
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setBulkOpen(false)}>Cancel</Button>
                <Button
                  size="sm"
                  className="glow"
                  disabled={bulkMut.isPending || !bulkText.trim()}
                  onClick={() => bulkMut.mutate(bulkText.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 10))}
                >
                  {bulkMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ListPlus className="mr-2 h-4 w-4" />}
                  Generate drafts
                </Button>
              </div>
            </div>
          )}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Input
              placeholder="https://www.tiktok.com/@user/video/..."
              value={tiktokUrl}
              onChange={(e) => setTiktokUrl(e.target.value)}
              disabled={generateMut.isPending}
            />
            <Button
              onClick={() => generateMut.mutate(tiktokUrl)}
              disabled={!tiktokUrl || generateMut.isPending}
              className="glow"
            >
              {generateMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              Generate
            </Button>
          </div>
          {billing && !isPro && (
            <div className="mt-2 text-xs text-muted-foreground">
              {billing.usage.generationsCount}/{billing.limits.generationsPerMonth} free generations used this month.
            </div>
          )}
        </section>

        {/* Posts list */}
        <section>
          <h2 className="mb-4 text-xl font-bold">Your posts</h2>
          {postsQuery.isLoading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : posts.length === 0 ? (
            <div className="panel p-8 text-center text-sm text-muted-foreground">No posts yet. Paste a TikTok link above to get started.</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {posts.map((p) => (
                <PostCard
                  key={p.id}
                  post={p}
                  onDelete={() => delMut.mutate(p.id)}
                  onPublish={() => publishMut.mutate(p.id)}
                  canPublish={!!yt}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /> AI-generated metadata</DialogTitle>
          </DialogHeader>
          {meta && (
            <div className="space-y-4">
              {/* Live YouTube-style preview */}
              <div className="overflow-hidden rounded-lg border border-border">
                <div className="relative aspect-video w-full bg-black">
                  {tiktokInfo?.thumbnail ? (
                    <img src={tiktokInfo.thumbnail} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-muted-foreground"><Play className="h-8 w-8" /></div>
                  )}
                  <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs text-white">Shorts</span>
                </div>
                <div className="bg-card p-3">
                  <div className="line-clamp-2 font-semibold leading-snug">{meta.title || "Untitled"}</div>
                  {tiktokInfo?.author && <div className="mt-1 text-xs text-muted-foreground">via @{tiktokInfo.author}</div>}
                </div>
              </div>

              <div>
                <Label>Title</Label>
                <Input value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} maxLength={100} />
                <div className="mt-1 text-xs text-muted-foreground">{meta.title.length}/100</div>
              </div>
              <div>
                <Label>Description</Label>
                <Textarea rows={6} value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} maxLength={5000} />
              </div>
              <div>
                <Label>Tags</Label>
                <div className="flex flex-wrap gap-1.5 rounded-md border border-input bg-input/50 p-2">
                  {meta.tags.map((t, i) => (
                    <Badge key={i} variant="secondary" className="gap-1">
                      {t}
                      <button onClick={() => setMeta({ ...meta, tags: meta.tags.filter((_, j) => j !== i) })}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>

              {rawOutput && (
                <Collapsible open={showRaw} onOpenChange={setShowRaw}>
                  <CollapsibleTrigger asChild>
                    <button className="flex w-full items-center justify-between rounded-md border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-accent/50">
                      <span className="flex items-center gap-1.5"><Code2 className="h-3.5 w-3.5" />View raw AI output ({billing?.plan === "pro" ? "z-ai/glm-5.2 · pro" : "z-ai/glm-5.2"})</span>
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showRaw ? "rotate-180" : ""}`} />
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-black/80 p-3 text-xs text-green-400"><code>{rawOutput}</code></pre>
                  </CollapsibleContent>
                </Collapsible>
              )}

              <div>
                <Label htmlFor="sched">Schedule (optional — leave blank to post now)</Label>
                <Input id="sched" type="datetime-local" value={schedule} onChange={(e) => setSchedule(e.target.value)} min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)} />
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
                {schedule ? (
                  <Button
                    onClick={() => createMut.mutate({ publishNow: false, scheduledFor: new Date(schedule).toISOString() })}
                    disabled={createMut.isPending || !yt}
                    className="glow"
                  >
                    <CalIcon className="mr-2 h-4 w-4" />Schedule
                  </Button>
                ) : (
                  <Button
                    onClick={() => createMut.mutate({ publishNow: true, scheduledFor: null })}
                    disabled={createMut.isPending || !yt}
                    className="glow"
                  >
                    <Send className="mr-2 h-4 w-4" />Post now
                  </Button>
                )}
              </div>
              {!yt && <p className="text-xs text-warning">Connect YouTube first to enable posting.</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string }) {
  return (
    <div className="panel flex items-center gap-3 p-4">
      <Icon className="h-6 w-6 text-primary" />
      <div>
        <div className="text-2xl font-bold leading-none">{value}</div>
        <div className="mt-1 text-xs text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

function PostCard({ post, onDelete, onPublish, canPublish }: {
  post: {
    id: string; title: string; status: string; tiktok_thumbnail: string | null;
    scheduled_for: string | null; youtube_video_id: string | null; error_message: string | null;
    tiktok_url: string; created_at: string;
  };
  onDelete: () => void;
  onPublish: () => void;
  canPublish: boolean;
}) {
  const statusColors: Record<string, string> = {
    draft: "bg-muted text-muted-foreground",
    scheduled: "bg-warning/20 text-warning",
    uploading: "bg-primary/20 text-primary",
    published: "bg-success/20 text-success",
    failed: "bg-destructive/20 text-destructive",
  };
  return (
    <div className="panel overflow-hidden">
      {post.tiktok_thumbnail && (
        <div className="aspect-video w-full bg-black">
          <img src={post.tiktok_thumbnail} alt="" className="h-full w-full object-cover" />
        </div>
      )}
      <div className="p-4">
        <div className="mb-2 flex items-center gap-2">
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusColors[post.status] ?? ""}`}>
            {post.status}{post.status === "uploading" && <Loader2 className="ml-1 inline h-3 w-3 animate-spin" />}
          </span>
          {post.scheduled_for && post.status === "scheduled" && (
            <span className="text-xs text-muted-foreground">{format(new Date(post.scheduled_for), "PPp")}</span>
          )}
        </div>
        <Link to="/posts/$id" params={{ id: post.id }} className="line-clamp-2 font-semibold hover:underline">{post.title}</Link>
        {post.error_message && <p className="mt-2 text-xs text-destructive">{post.error_message}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {post.youtube_video_id && (
            <a href={`https://youtu.be/${post.youtube_video_id}`} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <ExternalLink className="h-3 w-3" />View on YouTube
            </a>
          )}
          <a href={post.tiktok_url} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline">
            <Play className="h-3 w-3" />Original
          </a>
          <div className="ml-auto flex gap-1">
            {(post.status === "draft" || post.status === "scheduled" || post.status === "failed") && canPublish && (
              <Button size="sm" variant="ghost" onClick={onPublish}><Send className="h-3.5 w-3.5" /></Button>
            )}
            <Button size="sm" variant="ghost" onClick={onDelete}><Trash2 className="h-3.5 w-3.5" /></Button>
          </div>
        </div>
      </div>
    </div>
  );
}
