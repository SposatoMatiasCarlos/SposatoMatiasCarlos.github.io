import { startTransition, Suspense, useState, ViewTransition } from 'react';
import BackButton from './components/BackButton/BackButton.jsx';
import ErrorBoundary from './components/ErrorBoundary/ErrorBoundary.jsx';
import Home from './pages/Home/Home.jsx';
import Bkch from './pages/Bkch/Bkch.jsx';
import FcppLeases from './pages/FcppLeases/FcppLeases.jsx';

function App() {
  const [page, showPage] = useState('Home');
  const setPage = next => startTransition(() => showPage(next)); // da una pagina all'altra in dissolvenza

  const renderPage = () => {
    switch (page) {
      case 'Home': return <Home setPage={setPage} />;
      case 'Bkch': return <Bkch />;
      case 'FcppLeases': return <FcppLeases />;
      default:     return <Home setPage={setPage} />;
    }
  };

  return (
    <>
      {page !== 'Home' && (
        <ViewTransition>
          <BackButton onClick={() => setPage('Home')} />
        </ViewTransition>
      )}
      <ErrorBoundary resetKey={page}>
        <Suspense fallback={null}>
          <ViewTransition key={page}>{renderPage()}</ViewTransition>
        </Suspense>
      </ErrorBoundary>
    </>
  );
}

export default App;
