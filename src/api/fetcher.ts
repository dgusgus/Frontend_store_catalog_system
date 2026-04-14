// src/api/fetcher.ts
// REEMPLAZA el archivo completo existente

import type { ApiError } from '../types'

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

function getToken(): string | null {
  return localStorage.getItem('accessToken')
}

function getRefreshToken(): string | null {
  return localStorage.getItem('refreshToken')
}

function clearSession(): void {
  localStorage.removeItem('accessToken')
  localStorage.removeItem('refreshToken')
}

export class ApiRequestError extends Error {
  public readonly statusCode: number
  public readonly code: string | undefined

  constructor(statusCode: number, code: string | undefined, message: string) {
    super(message)
    this.name = 'ApiRequestError'
    this.statusCode = statusCode
    this.code = code
  }
}

interface FetcherOptions extends RequestInit {
  auth?: boolean
}

// ── Mutex para refresh ────────────────────────────────────────────────────
// Evita que dos peticiones simultáneas llamen a /auth/refresh dos veces.
// La segunda espera el resultado de la primera.
let refreshPromise: Promise<string | null> | null = null

async function tryRefreshToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise

  const refreshToken = getRefreshToken()
  if (!refreshToken) return null

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ refreshToken }),
      })

      if (!res.ok) {
        clearSession()
        return null
      }

      const data = await res.json() as { accessToken: string; refreshToken: string }
      localStorage.setItem('accessToken',  data.accessToken)
      localStorage.setItem('refreshToken', data.refreshToken)
      return data.accessToken
    } catch {
      // Error de red — no limpiar sesión, puede ser temporal
      return null
    } finally {
      refreshPromise = null
    }
  })()

  return refreshPromise
}

export async function fetcher<T>(
  path: string,
  options: FetcherOptions = {},
): Promise<T> {
  const { auth = false, ...init } = options

  // Función interna que construye y ejecuta el request
  async function doRequest(token: string | null): Promise<Response> {
    const headers = new Headers(init.headers)
    headers.set('Content-Type', 'application/json')

    if (auth && token) {
      headers.set('Authorization', `Bearer ${token}`)
    }

    return fetch(`${BASE_URL}${path}`, { ...init, headers })
  }

  let response = await doRequest(auth ? getToken() : null)

  // 204 No Content — no intentar parsear JSON
  if (response.status === 204) return undefined as T

  // ── LA CORRECCIÓN CRÍTICA ──────────────────────────────────────────────
  // ANTES (código original):
  //   if (response.status === 401) { ... window.location.href = '/login' }
  //   → Redirigía con CUALQUIER 401, incluso en rutas públicas como /catalog
  //
  // AHORA:
  //   Solo actúa en 401 si la petición requería autenticación (auth: true).
  //   Las rutas públicas reciben el 401 como un error normal sin redirección.
  if (response.status === 401 && auth) {
    // Intentar renovar el token silenciosamente
    const newToken = await tryRefreshToken()

    if (newToken) {
      // Token renovado — reintentar la petición original
      response = await doRequest(newToken)
    } else {
      // No se pudo renovar — sesión realmente expirada, redirigir a login
      clearSession()
      window.location.href = '/login'
      // Cortar la cadena de promesas — esta promesa nunca resuelve
      return new Promise<never>(() => {})
    }
  }

  const data = await response.json()

  if (!response.ok) {
    const err = data as ApiError
    throw new ApiRequestError(response.status, err.code, err.error)
  }

  return data as T
}