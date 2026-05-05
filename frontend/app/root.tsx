import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import { useEffect, type ReactNode } from "react";
import Clarity from "@microsoft/clarity";

import type { Route } from "./+types/root";
import "./app.css";

const SITE_URL = "https://docsavvy.app";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap",
  },
  { rel: "manifest", href: "/site.webmanifest" },
];

export function meta({ location }: Route.MetaArgs) {
  const canonical = `${SITE_URL}${location.pathname}`;
  return [
    { title: "DocSavvy — The AI Document Vault" },
    {
      name: "description",
      content:
        "Turn every PDF, scan, and email attachment into a searchable, AI-powered knowledge vault.",
    },
    { tagName: "link", rel: "canonical", href: canonical },
    { property: "og:site_name", content: "DocSavvy" },
    { property: "og:type", content: "website" },
    { property: "og:url", content: canonical },
    { property: "og:image", content: `${SITE_URL}/og-image.png` },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:site", content: "@docsavvy" },
    { name: "twitter:image", content: `${SITE_URL}/og-image.png` },
    { name: "theme-color", content: "#0a0a0a" },
  ];
}

const CLARITY_ID = import.meta.env.VITE_CLARITY_ID as string | undefined;

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  console.log("env", import.meta.env);
  console.log("clarity id", CLARITY_ID);
  useEffect(() => {
    if (import.meta.env.PROD && CLARITY_ID) {
      Clarity.init(CLARITY_ID);
    }
  }, []);

  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = "Oops!";
  let details = "An unexpected error occurred.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "404" : "Error";
    details =
      error.status === 404
        ? "The requested page could not be found."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="pt-16 p-4 container mx-auto">
      <h1>{message}</h1>
      <p>{details}</p>
      {stack && (
        <pre className="w-full p-4 overflow-x-auto">
          <code>{stack}</code>
        </pre>
      )}
    </main>
  );
}
