import axios from 'axios'

// Same origin in production; the Vite dev server proxies /api (see vite.config.js).
// Set VITE_API_URL only when the API is hosted separately.
const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL || ''}/api`
})

export const errorMessage = (error, fallback = 'Request failed') =>
  error?.response?.data?.error || (error?.request ? 'Cannot reach the server. Is the backend running?' : fallback)

const params = ({ asOf, from, campaignId } = {}) => ({
  ...(asOf ? { asOf } : {}),
  ...(from ? { from } : {}),
  ...(campaignId ? { campaigns: campaignId } : {})
})

const data = (promise) => promise.then((response) => response.data)

export const getMeta = () => data(api.get('/meta'))
export const getDashboard = (filters) => data(api.get('/dashboard', { params: params(filters) }))
export const getReallocation = (query) => data(api.get('/reallocation', { params: query }))
export const getOperational = (filters) => data(api.get('/operational', { params: params(filters) }))
export const getPlan = () => data(api.get('/plan'))
export const saveSettings = (settings) => data(api.put('/settings', settings))
export const resetSettings = () => data(api.post('/settings/reset'))
export const getCampaigns = () => data(api.get('/campaigns'))
export const createCampaign = (campaign) => data(api.post('/campaigns', campaign))
export const updateCampaign = (id, updates) => data(api.put(`/campaigns/${id}`, updates))
export const deleteCampaign = (id) => data(api.delete(`/campaigns/${id}`))
export const loadDemo = (kind, replace = false) => data(api.post('/demo', { kind, replace }))
export const getTasks = () => data(api.get('/tasks'))
export const createTask = (task) => data(api.post('/tasks', task))
export const updateTask = (id, updates) => data(api.put(`/tasks/${id}`, updates))
export const deleteTask = (id) => data(api.delete(`/tasks/${id}`))
export const askAnalyst = (payload) => data(api.post('/ai/chat', payload))
export const confirmProposal = (id, edits = {}) => data(api.post(`/ai/proposals/${id}/confirm`, edits))
export const cancelProposal = (id) => data(api.post(`/ai/proposals/${id}/cancel`))
