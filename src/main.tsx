import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
import './chapter.css';
import './labs/labs-base.css';

const container = document.getElementById('root');
if (container) {
  ReactDOM.createRoot(container).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
