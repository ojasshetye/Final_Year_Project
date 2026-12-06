import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppStoreProvider } from './context/AppStoreContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AppLayout, ErrorBoundary, ProtectedRoute } from './components/layout/AppLayout';
import { AlertsPage } from './pages/AlertsPage';
import { DashboardPage } from './pages/DashboardPage';
import { IncidentDetailsPage } from './pages/IncidentDetailsPage';
import { IncidentHistoryPage } from './pages/IncidentHistoryPage';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage';
import { LocationsPage } from './pages/LocationsPage';
import { LoginPage } from './pages/LoginPage';
import { SettingsPage } from './pages/SettingsPage';
import { WarningLogsPage } from './pages/WarningLogsPage';

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AppStoreProvider>
            <HashRouter>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Navigate to="/dashboard" replace />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/monitoring" element={<LiveMonitoringPage />} />
                  <Route path="/alerts" element={<AlertsPage />} />
                  <Route path="/incidents" element={<IncidentHistoryPage />} />
                  <Route path="/incidents/:id" element={<IncidentDetailsPage />} />
                  <Route path="/locations" element={<LocationsPage />} />
                  <Route path="/warning-logs" element={<WarningLogsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Route>
              </Routes>
            </HashRouter>
          </AppStoreProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
