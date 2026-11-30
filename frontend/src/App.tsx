/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CaseProvider } from './contexts/CaseContext';
import MainLayout from './layouts/MainLayout';
import Dashboard from './pages/Dashboard';
import Emergency from './pages/Emergency';
import NetworkAnalysis from './pages/NetworkAnalysis';
import Copilot from './pages/Copilot';
import Cases from './pages/Cases';
import Entities from './pages/Entities';
import Patterns from './pages/Patterns';
import Security from './pages/Security';
import Evidence from './pages/Evidence';
import ReportGenerator from './pages/ReportGenerator';
import { SettingsPage } from './pages/Placeholders';
import Login from './pages/Login';
import Profile from './pages/Profile';

// Protected Route Wrapper
const ProtectedRoute = () => {
  const { isAuthenticated, isLoading } = useAuth();
  
  if (isLoading) {
    return <div className="min-h-screen bg-base-bg flex items-center justify-center text-base-muted">Loading secure session...</div>;
  }
  
  return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace />;
};

export default function App() {
  return (
    <AuthProvider>
      <CaseProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />
          
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<MainLayout />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="emergency" element={<Emergency />} />
              <Route path="cases" element={<Cases />} />
              <Route path="network" element={<NetworkAnalysis />} />
              <Route path="entities" element={<Entities />} />
              <Route path="evidence" element={<Evidence />} />
              <Route path="patterns" element={<Patterns />} />
              <Route path="report" element={<ReportGenerator />} />
              <Route path="copilot" element={<Copilot />} />
              <Route path="security" element={<Security />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="profile" element={<Profile />} />
            </Route>
          </Route>
        </Routes>
      </Router>
      </CaseProvider>
    </AuthProvider>
  );
}
