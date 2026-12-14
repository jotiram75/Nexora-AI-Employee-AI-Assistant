import axios from 'axios';

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const API_BASE_URL = `${API_ORIGIN}/api`;

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

async function streamSSE(url, body, onEvent, signal = null) {
    const token = localStorage.getItem('accessToken');
    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
        signal,
    });
    if (!res.ok || !res.body) {
        throw new Error(`Stream request failed (${res.status})`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() || '';
        for (const frame of frames) {
            const lines = frame.split(/\r?\n/);
            let eventType = 'message';
            let dataStr = '';
            for (const line of lines) {
                if (line.startsWith('event:')) eventType = line.slice(6).trim();
                if (line.startsWith('data:')) dataStr += line.slice(5).trim();
            }
            if (dataStr) {
                try {
                    onEvent(eventType, JSON.parse(dataStr));
                } catch {
                    onEvent(eventType, { text: dataStr });
                }
            }
        }
    }
}

export const authAPI = {
    getConfig: () => handle(api.get('/auth/config')),
    checkUsernameAvailable: (username) => handle(api.get('/auth/username-available', { params: { username } })),
    register: (data) => handle(api.post('/auth/register', data)),
    login: (data) => handle(api.post('/auth/login', data)),
    refresh: (refreshToken) => handle(api.post('/auth/refresh', { refreshToken })),
    logout: (refreshToken) => handle(api.post('/auth/logout', { refreshToken })),
    forgotPassword: (email) => handle(api.post('/auth/forgot', { email })),
    resetPassword: (data) => handle(api.post('/auth/reset', data)),
    changePassword: (data) => handle(api.post('/auth/change-password', data)),
    googleSignIn: (data) => handle(api.post('/auth/google', data)),
};

export const departmentsAPI = {
    list: () => handle(api.get('/departments')),
};

export const statusAPI = {
    getStatus: (userId) => handle(api.get('/status', { params: { userId } })),
};

export const agentAPI = {
    streamMessage: (userId, message, onEvent, sessionId = null, signal = null) =>
        streamSSE(`${API_BASE_URL}/agent/message`, { userId, message, session_id: sessionId }, onEvent, signal),
    approveStep: (stepId, editedArgs, onEvent) =>
        streamSSE(`${API_BASE_URL}/agent/steps/${stepId}/approve`, editedArgs || {}, onEvent),
    rejectStep: (stepId, onEvent) =>
        streamSSE(`${API_BASE_URL}/agent/steps/${stepId}/reject`, {}, onEvent),
    undoStep: (stepId) => handle(api.post(`/agent/steps/${stepId}/undo`)),
    listSessions: (userId) => handle(api.get('/agent/sessions', { params: { userId } })),
    getSession: (id) => handle(api.get(`/agent/sessions/${id}`)),
    deleteSession: (id) => handle(api.delete(`/agent/sessions/${id}`)),
    cancelRun: (runId) => handle(api.post(`/agent/runs/${runId}/cancel`)),
    listPendingSteps: (userId) => handle(api.get('/agent/steps/pending', { params: { userId } })),
};

export const integrationsAPI = {
    list: (userId) => handle(api.get('/integrations', { params: { userId } })),
    getAuthUrl: (provider, userId, scopes = '') =>
        handle(api.get(`/integrations/${provider}/auth-url`, { params: { userId, scopes } })),
    connectWithToken: (provider, userId, token, account = null) =>
        handle(api.post(`/integrations/${provider}/token`, { userId, token, account })),
    disconnect: (provider, userId) => handle(api.delete(`/integrations/${provider}`, { params: { userId } })),
    registerMcp: (data) => handle(api.post('/integrations/mcp', data)),
    listMcp: (userId) => handle(api.get('/integrations/mcp', { params: { userId } })),
    deleteMcp: (id) => handle(api.delete(`/integrations/mcp/${id}`)),
};

export const auditAPI = {
    list: (userId, provider = '') => handle(api.get('/audit', { params: { userId, provider } })),
};

