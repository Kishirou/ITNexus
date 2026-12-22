import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './lib/app';
import { StaffLayout } from './components/StaffLayout';
import { VisitorLayout } from './components/VisitorLayout';
import { GuidePage } from './pages/GuidePage';
import { GuidesPage } from './pages/GuidesPage';
import { IncidentPage } from './pages/IncidentPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { LoginPage } from './pages/LoginPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { MyReportPage } from './pages/MyReportPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReportFormPage } from './pages/ReportFormPage';
import { ReportsPage } from './pages/ReportsPage';
import { ServicesPage } from './pages/ServicesPage';
import { SettingsPage } from './pages/SettingsPage';
import { StaffGuidesPage } from './pages/StaffGuidesPage';
import { StatusPage } from './pages/StatusPage';
import { UsersPage } from './pages/UsersPage';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<VisitorLayout />}>
            <Route path="/" element={<StatusPage />} />
            <Route path="/report" element={<ReportFormPage />} />
            <Route path="/my-report" element={<MyReportPage />} />
            <Route path="/r/:code" element={<MyReportPage />} />
            <Route path="/incidents/:id" element={<IncidentPage />} />
            <Route path="/guides" element={<GuidesPage />} />
            <Route path="/guides/:id" element={<GuidePage />} />
          </Route>
          <Route path="/staff/login" element={<LoginPage />} />
          <Route path="/staff" element={<StaffLayout />}>
            <Route index element={<OverviewPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="reports/:id" element={<ReportsPage />} />
            <Route path="services" element={<ServicesPage />} />
            <Route path="incidents" element={<IncidentsPage />} />
            <Route path="incidents/:id" element={<IncidentsPage />} />
            <Route path="maintenance/:id" element={<MaintenancePage />} />
            <Route path="guides" element={<StaffGuidesPage />} />
            <Route path="guides/:id" element={<StaffGuidesPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
