import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "~/services/auth";

export function meta() {
  return [{ title: "Signing in... - DocOrganizer" }];
}

export default function AuthCallback() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) {
      navigate("/documents", { replace: true });
    }
  }, [user, loading, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-text-secondary">Signing you in...</span>
      </div>
    </div>
  );
}