export const workflowsAPI = {
    list: (userId) => handle(api.get('/workflows', { params: { userId } })),
    create: (data) => handle(api.post('/workflows', data)),
    update: (id, data) => handle(api.put(`/workflows/${id}`, data)),
    delete: (id) => handle(api.delete(`/workflows/${id}`)),
    runNow: (id) => handle(api.post(`/workflows/${id}/run`)),
};

export const adminAPI = {
    listProviders: () => handle(api.get('/admin/integrations')),
    toggleDepartment: (data) => handle(api.post('/admin/integrations/department', data)),
    listOrgMcp: () => handle(api.get('/admin/mcp')),
    addOrgMcp: (data) => handle(api.post('/admin/mcp', data)),
    listOrgAudit: () => handle(api.get('/admin/audit')),
};

const handle = async (promise) => {
    try {
        const res = await promise;
        return res.data;
    } catch (err) {
        const data = err?.response?.data;
        const message = data?.message || data?.error || err.message || 'Request failed';
        const error = new Error(message);
        error.code = data?.code;
        error.fields = data?.fields;
        error.requestId = data?.requestId;
        error.retryAfterSec = data?.retryAfterSec;
        error.status = err?.response?.status;
        throw error;
    }
};

api.interceptors.response.use(
    (res) => res,
    async (err) => {
        const original = err.config;
        if (err?.response?.status === 401 && !original?._retry && !original?.url?.includes('/auth/')) {
            const refreshToken = localStorage.getItem('refreshToken');
            if (refreshToken) {
                original._retry = true;
                try {
                    const refreshRes = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken });
                    if (refreshRes.data?.accessToken) {
                        localStorage.setItem('accessToken', refreshRes.data.accessToken);
                        if (refreshRes.data.refreshToken) {
                            localStorage.setItem('refreshToken', refreshRes.data.refreshToken);
                        }
                        original.headers.Authorization = `Bearer ${refreshRes.data.accessToken}`;
                        return api(original);
                    }
                } catch {
                    localStorage.removeItem('accessToken');
                    localStorage.removeItem('refreshToken');
                    localStorage.removeItem('user');
                    window.dispatchEvent(new CustomEvent('auth:expired'));
                }
            }
        }
        return Promise.reject(err);
    }
);

export const userAPI = {
    createUser: (data) => handle(api.post('/users', data)),
    getAllUsers: () => handle(api.get('/users')),
    getUserById: (id) => handle(api.get(`/users/${id}`)),
    getUserByUsername: (username) => handle(api.get(`/users/username/${encodeURIComponent(username)}`)),
    updateUser: (id, data) => handle(api.put(`/users/${id}`, data)),
    updatePreferences: (id, data) => handle(api.put(`/users/${id}/preferences`, data)),
    recordLogin: (id) => handle(api.post(`/users/${id}/login`)),
};

export const enhancedChatAPI = {
    // Enhanced contextual chat
    sendContextualMessage: (data) => {
        console.log('📤 [API] Sending contextual message:', JSON.stringify(data, null, 2));



        // 🔴 DEBUG - Check what's actually in data
        console.log('📤 [API] Data.userId:', data.userId);
        console.log('📤 [API] Data.user_id:', data.user_id);
        console.log('📤 [API] Full data object:', JSON.stringify(data, null, 2));

        // 🔴 FORCE userId to be a string, even if it's undefined
        const userId = String(data.user_id || data.userId || '');

        if (!userId || userId === 'undefined' || userId === 'null') {
            console.error('❌ [API] ERROR: Invalid userId:', userId);
            throw new Error('Valid User ID is required');
        }
        // 🔴 FIX - Make sure we have the userId
        if (!data.userId && !data.user_id) {
            console.error('❌ [API] ERROR: userId is missing!', data);
            throw new Error('User ID is required. Received data: ' + JSON.stringify(data));
        }

        // 🔴 NORMALIZE - Use consistent field names
        const requestData = {
            query: data.query || '',
            user_id: data.user_id || data.userId || '',  // Make sure it's not undefined
            include_app_data: data.include_app_data !== false,
            include_knowledge_base: data.include_knowledge_base !== false,
            max_tokens: data.max_tokens || 2000
        };

        return handle(api.post('/enhanced-chat/contextual-message', requestData));
    },


    // Get contextual suggestions
    getSuggestions: (userId, context = null) => {
        console.log('📤 Getting suggestions for user:', userId);
        return handle(api.get(`/enhanced-chat/suggestions/${userId}`, { params: { context } }));
    },

    // Index app data
    indexAppData: (data) => handle(api.post('/enhanced-chat/index-app-data', data)),

    // Clear app data
    clearAppData: (userId) => handle(api.delete(`/enhanced-chat/clear-app-data/${userId}`)),

    // RAG health check
    getRagHealth: () => handle(api.get('/enhanced-chat/rag-health')),
};

