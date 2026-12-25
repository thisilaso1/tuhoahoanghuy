import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/layout/Header';
import { DaoSiDonate } from './components/views/DaoSiDonate';
import { Footer } from './components/layout/Footer';
import { AccountView } from './components/views/AccountView';
import { ChartCreationView } from './components/views/ChartCreationView';
import { LandingView } from './components/views/LandingView';
import { MenhBanView } from './components/views/MenhBanView';
import { ThienCoView } from './components/views/ThienCoView';
import { TuHoaView } from './components/views/TuHoaView';
import { KinhDichView } from './components/views/KinhDichView';
import { VanHanView } from './components/views/VanHanView';
import { ThuCacView } from './components/views/ThuCacView';
import { HoSoView } from './components/views/HoSoView';
import { CaiDatView } from './components/views/CaiDatView';
import { LimitCalendarView } from './components/views/LimitCalendarView';
import { NhatHanView } from './components/views/NhatHanView';
import { MaiHoaView } from './components/views/MaiHoaView';
import { ForumView } from './components/views/ForumView';
import { BookReaderView } from './components/views/BookReaderView';

const MainRouter: React.FC = () => {
  const { currentRoute, authenticatedUser } = useApp();

  const renderCurrentView = () => {
    switch (currentRoute) {
      case '/':
        return <LandingView />;
      case '/dang-nhap':
        return <AccountView key="login" mode="login" />;
      case '/dang-ky':
        return <AccountView key="register" mode="register" />;
      case '/la-so':
        return <ChartCreationView />;
      case '/menh-ban':
        return <MenhBanView />;
      case '/thien-co':
        return <ThienCoView />;
      case '/tu-hoa':
        return <TuHoaView />;
      case '/kinh-dich':
        return <KinhDichView />;
      case '/van-han':
        return <VanHanView />;
      case '/thu-cac':
        return <ThuCacView />;
      case '/ho-so':
        return authenticatedUser ? <HoSoView /> : <AccountView key="profile-login" mode="login" />;
      case '/cai-dat':
        return <CaiDatView />;
      case '/lich-ung-han':
        return <LimitCalendarView />;
      case '/nhat-han':
        return <NhatHanView />;
      case '/gieo-que':
        return <MaiHoaView />;
      case '/dien-dan':
        return <ForumView />;
      case '/doc-sach':
        return <BookReaderView />;
      default:
        return <LandingView />;
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-stone-200">
      <Header />
      <main className="flex-1">
        {renderCurrentView()}
      </main>
      <Footer />
      <DaoSiDonate />
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
}

export default App;
