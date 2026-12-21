import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios'

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api' })

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('access_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Cache only read-mostly collections. Lecture sessions and identity checks always go to the server.
const reference = /^\/(departments|academic-years|semesters|divisions|subjects|faculty-assignments|admin\/faculty|admin\/hods|hod\/faculty|students|timetable|timetable\/slots|batches)$/
const summaries = /^\/(admin\/dashboard|hod\/dashboard|faculty\/timetable|faculty\/history|faculty\/reports)$/
type Entry = { promise: Promise<AxiosResponse<unknown>>; expires: number }
const reads = new Map<string, Entry>()
const get = api.get.bind(api)

export function clearReadCache() { reads.clear() }

api.get = function<T = unknown, R = AxiosResponse<T>, D = unknown>(url: string, config?: AxiosRequestConfig<D>): Promise<R> {
  const ttl = reference.test(url) ? 30_000 : summaries.test(url) ? 10_000 : 0
  const token = sessionStorage.getItem('access_token')
  if (!ttl || !token || config?.signal || config?.cancelToken) return get<T, R, D>(url, config) as unknown as Promise<R>
  const key = JSON.stringify([token, url, config?.params ?? null])
  const existing = reads.get(key)
  if (existing && existing.expires > Date.now()) return existing.promise as Promise<R>
  const entry: Entry = { promise: Promise.resolve(null as unknown as AxiosResponse<unknown>), expires: Infinity }
  entry.promise = get<unknown>(url, config).then(response => {
    entry.expires = Date.now() + ttl
    return response
  }).catch(error => {
    if (reads.get(key) === entry) reads.delete(key)
    throw error
  })
  if (reads.size >= 150) reads.delete(reads.keys().next().value!)
  reads.set(key, entry)
  return entry.promise as Promise<R>
}

api.interceptors.response.use(response => {
  if (response.config.method && !['get', 'head', 'options'].includes(response.config.method.toLowerCase())) clearReadCache()
  return response
})