export const chatAPI = {
    sendMessage: ({ userId, message, useEnhanced = true }) => {
        if (useEnhanced) {
            return handle(api.post('/enhanced-chat/contextual-message', {
                query: message,
                userId: userId,
                includeAppData: true,
                includeKnowledgeBase: true,
                maxTokens: 2000
            }));
        } else {
            return handle(api.post('/chat/message', { userId, message }));
        }
    },
    getChatHistory: (userId) => handle(api.get(`/chat/history/${userId}`)),
    getRecentChatHistory: (userId, limit = 10) => handle(api.get(`/chat/history/${userId}/recent`, { params: { limit } })),
    getEmailHelp: (data) => handle(api.post('/chat/email-help', data)), // NEW
};

export const gamificationAPI = {
    getUserStats: (userId) => handle(api.get(`/gamification/users/${userId}/stats`)),
    getUserAchievements: (userId) => handle(api.get(`/gamification/users/${userId}/achievements`)),
    getCompletedAchievements: (userId) => handle(api.get(`/gamification/users/${userId}/achievements/completed`)),
    getAllAchievements: () => handle(api.get('/gamification/achievements')),
    getLeaderboard: (userId = null, department = null) =>
        handle(api.get('/gamification/leaderboard', { params: { ...(userId ? { userId } : {}), ...(department ? { department } : {}) } })),
};

export const recommendationAPI = {
    generateRecommendations: (userId) => handle(api.post(`/recommendations/users/${userId}/generate`)),
    getRecommendations: (userId) => handle(api.get(`/recommendations/users/${userId}`)),
    dismissRecommendation: (recId) => handle(api.post(`/recommendations/${recId}/dismiss`)),
    startLearningSkill: (userId, skillId) => handle(api.post(`/recommendations/users/${userId}/skills/${skillId}/start`)),
    getUserSkills: (userId) => handle(api.get(`/recommendations/users/${userId}/skills`)),
    updateProficiency: (userId, skillId, proficiency) => handle(api.put(`/recommendations/users/${userId}/skills/${skillId}/proficiency`, { proficiency })),
    getAllSkills: () => handle(api.get('/recommendations/skills')),
};
export const googleAPI = {
    getAuthUrl: (userId) => handle(api.get(`/google/auth-url`, { params: { userId } })),
    getCriticalDigest: (userId, tz = null, lang = null) =>
        handle(api.get(`/google/critical-digest`, { params: { userId, ...(tz ? { tz } : {}), ...(lang ? { lang } : {}) } })),
    createEvent: (data) => handle(api.post('/google/calendar/events', data)),
    updateEvent: (data) => handle(api.put('/google/calendar/events', data)),
    deleteEvent: (userId, eventId) => handle(api.delete(`/google/calendar/events/${userId}/${eventId}`)),
    getUserEvents: (userId) => handle(api.get(`/google/calendar/events/${userId}`)),
    getUpcomingEvents: (userId, days = 7) => handle(api.get(`/google/calendar/events/${userId}/upcoming`, { params: { days } })),
};



export const taskAPI = {
    createTask: (data) => handle(api.post('/tasks', data)),
    getUserTasks: (userId, completed = null) => handle(api.get(`/tasks/${userId}`, { params: { completed } })),
    completeTask: (taskId) => handle(api.post(`/tasks/${taskId}/complete`)),
    deleteTask: (taskId) => handle(api.delete(`/tasks/${taskId}`)),
    updateTask: (taskId, data) => handle(api.put(`/tasks/${taskId}`, data)), // ✅ ADD THIS LINE
    getTaskCount: (userId, completed = null) => handle(api.get(`/tasks/${userId}/count`, { params: { completed } })),
};
