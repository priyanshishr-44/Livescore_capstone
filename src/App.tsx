import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { HomeDashboardPage } from './pages/HomeDashboardPage.tsx';
import { MatchCenterPage } from './pages/MatchCenterPage.tsx';
import { SeriesPage } from './pages/SeriesPage.tsx';
import { StatsPage } from './pages/StatsPage.tsx';
import { TeamDetailPage } from './pages/TeamDetailPage.tsx';
import { TeamsPage } from './pages/TeamsPage.tsx';
import { VideosPage } from './pages/VideosPage.tsx';
import { AdminDashboard } from './pages/dashboards/AdminDashboard.tsx';
import { OrganiserDashboard } from './pages/dashboards/OrganiserDashboard.tsx';
import { ScorerDashboard } from './pages/dashboards/ScorerDashboard.tsx';
import { ViewerDashboard } from './pages/dashboards/ViewerDashboard.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<HomeDashboardPage />} />
            <Route path="/series" element={<SeriesPage />} />
            <Route path="/teams" element={<TeamsPage />} />
            <Route path="/teams/:id" element={<TeamDetailPage />} />
            <Route path="/videos" element={<VideosPage />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/matches/:id" element={<MatchCenterPage />} />
            <Route path="/auth" element={<AuthPage />} />

            <Route
              path="/dashboard/organiser"
              element={
                <ProtectedRoute allowedRoles={['organiser', 'admin']}>
                  <OrganiserDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/scorer"
              element={
                <ProtectedRoute allowedRoles={['scorer', 'organiser', 'admin']}>
                  <ScorerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/viewer"
              element={
                <ProtectedRoute allowedRoles={['viewer', 'organiser', 'scorer', 'admin']}>
                  <ViewerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
