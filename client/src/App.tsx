import { useEffect, useState } from 'react';
import {
  apiFetch,
  AppMode,
  clearToken,
  getAppMode,
  getToken,
  resetDemoData,
  setAppMode,
} from './api';
import { User } from './types';
import { useCurrency } from './currency';
import Layout, { NavTab } from './components/Layout';
import LoginPage from './pages/LoginPage';
import PosPage from './pages/PosPage';
import InvoicesPage from './pages/InvoicesPage';
import AnalyticsPage from './pages/AnalyticsPage';
import InventoryPage from './pages/InventoryPage';
import BoothsPage from './pages/BoothsPage';
import CamerasPage from './pages/CamerasPage';
import ShiftsPage from './pages/ShiftsPage';
import MenuPage from './pages/MenuPage';
import BankSettingsPage from './pages/BankSettingsPage';
import UsersPage from './pages/UsersPage';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [appMode, setModeState] = useState<AppMode>(getAppMode());
  const [bootstrapping, setBootstrapping] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('pos');
  const [cameraBoothId, setCameraBoothId] = useState<number | null>(null);
  const [demoResetVersion, setDemoResetVersion] = useState(0);
  // Subscribe at app root so toggling VND <-> USD immediately updates all visible amounts
  useCurrency();

  async function fetchMe() {
    if (!getToken()) {
      setBootstrapping(false);
      return;
    }
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/me');
      setUser(res.user);
      setModeState(getAppMode());
    } catch {
      clearToken();
      setUser(null);
    } finally {
      setBootstrapping(false);
    }
  }

  useEffect(() => {
    fetchMe();
  }, []);

  function handleLoginSuccess(u: User, mode: AppMode) {
    setModeState(mode);
    setUser(u);
    setActiveTab(u.role === 'admin' ? 'analytics' : 'pos');
  }

  function handleLogout() {
    clearToken();
    setAppMode('production');
    setModeState('production');
    setUser(null);
  }

  async function handleResetDemo() {
    if (
      !confirm(
        'Reset toàn bộ dữ liệu Demo tạm (hoá đơn, tồn kho, menu, quầy, nhân sự, tài khoản QR) về trạng thái mẫu ban đầu?'
      )
    ) {
      return;
    }
    resetDemoData();
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/me');
      setUser(res.user);
      setDemoResetVersion((v) => v + 1);
    } catch {
      // Current demo user was a custom created user that no longer exists after reset
      clearToken();
      setUser(null);
    }
  }

  if (bootstrapping) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 text-stone-500 text-sm font-medium">
        Đang khởi động GB HotDog...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <Layout
      user={user}
      appMode={appMode}
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      onLogout={handleLogout}
      onPasswordChanged={fetchMe}
      onResetDemo={appMode === 'demo' ? handleResetDemo : undefined}
    >
      <div key={`${appMode}-${demoResetVersion}`} className="h-full">
        {activeTab === 'pos' && <PosPage user={user} />}
        {activeTab === 'invoices' && <InvoicesPage user={user} />}
        {activeTab === 'analytics' && user.role !== 'staff' && <AnalyticsPage user={user} />}
        {activeTab === 'inventory' && user.role !== 'staff' && <InventoryPage user={user} />}
        {activeTab === 'shifts' && <ShiftsPage user={user} />}
        {activeTab === 'booths' && user.role !== 'staff' && (
          <BoothsPage
            user={user}
            onOpenCamera={(boothId) => {
              setCameraBoothId(boothId);
              setActiveTab('cameras');
            }}
          />
        )}
        {activeTab === 'cameras' && user.role !== 'staff' && (
          <CamerasPage user={user} initialBoothId={cameraBoothId} />
        )}
        {activeTab === 'menu' && user.role === 'admin' && <MenuPage />}
        {activeTab === 'bank' && user.role === 'admin' && <BankSettingsPage />}
        {activeTab === 'users' && user.role === 'admin' && <UsersPage />}
      </div>
    </Layout>
  );
}
