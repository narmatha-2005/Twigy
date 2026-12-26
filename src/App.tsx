import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { GroupOrderRoomView } from './components/group/GroupOrderRoomView';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DashboardPage } from './pages/DashboardPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';

function SharedGroupPage({ groupId, token }: { groupId: string; token: string }) {
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  return (
    <div className="min-h-screen bg-[#0f1117] text-white p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto">
        <GroupOrderRoomView
          groupId={groupId}
          shareToken={token}
          isHost={false}
          onToast={(type, text) => {
            setToast({ type, text });
            setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 4000);
          }}
        />
      </div>
      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-3 text-sm font-medium border shadow-2xl ${
            toast.type === 'error'
              ? 'bg-[#2a1518] border-rose-500/45 text-rose-100'
              : 'bg-[#12261e] border-emerald-500/45 text-emerald-100'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

function AppRouter() {
  const { user, loading } = useAuth();
  const [authView, setAuthView] = useState<'login' | 'signup' | 'forgot'>('login');
  const [postSignupProfile, setPostSignupProfile] = useState(false);

  const sharedGroup = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const groupId = params.get('group')?.trim().toUpperCase();
    const token = params.get('token')?.trim();
    if (groupId && token) return { groupId, token };
    return null;
  }, []);

  // Friends opening a shared group link can join & add items without needing an account
  if (sharedGroup) {
    return <SharedGroupPage groupId={sharedGroup.groupId} token={sharedGroup.token} />;
  }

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
