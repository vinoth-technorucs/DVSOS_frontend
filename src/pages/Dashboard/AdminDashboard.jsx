import { Grid, Box, Typography, Card, CardContent, Chip } from "@mui/material";
import { Users, ShieldCheck, Wrench, ClipboardList, Mail, IndianRupee, Percent, Wallet, Clock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ROUTES } from "../../config/routes";
import { useAdminDashboard } from "../../queries/useDashboardQueries";
import DataTable from "../../components/common/DataTable";
import Loader from "../../components/common/Loader";
import KpiCard from "../../components/common/KpiCard";
import CustomerCategoryBadge from "../../components/common/CustomerCategoryBadge";
import { formatCurrency } from "../../utils/formatters";

const formatDate = (dateValue) => {
  if (!dateValue) {
    return "-";
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(dateValue));
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { data: dashboardData, isLoading } = useAdminDashboard();
  const summary = dashboardData?.data?.summary || {};
  const categoryBreakdown = dashboardData?.data?.categoryBreakdown || [];
  const recentUsers = dashboardData?.data?.recentUsers || [];

  const columns = [
    {
      header: "Employee Code",
      accessor: "employeeCode",
      render: (row) => (
        <Typography variant="body2" fontWeight={600}>
          {row.employeeCode || "-"}
        </Typography>
      ),
    },
    {
      header: "User Name",
      accessor: "fullName",
      render: (row) => (
        <Typography variant="body2" fontWeight={600} color="#1E293B">
          {row.fullName}
        </Typography>
      ),
    },
    {
      header: "Role",
      accessor: "role",
      render: (row) => row.role?.name || "-",
    },
    {
      header: "Email & Contact",
      accessor: "emailId",
      render: (row) => {
        const email = row.emailId || row.email;
        const mobile = row.mobileNo || row.mobile;
        return (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
            {email ? (
              <Box
                component="a"
                href={`mailto:${email}`}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  color: "primary.main",
                  textDecoration: "none",
                  "&:hover": { textDecoration: "underline" },
                  fontWeight: 500,
                  fontSize: "0.875rem",
                }}
              >
                <Mail size={14} style={{ marginRight: "8px", flexShrink: 0 }} />{" "}
                {email}
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary">
                -
              </Typography>
            )}
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ pl: "22px" }}
            >
              {mobile || "-"}
            </Typography>
          </Box>
        );
      },
    },
    {
      header: "Status",
      accessor: "isActive",
      render: (row) => (
        <Chip
          label={row.isActive ? "Active" : "Inactive"}
          size="small"
          color={row.isActive ? "success" : "default"}
          variant="outlined"
        />
      ),
    },
    {
      header: "Created Date",
      accessor: "createdAt",
      render: (row) => formatDate(row.createdAt),
    },
  ];

  const kpis = [
    {
      label: "Total Users",
      value: summary.totalUsers || 0,
      icon: Users,
      theme: "darkTeal",
      action: () => navigate(ROUTES.ADMIN_USERS),
    },
    {
      label: "Active Roles",
      value: summary.activeRoles || 0,
      icon: ShieldCheck,
      theme: "teal",
      // Original:
      // action: () => navigate(ROUTES.ADMIN_ROLES),
    },
    {
      label: "Service Categories",
      value: summary.serviceCategories || 0,
      icon: ClipboardList,
      theme: "sky",
      action: () => navigate(ROUTES.ADMIN_MASTER_CATEGORIES),
    },
    {
      label: "Service Items",
      value: summary.serviceItems || 0,
      icon: Wrench,
      theme: "navy",
      action: () => navigate(ROUTES.ADMIN_MASTER_ITEMS),
    },
  ];

  const financialKpis = [
    {
      label: "Net Revenue",
      value: formatCurrency(summary.netRevenue || 0),
      icon: IndianRupee,
      theme: "darkTeal",
      action: () => navigate(ROUTES.ADMIN_FINANCIAL_SUMMARY),
    },
    {
      label: "Discounts Given",
      value: formatCurrency(summary.totalDiscounts || 0),
      icon: Percent,
      theme: "teal",
      action: () => navigate(ROUTES.ADMIN_PRICING_DISCOUNTS),
    },
    {
      label: "Collected",
      value: formatCurrency(summary.collectedAmount || 0),
      icon: Wallet,
      theme: "sky",
      action: () => navigate(ROUTES.ADMIN_FINANCIAL_SUMMARY),
    },
    {
      label: "Pending",
      value: formatCurrency(summary.pendingAmount || 0),
      icon: Clock,
      theme: "navy",
      action: () => navigate(ROUTES.ADMIN_FINANCIAL_SUMMARY),
    },
  ];

  if (isLoading) {
    return (
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "80vh",
        }}
      >
        <Loader size="lg" text="Loading dashboard..." />
      </Box>
    );
  }

  return (
    <Box
      sx={{ p: { xs: 2, md: "19px" }, bgcolor: "#F0F4FF", minHeight: "100%" }}
    >
      {/* KPI Cards Row */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {kpis.map((kpi, i) => (
          <Grid item xs={12} sm={6} md={6} lg={3} key={i}>
            <KpiCard
              label={kpi.label}
              value={kpi.value}
              subtitle={kpi.subtitle}
              icon={kpi.icon}
              theme={kpi.theme}
              onClick={kpi.action}
            />
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        {financialKpis.map((kpi, i) => (
          <Grid item xs={12} sm={6} md={6} lg={3} key={i}>
            <KpiCard
              label={kpi.label}
              value={kpi.value}
              icon={kpi.icon}
              theme={kpi.theme}
              onClick={kpi.action}
            />
          </Grid>
        ))}
      </Grid>

      {categoryBreakdown.length > 0 && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {categoryBreakdown.map((item) => (
            <Grid item xs={12} md={4} key={item.categoryCode}>
              <Card
                onClick={() => navigate(ROUTES.ADMIN_FINANCIAL_SUMMARY)}
                sx={{
                  borderRadius: 0,
                  cursor: "pointer",
                  border: "1px solid #E5E7EB",
                  "&:hover": { borderColor: "primary.main" },
                }}
              >
                <CardContent sx={{ p: 2.5 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1.5 }}>
                    <CustomerCategoryBadge category={item.categoryCode} label={item.displayName} />
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      {item.count} invoices
                    </Typography>
                  </Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
                    <Typography variant="body2" color="text.secondary">Revenue</Typography>
                    <Typography variant="body2" fontWeight={800}>{formatCurrency(item.netRevenue)}</Typography>
                  </Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                    <Typography variant="body2" color="text.secondary">Discounts</Typography>
                    <Typography variant="body2" fontWeight={700} color="success.main">{formatCurrency(item.discounts)}</Typography>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12} md={12}>
          <Card
            sx={{
              borderRadius: 0,
              boxShadow: "0 2px 10px rgba(0,0,0,0.02)",
              border: "1px solid #E5E7EB",
              height: "100%",
            }}
          >
            <CardContent sx={{ p: 3, pb: "24px !important" }}>
              <Typography variant="h6" fontWeight={800} sx={{ mb: 3 }}>
                Recently Added Users
              </Typography>
              <Box sx={{ p: "20px" }}>
                <DataTable
                  columns={columns}
                  data={recentUsers}
                  loading={false}
                  emptyMessage="No users found"
                  showPagination={false}
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
