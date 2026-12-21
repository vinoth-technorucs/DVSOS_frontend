import { useState, useEffect } from "react";
import { Outlet } from "react-router-dom";
import { Box, useTheme, useMediaQuery } from "@mui/material";
import Sidebar from "../../components/shared/Sidebar";
import Topbar from "../../components/shared/Topbar";
import NotificationPopup from "../../components/shared/NotificationPopup";
import useUIStore from "../../store/useUIStore";
import useAuthStore from "../../store/useAuthStore";
import { isAdminRole, isManagingDirectorRole } from "../../utils/authAccess";
import { useRealtimeSync } from "../../hooks/useRealtimeSync";

export default function DashboardLayout() {
  const theme = useTheme();
  const isLaptop = useMediaQuery("(max-width: 1366px)");
  const { sidebarCollapsed } = useUIStore();
  const { user } = useAuthStore();
  const userRole = user?.role?.slug || user?.role;
  const hideNotificationPopup = isAdminRole(userRole, user) || isManagingDirectorRole(userRole, user);
  const [userHasToggled, setUserHasToggled] = useState(false);
  const [lastCollapsedVal, setLastCollapsedVal] = useState(sidebarCollapsed);

  useRealtimeSync();

  useEffect(() => {
    if (sidebarCollapsed !== lastCollapsedVal) {
      setUserHasToggled(true);
      setLastCollapsedVal(sidebarCollapsed);
    }
  }, [sidebarCollapsed, lastCollapsedVal]);

  const effectiveCollapsed = sidebarCollapsed || (isLaptop && !userHasToggled);
  const sidebarWidth = effectiveCollapsed ? 80 : 260;

  return (
    <Box
      sx={{
        display: "flex",
        height: "100vh",
        overflow: "hidden",
        bgcolor: "background.default",
      }}
    >
      <Sidebar />
      <Box
        sx={{
          flexGrow: 1,
          display: "flex",
          flexDirection: "column",
          minWidth: 0,
          transition: "margin-left 0.3s",
          height: "100vh",
        }}
      >
        <Topbar />
        {!hideNotificationPopup && <NotificationPopup />}
        <Box
          component="main"
          sx={{ flexGrow: 1, pb: { xs: 2, md: 3 }, pt: { xs: 1, md: 2 }, overflowY: "auto" }}
        >
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
