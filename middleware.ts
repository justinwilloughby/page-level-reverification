import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

const isSensitiveRoute = createRouteMatcher([
  '/sensitive',
]);

const isReverificationRoute = createRouteMatcher([
  '/reverification',
]);

export default clerkMiddleware(async (auth, req) => {
  // If user lands on the reverification page but they have already
  // recently verified, send them back to the original destination.
  if (isReverificationRoute(req)) {
    const { isAuthenticated, has } = await auth();

    if (isAuthenticated) {
      const hasRecentlyVerified = has({
        reverification: {
          level: 'first_factor',
          afterMinutes: 1,
        },
      });

      if (hasRecentlyVerified) {
        const redirectUrl = req.nextUrl.searchParams.get('redirectUrl');
        if (redirectUrl) {
          try {
            const targetUrl = new URL(redirectUrl, req.url);
            // Only allow same-origin redirects
            if (targetUrl.origin === new URL(req.url).origin) {
              return NextResponse.redirect(targetUrl);
            }
          } catch (e) {
            // fall through to default below
          }
        }
        return NextResponse.redirect(new URL('/', req.url));
      }
    }
  }

  // Handle sensitive routes - require recent verification
  if (isSensitiveRoute(req)) {
    const { isAuthenticated, has, redirectToSignIn } = await auth();

    if (!isAuthenticated) {
      return redirectToSignIn({returnBackUrl: req.nextUrl.href});
    }

    const hasRecentlyVerified = has({
      reverification: {
        level: 'first_factor',
        afterMinutes: 1,
      },
    });

    if (!hasRecentlyVerified) {
      return NextResponse.redirect(new URL(`/reverification?redirectUrl=${req.nextUrl.href}`, req.url));
    }
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
};