import { serviceWorkerSource } from "../../lib/serviceWorker";

export const dynamic = "force-dynamic";

export function GET() {
  // Vercel supplies a deployment-specific URL/ID at runtime. Falling back to
  // the commit SHA or "local" keeps local builds deterministic.
  const buildVersion =
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.VERCEL_URL ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    "local";

  return new Response(serviceWorkerSource(buildVersion), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
