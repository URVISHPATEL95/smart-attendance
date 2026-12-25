import axios from 'axios'

const API = axios.create({ baseURL: 'http://localhost:8000', withCredentials: true })

export const login   = (password) => API.post('/auth/login', { password })
export const checkLogin = ()       => API.get('/auth/me')

// ── Students ──────────────────────────────────────────────────────────────────
export const getStudents      = (params = {}) => API.get('/students/', { params })
export const getStudent       = (id)          => API.get(`/students/${id}`)
export const createStudent    = (data)        => API.post('/students/', data)
export const updateStudent    = (id, data)    => API.put(`/students/${id}`, data)
export const deleteStudent    = (id)          => API.delete(`/students/${id}`)
export const uploadPhotos     = (id, files)   => {
  const form = new FormData()
  files.forEach(f => form.append('files', f))
  return API.post(`/students/${id}/upload-photos`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
}
export const getStudentAttendance = (id)      => API.get(`/students/${id}/attendance`)

// ── Lectures ──────────────────────────────────────────────────────────────────
export const getLectures      = (params = {}) => API.get('/lectures/', { params })
export const getOngoingLecture= ()            => API.get('/lectures/ongoing')
export const startLecture     = (data)        => API.post('/lectures/start-now', data)
export const stopLecture      = (id)          => API.post(`/lectures/${id}/stop`)
export const getLectureAttendance = (id)      => API.get(`/lectures/${id}/attendance`)

// ── Timetable ─────────────────────────────────────────────────────────────────
export const getTimetable     = (params = {}) => API.get('/timetable/', { params })
export const createSlot       = (data)        => API.post('/timetable/', data)
export const updateSlot       = (id, data)    => API.put(`/timetable/${id}`, data)
export const deleteSlot       = (id)          => API.delete(`/timetable/${id}`)
export const deleteDay        = (day)         => API.delete(`/timetable/day/${day}`)
export const toggleSlot       = (id)          => API.patch(`/timetable/${id}/toggle`)

// ── Reports ───────────────────────────────────────────────────────────────────
export const getReport        = (params = {}) => API.get('/reports/', { params })
export const getDashboardStats= ()            => API.get('/reports/dashboard-stats')
export const downloadPDF      = (params = {}) => {
  const q = new URLSearchParams(params).toString()
  window.open(`http://localhost:8000/reports/download/pdf?${q}`, '_blank')
}
export const downloadExcel    = (params = {}) => {
  const q = new URLSearchParams(params).toString()
  window.open(`http://localhost:8000/reports/download/excel?${q}`, '_blank')
}

// ── Camera ────────────────────────────────────────────────────────────────────
export const getCameraStatus  = ()            => API.get('/camera/status')
export const captureSnapshot  = ()            => API.post('/camera/snapshot')
export const getEngineStatus  = ()            => API.get('/engine/status')

export default API
