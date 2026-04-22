import React, { useState } from 'react';
import Auth from './components/Auth';
import Dashboard from './components/Dashboard';
import './index.css';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(!!localStorage.getItem('token'));

  const handleLogout = () => {
    localStorage.removeItem('token');
    setIsAuthenticated(false);
  };

  return (
    <>
      <div className="background-blobs">
        <div className="blob blob-1"></div>
        <div className="blob blob-2"></div>
      </div>

      <div className="container">
        <header>
          <h1>SFT <span>Secure</span></h1>
          <p>End-to-End Encrypted File Transfer</p>
          {isAuthenticated && (
            <button className="secondary-btn" onClick={handleLogout} style={{ marginTop: '1rem' }}>
              Logout
            </button>
          )}
        </header>

        <main id="app-content">
          {!isAuthenticated ? (
            <Auth onAuthenticated={() => setIsAuthenticated(true)} />
          ) : (
            <Dashboard />
          )}
        </main>
      </div>
    </>
  );
}

export default App;
