import { Link, useLocation } from "react-router";
import { Icon } from "./Icon";

const tabs = [
  { label: "HOME", icon: "house", path: "/dashboard" },
  { label: "DOCS", icon: "file-text", path: "/documents" },
  { label: "SEARCH", icon: "search", path: "/search" },
  { label: "ACTIVITY", icon: "activity", path: "/notifications" },
  { label: "SETTINGS", icon: "settings", path: "/settings" },
];

export function TabBar() {
  const location = useLocation();

  // Hide on full-screen chat surfaces — chat owns its own bottom (Composer).
  const isChatRoute =
    location.pathname === "/chat" ||
    location.pathname.startsWith("/chat/") ||
    /^\/documents\/[^/]+\/chat$/.test(location.pathname);
  if (isChatRoute) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-bg px-[21px] pt-3 pb-[21px] z-50">
      <div className="flex items-center rounded-[36px] bg-surface h-[62px] p-1 border border-border">
        {tabs.map((tab) => {
          const isActive =
            tab.path === "/"
              ? location.pathname === "/"
              : location.pathname.startsWith(tab.path);
          return (
            <Link
              key={tab.path}
              to={tab.path}
              className={`flex flex-col items-center justify-center flex-1 h-full rounded-[26px] gap-1 transition-colors ${
                isActive ? "bg-accent" : ""
              }`}
            >
              <Icon
                name={tab.icon}
                size={18}
                color={isActive ? "#FFFFFF" : "#6B6B70"}
              />
              <span
                className={`text-[10px] tracking-[0.5px] ${
                  isActive
                    ? "text-white font-semibold"
                    : "text-text-dim font-medium"
                }`}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
