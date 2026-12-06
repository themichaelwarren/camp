
import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/app.css';
import App from './App';
import TooltipLayer from './components/TooltipLayer';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
    <TooltipLayer />
  </React.StrictMode>
);
