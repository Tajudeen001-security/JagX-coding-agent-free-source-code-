import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Sparkles, Zap, Calendar, Youtube } from "lucide-react";

export const Route = createFileRoute("/")({ component: Landing });

function Landing() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/dashboard" });
      else setChecking(false);
    });
  }, [navigate]);

  if (checking) return <div className="min-h-screen" />;

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2 font-display text-lg font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">J</span>
          JagX Posters
        </div>
        <Link to="/auth" className="text-sm font-medium text-muted-foreground hover:text-foreground">Sign in</Link>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-8 sm:pt-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/50 px-4 py-1.5 text-xs font-medium text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            AI-powered social poster
          </div>
          <h1 className="mt-6 text-5xl font-bold leading-tight sm:text-7xl">
            TikTok reel → <span className="gradient-text">viral YouTube Short</span>
          </h1>
          <p className="mt-6 text-lg text-muted-foreground sm:text-xl">
            Paste any TikTok link. We generate a killer title, hashtags, and description with AI —
            then post it to your YouTube channel now, or schedule it for later.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="glow bg-primary text-primary-foreground hover:opacity-90">
              <Link to="/auth">Get started free</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="#how">How it works</a>
            </Button>
          </div>
        </div>

        <div id="how" className="mx-auto mt-24 grid max-w-5xl gap-6 sm:grid-cols-3">
          {[
            { icon: Youtube, title: "Connect YouTube", body: "One-click OAuth. We only get upload permissions — you stay in control." },
            { icon: Sparkles, title: "AI-generated metadata", body: "Viral titles, hashtag walls, and descriptions crafted by a growth model." },
            { icon: Calendar, title: "Post or schedule", body: "Publish instantly or drop it in the queue for the perfect moment." },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="panel p-6">
              <Icon className="h-6 w-6 text-primary" />
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </main>
      <footer className="border-t border-border py-8 text-center text-xs text-muted-foreground">
        <Zap className="inline h-3 w-3" /> JagX Posters
      </footer>
    </div>
  );
}
