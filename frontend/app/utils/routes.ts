/**
 * Returns true when the given pathname is a full-screen chat surface.
 * These routes own their own bottom bar (Composer), so shared chrome
 * like TabBar and ScanFAB should hide themselves.
 */
export function isChatRoute(pathname: string): boolean {
  return (
    pathname === "/chat" ||
    pathname.startsWith("/chat/") ||
    /^\/documents\/[^/]+\/chat$/.test(pathname)
  );
}
