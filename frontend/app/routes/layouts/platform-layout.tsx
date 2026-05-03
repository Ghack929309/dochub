import { useState, useCallback } from "react";
import { Outlet, useOutletContext } from "react-router";
import { TabBar } from "~/components/TabBar";
import { BottomSheet } from "~/components/BottomSheet";
import { ScanFAB } from "~/components/ScanFAB";
import { UploadSheet } from "~/components/UploadSheet";
import { DesktopSidebar } from "~/components/DesktopSidebar";
import type { User } from "@supabase/supabase-js";

export default function PlatformLayout() {
  const { user, accessToken } = useOutletContext<{
    user: User;
    accessToken: string | null;
  }>();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [childSheetOpen, setChildSheetOpen] = useState(false);

  const openUpload = useCallback(() => setUploadOpen(true), []);
  const closeUpload = useCallback(() => setUploadOpen(false), []);

  return (
    <div className="lg:flex lg:h-dvh lg:overflow-hidden">
      <DesktopSidebar user={user} onUpload={openUpload} />

      <div className="lg:flex-1 lg:min-w-0 lg:overflow-hidden">
        <Outlet
          context={{ user, accessToken, openUpload, setChildSheetOpen }}
        />
      </div>

      <ScanFAB
        accessToken={accessToken}
        onUpload={openUpload}
        hidden={childSheetOpen}
      />
      <TabBar />

      <BottomSheet
        open={uploadOpen}
        onClose={closeUpload}
        title="Upload Document"
      >
        <UploadSheet accessToken={accessToken} onClose={closeUpload} />
      </BottomSheet>
    </div>
  );
}
