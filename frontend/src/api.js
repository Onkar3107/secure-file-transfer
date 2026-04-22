import axios from 'axios';

// Vite proxies /api and /auth to the backend server automatically
const api = axios.create({
    baseURL: ''
});

// Interceptor to add JWT token if it exists in local storage
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

export default api;
