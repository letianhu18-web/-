// Runs in front of every request to koscher.vercel.app (Vercel Routing Middleware).
//   - From mainland China, Hong Kong or Macau by IP (or with a hold or a pause, lib/region.js): every page is refused.
//   - The hall (/) and its shared scripts are served so the browser can run the region check.
//   - Every game needs a pass from /api/region. Opening a game without one goes to the hall first,
//     which checks, shows the disclaimer and then forwards to the game (/?go=/game/).
import { REGION_MESSAGE, accessState, pausedPage, restrictedPage } from "./lib/region.js";

export const config = { matcher: "/((?!api/).*)" };

const next = () => new Response(null, { headers: { "x-middleware-next": "1" } });
const OPEN_PATHS = new Set(["/", "/index.html", "/favicon.ico", "/robots.txt"]);

export function isOpenPath(pathname) {
  return OPEN_PATHS.has(pathname) || pathname.startsWith("/_shared/");
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const secret = process.env.REGION_SECRET || "";
  const state = await accessState(request, secret);
  if (state === "restricted" || state === "paused") {
    const html = !/\.[a-z0-9]+$/i.test(url.pathname) || url.pathname.endsWith(".html");
    return new Response(request.method === "HEAD" ? null : html ? (state === "paused" ? pausedPage : restrictedPage) : REGION_MESSAGE, {
      status: 403,
      headers: { "content-type": html ? "text/html; charset=utf-8" : "text/plain; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" }
    });
  }
  if (state === "allowed" || isOpenPath(url.pathname)) return next();
  // No pass yet: a game page goes through the hall; its other files are refused.
  const isPage = !/\.[a-z0-9]+$/i.test(url.pathname) || url.pathname.endsWith(".html");
  if (isPage && request.method === "GET") {
    const hall = new URL("/", url);
    hall.searchParams.set("go", url.pathname + url.search);
    return Response.redirect(hall.toString(), 302);
  }
  return new Response(REGION_MESSAGE, { status: 403, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "private, no-store" } });
}
