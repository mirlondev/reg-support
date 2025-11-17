import axios from "axios";

const API_BASE_URL = "https://backend-support-production.up.railway.app/api";
//const API_BASE_URL = "http://127.0.0.1:8000/api";

const api = axios.create({
  baseURL: API_BASE_URL,
});

// Store tokens in memory
let accessToken = null;
let refreshToken = null;
let isRefreshing = false;
let failedQueue = [];

// Process queued requests after token refresh
const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Function to set tokens (called by AuthContext)
export const setTokens = (access, refresh) => {
  accessToken = access;
  refreshToken = refresh;
};

// Function to clear tokens (called by AuthContext)
export const clearTokens = () => {
  accessToken = null;
  refreshToken = null;
  isRefreshing = false;
  failedQueue = [];
};

// Function to get current access token
export const getAccessToken = () => accessToken;
export const getRefreshToken = () => refreshToken;

// Request interceptor - Add trailing slash and auth token
api.interceptors.request.use(
  (config) => {
    // Add trailing slash if not present
    if (config.url && !config.url.endsWith('/')) {
      config.url += '/';
    }
    
    // Add authorization header
    if (accessToken && config.headers) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - Handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Avoid infinite loops
    if (originalRequest._retry) {
      clearTokens();
      // Clear storage
      [localStorage, sessionStorage].forEach((storage) => {
        storage.removeItem("accessToken");
        storage.removeItem("refreshToken");
        storage.removeItem("user");
      });
      window.location.href = "/login";
      return Promise.reject(error);
    }

    // Handle 401 errors with refresh token
    if (error.response?.status === 401 && refreshToken && !originalRequest._retry) {
      
      // If already refreshing, queue this request
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Refresh the token
        const res = await axios.post(`${API_BASE_URL}/auth/refresh/`, {
          refresh: refreshToken,
        });

        const newAccessToken = res.data.access;
        
        // Update tokens in memory
        accessToken = newAccessToken;
        
        // Update tokens in storage
        const storage = localStorage.getItem("accessToken") 
          ? localStorage 
          : sessionStorage;
        
        if (storage) {
          storage.setItem("accessToken", newAccessToken);
        }

        // Process queued requests
        processQueue(null, newAccessToken);

        // Retry original request
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
        
      } catch (refreshError) {
        // Refresh failed - logout user
        processQueue(refreshError, null);
        clearTokens();
        
        [localStorage, sessionStorage].forEach((storage) => {
          storage.removeItem("accessToken");
          storage.removeItem("refreshToken");
          storage.removeItem("user");
        });
        
        window.location.href = "/login";
        return Promise.reject(refreshError);
        
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: (credentials) => api.post("/auth/login", credentials),
  refresh: (refresh) => api.post("/auth/refresh", { refresh }),
  me: () => api.get("/auth/me"),
  logout: () => api.post("/auth/logout"),
};

// Tickets API
export const ticketsAPI = {
  getAll: () => api.get("/tickets"),
  create: (ticket) => {
    const isFormData = ticket instanceof FormData;
    return api.post("/tickets", ticket, {
      headers: isFormData
        ? { "Content-Type": "multipart/form-data" }
        : { "Content-Type": "application/json" },
    });
  },
  getById: (id) => api.get(`/tickets/${id}`),
  update: (id, ticket) => api.patch(`/tickets/${id}`, ticket),
  delete: (id) => api.delete(`/tickets/${id}`),
  assign: (ticketId, techId) =>
    api.post(`/tickets/${ticketId}/assign`, { technician_id: techId }),
  closeTicket: (id, report) => api.post(`/tickets/${id}/close`, { report }),
};

// Clients API
export const clientsAPI = {
  getAll: () => api.get("/clients"),
  create: (client) => api.post("/clients", client),
  update: (id, client) => api.put(`/clients/${id}`, client),
  delete: (id) => api.delete(`/clients/${id}`),
};

// Technicians API
export const techniciansAPI = {
  getAll: () => api.get("/technicians"),
  create: (tech) => api.post("/technicians", tech),
  update: (id, tech) => api.put(`/technicians/${id}`, tech),
  delete: (id) => api.delete(`/technicians/${id}`),
  getActiveTechniciansCount: () => api.get('/active-technicians-stats'),
};

// Interventions API
export const interventionsAPI = {
  getById: (id) => api.get(`/interventions/${id}`),
  getAll: () => api.get("/interventions"),
  getByTicketId: (ticketId) => api.get(`/interventions/?ticket=${ticketId}`),
  create: (intervention) => api.post("/interventions", intervention),
  update: (id, intervention) => api.put(`/interventions/${id}`, intervention),
  delete: (id, intervention) => api.delete(`/interventions/${id}`, intervention),
};

// Users API
export const usersAPI = {
  getProfile: () => api.get("/profile"),
  updateProfile: (data) => api.patch("/profile", data),
  uploadAvatar: (formData) =>
    api.post("/profile/avatar", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
  changePassword: (data) => api.post("/profile/change-password", data),
  getAll: () => api.get("/users"),
  getById: (id) => api.get(`/users/${id}`),
  delete: (id) => api.delete(`/users/${id}`),
  update: (id, data) => api.patch(`/users/${id}`, data, {
    headers: {
      'Content-Type': 'multipart/form-data',
    }}),
  create: (data) => api.post('/users', data, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  }),
};

export const ratingsAPI = {
  rateTechnician: (technicianId, data) => api.post(`/technicians/${technicianId}/ratings`, data),
  getClientRatings: (clientId) => api.get(`/clients/${clientId}/ratings`),
  rateClient: (clientId, data) => api.post(`/clients/${clientId}/ratings`, data),
  getUserRatings: () => api.get('/user-ratings'),
  canRateTechnician: (technicianId) => api.get(`/technicians/${technicianId}/can-rate`),
  canRateClient: (clientId) => api.get(`/clients/${clientId}/can-rate`),
  getTechnicianRatings: (technicianId) => {
    return api.get(`/technicians/${technicianId}/ratings`);
  },
};

export const exportAPI = {
  export: (format, filters = {}) => {
    const params = new URLSearchParams();
    if (filters.status) params.append('status', filters.status);
    if (filters.priority) params.append('priority', filters.priority);
    return api.get(`/tickets/export/${format}/?${params.toString()}`, {
      responseType: 'blob'
    });
  },
};

export const reportAPI = {
  getInterventionPDF: (interventionId) => {
    return api.get(`/interventions/${interventionId}/export/pdf`, {
      responseType: 'blob'
    });
  },
  getMonthlyReport: (month, year) => {
    const params = new URLSearchParams();
    if (month) params.append('month', month);
    if (year) params.append('year', year);
    return api.get(`/interventions/monthly-report/excel/?${params.toString()}`, {
      responseType: 'blob'
    });
  }
};

export const whatsappAPI = {
  sendToClient: (ticketId, message) =>
    api.post(`/tickets/${ticketId}/send-to-client`, { content: message }),
  sendToTechnician: (ticketId, message) =>
    api.post(`/tickets/${ticketId}/send-to-technician`, { content: message }),
  getMessageHistory: (ticketId) =>
    api.get(`/tickets/${ticketId}/whatsapp-messages`),
  getMessageStatus: (messageId) =>
    api.get(`/messages/${messageId}/status`),
  sendMessage: (ticketId, message) =>
    api.post(`/tickets/${ticketId}/send-whatsapp`, { content: message }),
  checkConfig: () => api.get('/whatsapp/config'),
};

export const notificationsAPI = {
  getAll: () => api.get("/notifications"),
  markAsRead: (id) => api.patch(`/notifications/${id}`, { is_read: true }),
  markAllAsRead: () => api.post("/notifications/mark-all-read"),
  getUnread: () => api.get("/notifications/unread"),
  getUnreadCount: () => api.get("/notifications/stats"),
};

export const proceduresAPI = {
  getAll: (params) => {
    return api.get('/procedures', { params });
  },
  getById: (id) => {
    return api.get(`/procedures/${id}`);
  },
  create: (data) => {
    return api.post('/procedures', data);
  },
  update: (id, data) => {
    return api.patch(`/procedures/${id}`, data);
  },
  delete: (id) => {
    return api.delete(`/procedures/${id}`);
  },
  getImages: (procedureId) => {
    const params = procedureId ? { procedure_id: procedureId } : {};
    return api.get('/procedures/images', { params });
  },
  uploadImage: (formData) => {
    return api.post('/procedures/upload_image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  deleteImage: (imageId) => {
    return api.delete(`/procedures/images/${imageId}`);
  },
  getAttachments: (procedureId) => {
    const params = procedureId ? { procedure_id: procedureId } : {};
    return api.get('/procedures/attachments', { params });
  },
  uploadAttachment: (formData) => {
    return api.post('/procedures/upload_attachment', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  deleteAttachment: (attachmentId) => {
    return api.delete(`/procedures/attachments/${attachmentId}`);
  },
  getTags: () => {
    return api.get('/procedures/tags');
  },
  createTag: (data) => {
    return api.post('/procedures/tags', data);
  },
  getMediaUrl: (fileType, fileId) => {
    return `${API_BASE_URL}/procedures/media/${fileType}/${fileId}/`;
  },
  bulkUploadImages: async (procedureId, files) => {
    const uploadPromises = files.map(file => {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('procedure_id', procedureId);
      return proceduresAPI.uploadImage(formData);
    });
    const responses = await Promise.all(uploadPromises);
    return responses.map(response => response.data);
  },
  processContentImages: async (content, procedureId) => {
    let processedContent = content;
    const dataUrlRegex = /<img[^>]+src="data:image\/[^;]+;base64,[^"]+"/g;
    const matches = content.match(dataUrlRegex);
    if (matches && matches.length > 0) {
      console.log(`Found ${matches.length} embedded images to process`);
    }
    return processedContent;
  },
  downloadAttachment: (attachmentId, filename) => {
    const url = proceduresAPI.getMediaUrl('attachment', attachmentId);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },
  search: (query, filters) => {
    const params = {
      search: query,
      ...filters,
      tags: filters?.tags?.join(','),
    };
    return api.get('/procedures', { params });
  },
  incrementView: (id) => {
    return proceduresAPI.getById(id);
  },
  exportProcedure: (id, format = 'json') => {
    return api.get(`/procedures/${id}/export`, {
      params: { format },
      responseType: format === 'json' ? 'json' : 'blob',
    });
  },
  interaction: (procedureId, data) => {
    return api.post(`/procedures/${procedureId}/interaction`, data);
  },
  importProcedure: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/procedures/import', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
};

export default api;