import { HomeLayout } from "fumadocs-ui/layouts/home";
import Link from "next/link";

import { SiteFooter } from "@/components/site-footer";
import { baseOptions } from "@/lib/layout.shared";

/**
 * GitHub Pages serves this page (404.html) for every missing path. Deep links into the app are
 * sent on to the app first by public/app-redirect.js.
 */
export default function NotFound() {
  return (
    <HomeLayout {...baseOptions()}>
      <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-24 text-center">
        <h1 className="text-3xl font-bold tracking-tight" data-testid="not-found-title">
          Page not found
        </h1>
        <p className="text-fd-muted-foreground">The page you are looking for does not exist.</p>
        <Link href="/" className="text-sm underline underline-offset-4">
          Back to the home page
        </Link>
      </div>
      <SiteFooter />
    </HomeLayout>
  );
}
