import axios from 'axios'

export function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) return error.response?.data?.detail ?? 'The request could not be completed.'
  return error instanceof Error ? error.message : 'The request could not be completed.'
}
