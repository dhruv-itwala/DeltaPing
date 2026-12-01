import React from 'react';
import ReactDOM from 'react-dom/client';
import axios from 'axios';
import App from './App.jsx';
import './styles/globals.css';

const backendUrl = (import.meta.env.VITE_BACKEND_URL || '').replace(/\/+$/, '');
if (backendUrl) {
  axios.defaults.baseURL = backendUrl;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
