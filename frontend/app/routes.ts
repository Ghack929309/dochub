import {
  type RouteConfig,
  index,
  layout,
  route,
} from "@react-router/dev/routes";

export default [
  // SEO
  route("sitemap.xml", "routes/sitemap[.]xml.tsx"),

  // Site (public, no auth required)
  index("routes/site/home.tsx"),

  // Auth
  route("auth/login", "routes/auth/login.tsx"),
  route("auth/callback", "routes/auth/callback.tsx"),
  route("auth/reset-password", "routes/auth/reset-password.tsx"),
  route("auth/logout", "routes/auth/logout.tsx"),

  // Platform (requires auth)
  layout("routes/layouts/auth-guard.tsx", [
    layout("routes/layouts/platform-layout.tsx", [
      route("dashboard", "routes/platform/dashboard.tsx"),
      route("documents", "routes/platform/documents.tsx"),
      route("documents/:id", "routes/platform/document-detail.tsx"),
      route("documents/:id/chat", "routes/platform/document-chat.tsx"),
      route("search", "routes/platform/search.tsx"),
      route("chat", "routes/platform/chat-home.tsx"),
      route("chat/:conversationId", "routes/platform/chat-conversation.tsx"),
      route("notifications", "routes/platform/notifications.tsx"),
      route("settings", "routes/platform/settings.tsx"),
      route("scan", "routes/platform/scan.tsx"),
      route("categories/:name", "routes/platform/category-detail.tsx"),
    ]),
  ]),

  // Admin panel (requires is_admin=true in Supabase app_metadata)
  layout("routes/layouts/admin-guard.tsx", [
    layout("routes/admin/layout.tsx", [
      route("admin", "routes/admin/overview.tsx"),
      route("admin/accounts", "routes/admin/accounts.tsx"),
      route("admin/documents", "routes/admin/documents.tsx"),
      route("admin/pipeline", "routes/admin/pipeline.tsx"),
      route("admin/reindex", "routes/admin/reindex.tsx"),
      route("admin/audit", "routes/admin/audit.tsx"),
      route("admin/health", "routes/admin/health.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
