import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import Layout from './components/Layout';
import { Loading } from './components/ui';
import AuthPage from './pages/AuthPage';
import TodayPage from './pages/TodayPage';

const ReadingsPage = lazy(() => import('./pages/ReadingsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const CareTeamPage = lazy(() => import('./pages/CareTeamPage'));
const DoctorHomePage = lazy(() => import('./pages/DoctorHomePage'));
const DoctorPatientPage = lazy(() => import('./pages/DoctorPatientPage'));
const AssistantPage = lazy(() => import('./pages/AssistantPage'));

function RequireRole({ role, children }) {
  const { user } = useAuth();
  if (user.role !== role) return <Navigate to={user.role === 'doctor' ? '/doctor' : '/'} replace />;
  return children;
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;

  if (!user) {
    return (
      <Routes>
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="*" element={<AuthPage mode="login" />} />
      </Routes>
    );
  }

  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<RequireRole role="patient"><TodayPage /></RequireRole>} />
          <Route path="readings" element={<RequireRole role="patient"><ReadingsPage /></RequireRole>} />
          <Route path="reports" element={<RequireRole role="patient"><ReportsPage /></RequireRole>} />
          <Route path="care-team" element={<RequireRole role="patient"><CareTeamPage /></RequireRole>} />
          <Route path="assistant" element={<RequireRole role="patient"><AssistantPage /></RequireRole>} />
          <Route path="doctor" element={<RequireRole role="doctor"><DoctorHomePage /></RequireRole>} />
          <Route path="doctor/patients/:patientId" element={<RequireRole role="doctor"><DoctorPatientPage /></RequireRole>} />
          <Route path="*" element={<Navigate to={user.role === 'doctor' ? '/doctor' : '/'} replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
