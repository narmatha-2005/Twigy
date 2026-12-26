import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DashboardPage } from './pages/DashboardPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';

function AppRouter() {
  const { user, loading } = useAuth();
  const [authView, setAuthView] = useState<'login' | 'signup' | 'forgot'>('login');
  const [postSignupProfile, setPostSignupProfile] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fff4e8] flex flex-col items-center justify-center gap-3 text-[#2c1810]">
        <Loader2 className="w-7 h-7 animate-spin text-[#f96c06]" />
        <p className="font-display text-sm font-semibold">Loading Twiggy Genie...</p>
      </div>
    );
  }

  // Protected route gate: unauthenticated users only see Auth screens
  if (!user) {
    if (authView === 'signup') {
      return (
        <SignupPage
          onNavigate={setAuthView}
          onAuthSuccess={() => setPostSignupProfile(true)}
        />
      );
    }
    if (authView === 'forgot') {
      return <ForgotPasswordPage onNavigate={setAuthView} />;
    }
    return (
      <LoginPage
        onNavigate={setAuthView}
        onAuthSuccess={() => setPostSignupProfile(false)}
      />
    );
  }

  const initialTab = postSignupProfile && !user.profileCompleted ? 'profile' : 'genie';
  return <DashboardPage initialTab={initialTab} />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
