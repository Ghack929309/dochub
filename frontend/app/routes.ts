import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  // Site (public, no auth required)
  index("routes/site/home.tsx"),

  // Auth
  route("auth/login", "routes/auth/login.tsx"),

  // Platform (requires auth)
  route("documents", "routes/platform/documents.tsx"),
  route("documents/:id", "routes/platform/document-detail.tsx"),
  route("search", "routes/platform/search.tsx"),
  route("notifications", "routes/platform/notifications.tsx"),
  route("settings", "routes/platform/settings.tsx"),
  route("upload", "routes/platform/upload.tsx"),
] satisfies RouteConfig;
