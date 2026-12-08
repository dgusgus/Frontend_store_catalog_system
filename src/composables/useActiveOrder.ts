// src/composables/useActiveOrder.ts
// FIX: no llamar a /orders/my si el usuario no está autenticado.
// Antes: se ejecutaba en AppNavbar en TODAS las vistas, incluyendo
// /catalog sin sesión → 401 → fetcher redirigía a /login.

import { ref, computed } from 'vue'
import { ordersApi } from '../api/orders'
import type { Order } from '../api/orders'

const ORDER_DURATION_MS = 15 * 60 * 1000

// ── Singleton compartido entre todas las instancias del composable ─────────
let sharedActiveOrder  = ref<Order | null>(null)
let sharedPendingOrder = ref<Order | null>(null)
let sharedSeconds      = ref(0)
let sharedLoaded       = ref(false)
let tickInterval:  ReturnType<typeof setInterval> | null = null
let pollInterval:  ReturnType<typeof setInterval> | null = null

function computeSecondsLeft(order: Order): number {
  const createdAt = new Date(order.createdAt).getTime()
  const expiresAt = createdAt + ORDER_DURATION_MS
  return Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
}

function startTick() {
  if (tickInterval) return
  tickInterval = setInterval(() => {
    if (!sharedPendingOrder.value) {
      stopTick()
      sharedSeconds.value = 0
      return
    }
    const secs = computeSecondsLeft(sharedPendingOrder.value)
    sharedSeconds.value = secs
    if (secs <= 0) {
      stopTick()
      sharedPendingOrder.value = null
      sharedSeconds.value = 0
    }
  }, 1000)
}

function stopTick() {
  if (tickInterval) { clearInterval(tickInterval); tickInterval = null }
}

function startPoll() {
  if (pollInterval) return
  pollInterval = setInterval(() => refreshActiveOrder(), 30_000)
}

function stopPoll() {
  if (pollInterval) { clearInterval(pollInterval); pollInterval = null }
}

// ── FIX PRINCIPAL ──────────────────────────────────────────────────────────
// Verificar si hay token ANTES de llamar a la API.
// localStorage.getItem('accessToken') es síncrono y seguro de llamar
// en cualquier contexto, sin depender de Pinia para evitar dependencia circular.
function isAuthenticated(): boolean {
  return !!localStorage.getItem('accessToken')
}

async function refreshActiveOrder() {
  // Si no hay sesión, limpiar estado y no hacer ninguna petición
  if (!isAuthenticated()) {
    sharedActiveOrder.value  = null
    sharedPendingOrder.value = null
    sharedSeconds.value      = 0
    sharedLoaded.value       = true
    stopTick()
    stopPoll()
    return
  }

  try {
    const result = await ordersApi.getMyOrders()

    const active = result.items.find(
      o => o.status === 'PENDING' || o.status === 'CONFIRMED'
    ) ?? null

    sharedActiveOrder.value = active
    sharedLoaded.value      = true

    if (active?.status === 'PENDING') {
      const secs = computeSecondsLeft(active)
      if (secs > 0) {
        sharedPendingOrder.value = active
        sharedSeconds.value      = secs
        startTick()
      } else {
        sharedPendingOrder.value = null
        sharedSeconds.value      = 0
        stopTick()
      }
    } else {
      sharedPendingOrder.value = null
      sharedSeconds.value      = 0
      stopTick()
    }
  } catch {
    // Error de red u otro — no hacer nada, el estado queda como estaba
  }
}

// ── Reset completo — llamar al hacer logout ────────────────────────────────
export function resetActiveOrder() {
  sharedActiveOrder.value  = null
  sharedPendingOrder.value = null
  sharedSeconds.value      = 0
  sharedLoaded.value       = false
  stopTick()
  stopPoll()
}

export function useActiveOrder() {
  // Solo iniciar el polling si hay sesión activa
  if (!sharedLoaded.value && isAuthenticated()) {
    refreshActiveOrder()
    startPoll()
  } else if (!isAuthenticated()) {
    // Sin sesión: marcar como cargado con estado vacío
    sharedLoaded.value = true
  }

  const activeOrder    = computed(() => sharedActiveOrder.value)
  const pendingOrder   = computed(() => sharedPendingOrder.value)
  const hasPending     = computed(() => !!sharedActiveOrder.value)
  const canCreateOrder = computed(() => !hasPending.value)

  const hasTimer      = computed(() => !!sharedPendingOrder.value && sharedSeconds.value > 0)
  const secondsLeft   = computed(() => sharedSeconds.value)

  const formattedTime = computed(() => {
    const m = Math.floor(sharedSeconds.value / 60)
    const s = sharedSeconds.value % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  })

  const urgency = computed((): 'normal' | 'warning' | 'critical' => {
    if (sharedSeconds.value <= 60)  return 'critical'
    if (sharedSeconds.value <= 180) return 'warning'
    return 'normal'
  })

  const progressPercent = computed(() =>
    hasTimer.value ? (sharedSeconds.value / (15 * 60)) * 100 : 0
  )

  function setActiveOrder(order: Order) {
    sharedActiveOrder.value = order
    sharedLoaded.value      = true
    if (order.status === 'PENDING') {
      sharedPendingOrder.value = order
      sharedSeconds.value      = computeSecondsLeft(order)
      startTick()
    }
    // Iniciar el polling si aún no está corriendo
    startPoll()
  }

  function clearActiveOrder() {
    sharedActiveOrder.value  = null
    sharedPendingOrder.value = null
    sharedSeconds.value      = 0
    stopTick()
  }

  return {
    activeOrder, pendingOrder,
    hasPending, canCreateOrder,
    hasTimer, secondsLeft,
    formattedTime, urgency, progressPercent,
    setActiveOrder, clearActiveOrder,
    refreshActiveOrder,
  }
}