import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import { ArrowLeft, Loader2, Send, Trash2, ExternalLink, AlertCircle, CheckCircle2, Info } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getPost, listPostLogs, publishPostNow, deletePost } from "@/lib/posts.functions";

export const Route = createFileRoute("/_authenticated/posts/$id")({ component: PostStatus });

function PostStatus() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const getPostFn = useServerFn(getPost);
  const listLogsFn = useServerFn(listPostLogs);
  const publishFn = useServerFn(publishPostNow);
  const delFn = useServerFn(deletePost);

  const postQ = useQuery({
    queryKey: ["post", id],
    queryFn: () => getPostFn({ data: { id } }),
    refetchInterval: 3000,
  });
  const logsQ = useQuery({
    queryKey: ["post-logs", id],
    queryFn: () => listLogsFn({ data: { postId: id } }),
    refetchInterval: 3000,
  });

  const publishMut = useMutation({
    mutationFn: () => publishFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Publishing…");
      qc.invalidateQueries({ queryKey: ["post", id] });
      qc.invalidateQueries({ queryKey: ["post-logs", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: () => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted");
      window.location.href = "/dashboard";
    },
  });

  const post = postQ.data;
  const logs = logsQ.data ?? [];

  const statusColors: Record<string, string> = {
    draft: "bg-muted text-muted-foreground",
    scheduled: "bg-warning/20 text-warning",
    uploading: "bg-primary/20 text-primary",
    published: "bg-success/20 text-success",
    failed: "bg-destructive/20 text-destructive",
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back to dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-8">
        {postQ.isLoading ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : !post ? (
          <div className="panel p-8 text-center text-sm text-muted-foreground">Post not found.</div>
        ) : (
          <>
            <section className="panel mb-6 overflow-hidden">
              {post.tiktok_thumbnail && (
                <div className="aspect-video w-full bg-black">
                  <img src={post.tiktok_thumbnail} alt="" className="h-full w-full object-cover" />
                </div>
              )}
              <div className="p-5">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusColors[post.status] ?? ""}`}>
                    {post.status}
                    {post.status === "uploading" && <Loader2 className="ml-1 inline h-3 w-3 animate-spin" />}
                  </span>
                  {post.scheduled_for && post.status === "scheduled" && (
                    <span className="text-xs text-muted-foreground">
                      Scheduled for {format(new Date(post.scheduled_for), "PPp")}
                    </span>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground">
                    Created {format(new Date(post.created_at), "PPp")}
                  </span>
                </div>
                <h1 className="text-2xl font-bold">{post.title}</h1>
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{post.description}</p>
                {post.tags && post.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {post.tags.map((t: string, i: number) => (
                      <Badge key={i} variant="secondary">{t}</Badge>
                    ))}
                  </div>
                )}

                {post.error_message && (
                  <div className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <div className="font-semibold">Something went wrong</div>
                        <div className="mt-1 whitespace-pre-wrap break-words">{post.error_message}</div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {post.youtube_video_id && (
                    <a
                      href={`https://youtu.be/${post.youtube_video_id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                    >
                      <ExternalLink className="h-4 w-4" /> View on YouTube
                    </a>
                  )}
                  <a
                    href={post.tiktok_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
                  >
                    <ExternalLink className="h-4 w-4" /> Original TikTok
                  </a>
                  <div className="ml-auto flex gap-2">
                    {(post.status === "draft" || post.status === "scheduled" || post.status === "failed") && (
                      <Button size="sm" onClick={() => publishMut.mutate()} disabled={publishMut.isPending} className="glow">
                        {publishMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                        {post.status === "failed" ? "Retry publish" : "Publish now"}
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => delMut.mutate()}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </section>

            <section className="panel p-5">
              <h2 className="mb-4 text-lg font-bold">Activity log</h2>
              {logs.length === 0 ? (
                <div className="text-sm text-muted-foreground">No events yet.</div>
              ) : (
                <ol className="space-y-3">
                  {logs.map((l) => (
                    <LogRow key={l.id} log={l} />
                  ))}
                </ol>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function LogRow({ log }: { log: { id: string; level: string; step: string; message: string; details: unknown; created_at: string } }) {
  const Icon = log.level === "error" ? AlertCircle : log.level === "warn" ? AlertCircle : log.step.includes("success") ? CheckCircle2 : Info;
  const color =
    log.level === "error"
      ? "text-destructive"
      : log.level === "warn"
      ? "text-warning"
      : log.step.includes("success")
      ? "text-success"
      : "text-muted-foreground";
  return (
    <li className="flex items-start gap-3 border-l-2 border-border pl-3">
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-xs text-muted-foreground">{log.step}</span>
          <span className="text-xs text-muted-foreground">
            {format(new Date(log.created_at), "PPp")}
          </span>
        </div>
        <div className={`text-sm ${color}`}>{log.message}</div>
        {log.details ? (
          <pre className="mt-1 overflow-x-auto rounded bg-muted/40 p-2 text-xs text-muted-foreground">
            {JSON.stringify(log.details, null, 2)}
          </pre>
        ) : null}
      </div>
    </li>
  );
}
