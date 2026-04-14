<!-- src/views/admin/AdminReportsView.vue -->
<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { reportsApi }  from '../../api/reports'
import type { ReportData, ReportFilters } from '../../api/reports'

// ── Estado ─────────────────────────────────────────────────────────────────
const loading = ref(false)
const error   = ref<string | null>(null)
const data    = ref<ReportData | null>(null)

// ── Filtros ────────────────────────────────────────────────────────────────
const groupBy  = ref<'day' | 'week' | 'month'>('day')
const dateFrom = ref('')
const dateTo   = ref('')

// Presets rápidos de fecha
function applyPreset(preset: 'today' | '7d' | '30d' | '90d' | 'thisMonth' | 'all') {
  const now   = new Date()
  const today = now.toISOString().slice(0, 10)

  const presets: Record<string, { from: string; to: string; groupBy: typeof groupBy.value }> = {
    today: {
      from: today, to: today,
      groupBy: 'day',
    },
    '7d': {
      from: new Date(now.getTime() - 6 * 86400000).toISOString().slice(0, 10),
      to: today,
      groupBy: 'day',
    },
    '30d': {
      from: new Date(now.getTime() - 29 * 86400000).toISOString().slice(0, 10),
      to: today,
      groupBy: 'day',
    },
    '90d': {
      from: new Date(now.getTime() - 89 * 86400000).toISOString().slice(0, 10),
      to: today,
      groupBy: 'week',
    },
    thisMonth: {
      from: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`,
      to: today,
      groupBy: 'day',
    },
    all: { from: '', to: '', groupBy: 'month' },
  }

  const p = presets[preset]
  dateFrom.value = p.from
  dateTo.value   = p.to
  groupBy.value  = p.groupBy
}

// ── Carga de datos ─────────────────────────────────────────────────────────
async function loadReport() {
  loading.value = true
  error.value   = null

  try {
    const filters: ReportFilters = { groupBy: groupBy.value }
    if (dateFrom.value) filters.from = dateFrom.value
    if (dateTo.value)   filters.to   = dateTo.value

    data.value = await reportsApi.get(filters)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Error al cargar reporte'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  applyPreset('30d')
  loadReport()
})

// ── Helpers de formato ─────────────────────────────────────────────────────
function fmt(value: number): string {
  return value.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtGrowth(value: number | null): string {
  if (value === null) return '—'
  return `${value >= 0 ? '+' : ''}${value}%`
}

function growthClass(value: number | null): string {
  if (value === null) return 'text-base-content/40'
  return value >= 0 ? 'text-success' : 'text-error'
}

// ── Gráfico de barras SVG puro ─────────────────────────────────────────────
// Sin librerías externas. Genera barras proporcionales al máximo del período.
const chartData = computed(() => {
  if (!data.value?.salesByPeriod.length) return null

  const periods = data.value.salesByPeriod
  const maxRevenue = Math.max(...periods.map(p => p.revenue), 1)

  // Limitar a los últimos 31 puntos para que quepan visualmente
  const visible = periods.slice(-31)

  return visible.map(p => ({
    ...p,
    barHeight: Math.round((p.revenue / maxRevenue) * 100),   // % del máximo
    label: formatAxisLabel(p.period),
  }))
})

function formatAxisLabel(period: string): string {
  // "2025-01-15" → "15/01"
  // "2025-W03"   → "S03"
  // "2025-01"    → "Ene"
  if (period.includes('-W')) {
    return period.split('-W')[1]
  }
  const parts = period.split('-')
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`
  }
  const months = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
  return months[Number(parts[1]) - 1] ?? period
}

// Altura máxima del eje Y — redondeado al siguiente multiplo de 100
const yAxisMax = computed(() => {
  if (!data.value?.salesByPeriod.length) return 100
  const max = Math.max(...data.value.salesByPeriod.map(p => p.revenue))
  return Math.ceil(max / 100) * 100
})
</script>

<template>
  <div class="flex flex-col gap-5">

    <!-- ── Header ──────────────────────────────────────────────────────── -->
    <div class="flex items-start justify-between gap-3 flex-wrap">
      <div>
        <h2 class="font-bold text-lg">Reportes de ventas</h2>
        <p class="text-sm text-base-content/50">
          Solo pedidos confirmados y entregados
        </p>
      </div>
      <button
        class="btn btn-ghost btn-sm gap-1"
        :class="{ loading: loading }"
        :disabled="loading"
        @click="loadReport"
      >
        <svg v-if="!loading" xmlns="http://www.w3.org/2000/svg" class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
        </svg>
        Actualizar
      </button>
    </div>

    <!-- ── Filtros ──────────────────────────────────────────────────────── -->
    <div class="card bg-base-100 shadow-sm">
      <div class="card-body p-4 flex flex-col gap-3">

        <!-- Presets rápidos -->
        <div class="flex gap-2 flex-wrap">
          <span class="text-xs text-base-content/50 self-center">Período:</span>
          <button class="btn btn-xs btn-ghost" @click="applyPreset('today'); loadReport()">Hoy</button>
          <button class="btn btn-xs btn-ghost" @click="applyPreset('7d'); loadReport()">7 días</button>
          <button class="btn btn-xs btn-ghost" @click="applyPreset('30d'); loadReport()">30 días</button>
          <button class="btn btn-xs btn-ghost" @click="applyPreset('thisMonth'); loadReport()">Este mes</button>
          <button class="btn btn-xs btn-ghost" @click="applyPreset('90d'); loadReport()">90 días</button>
          <button class="btn btn-xs btn-ghost" @click="applyPreset('all'); loadReport()">Todo</button>
        </div>

        <!-- Fechas personalizadas + agrupación -->
        <div class="flex gap-3 flex-wrap items-end">
          <label class="form-control">
            <div class="label py-0"><span class="label-text text-xs">Desde</span></div>
            <input v-model="dateFrom" type="date" class="input input-bordered input-sm" />
          </label>
          <label class="form-control">
            <div class="label py-0"><span class="label-text text-xs">Hasta</span></div>
            <input v-model="dateTo" type="date" class="input input-bordered input-sm" />
          </label>
          <label class="form-control">
            <div class="label py-0"><span class="label-text text-xs">Agrupar por</span></div>
            <select v-model="groupBy" class="select select-bordered select-sm">
              <option value="day">Día</option>
              <option value="week">Semana</option>
              <option value="month">Mes</option>
            </select>
          </label>
          <button
            class="btn btn-primary btn-sm"
            :disabled="loading"
            @click="loadReport"
          >
            <span v-if="loading" class="loading loading-spinner loading-xs"></span>
            <span v-else>Aplicar</span>
          </button>
        </div>

      </div>
    </div>

    <!-- ── Error ────────────────────────────────────────────────────────── -->
    <div v-if="error" class="alert alert-error">
      <span>{{ error }}</span>
      <button class="btn btn-sm btn-ghost" @click="loadReport">Reintentar</button>
    </div>

    <!-- ── Skeleton loading ─────────────────────────────────────────────── -->
    <template v-if="loading && !data">
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div v-for="n in 4" :key="n" class="skeleton h-24 rounded-xl"></div>
      </div>
      <div class="skeleton h-52 rounded-xl"></div>
      <div class="skeleton h-40 rounded-xl"></div>
    </template>

    <!-- ── Contenido ────────────────────────────────────────────────────── -->
    <template v-else-if="data">

      <!-- KPIs ────────────────────────────────────────────────────────── -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">

        <!-- Ingresos -->
        <div class="card bg-base-100 shadow-sm">
          <div class="card-body p-4 gap-1">
            <p class="text-xs text-base-content/50 uppercase tracking-wide">Ingresos</p>
            <p class="text-2xl font-bold text-base-content">${{ fmt(data.summary.totalRevenue) }}</p>
            <p class="text-xs" :class="growthClass(data.summary.revenueGrowth)">
              {{ fmtGrowth(data.summary.revenueGrowth) }}
              <span class="text-base-content/30">vs período ant.</span>
            </p>
          </div>
        </div>

        <!-- Pedidos -->
        <div class="card bg-base-100 shadow-sm">
          <div class="card-body p-4 gap-1">
            <p class="text-xs text-base-content/50 uppercase tracking-wide">Pedidos</p>
            <p class="text-2xl font-bold text-base-content">{{ data.summary.totalOrders }}</p>
            <p class="text-xs" :class="growthClass(data.summary.ordersGrowth)">
              {{ fmtGrowth(data.summary.ordersGrowth) }}
              <span class="text-base-content/30">vs período ant.</span>
            </p>
          </div>
        </div>

        <!-- Ticket promedio -->
        <div class="card bg-base-100 shadow-sm">
          <div class="card-body p-4 gap-1">
            <p class="text-xs text-base-content/50 uppercase tracking-wide">Ticket prom.</p>
            <p class="text-2xl font-bold text-base-content">${{ fmt(data.summary.avgOrderValue) }}</p>
            <p class="text-xs text-base-content/30">por pedido</p>
          </div>
        </div>

        <!-- Unidades vendidas -->
        <div class="card bg-base-100 shadow-sm">
          <div class="card-body p-4 gap-1">
            <p class="text-xs text-base-content/50 uppercase tracking-wide">Unidades</p>
            <p class="text-2xl font-bold text-base-content">{{ data.summary.totalUnitsSold }}</p>
            <p class="text-xs text-base-content/30">
              ${{ fmt(data.summary.totalDiscounts) }} en desc.
            </p>
          </div>
        </div>

      </div>

      <!-- Gráfico de ingresos ──────────────────────────────────────────── -->
      <div class="card bg-base-100 shadow-sm">
        <div class="card-body p-4 gap-3">

          <div class="flex items-center justify-between">
            <h3 class="font-semibold text-sm">Ingresos por período</h3>
            <span class="text-xs text-base-content/40">
              {{ data.filters.from || '—' }} → {{ data.filters.to || 'hoy' }}
            </span>
          </div>

          <!-- Sin datos -->
          <div
            v-if="!chartData || chartData.length === 0"
            class="h-40 flex items-center justify-center text-base-content/30 text-sm"
          >
            Sin ventas en este período
          </div>

          <!-- Gráfico SVG puro — sin dependencias externas -->
          <div v-else class="overflow-x-auto">
            <div
              class="flex items-end gap-px"
              :style="{
                minWidth: `${chartData.length * 28}px`,
                height: '160px',
                alignItems: 'flex-end',
              }"
            >
              <div
                v-for="bar in chartData"
                :key="bar.period"
                class="flex flex-col items-center gap-1 flex-1 group cursor-default"
                style="min-width: 20px;"
              >
                <!-- Tooltip al hover -->
                <div class="hidden group-hover:flex flex-col items-center mb-1 z-10 pointer-events-none">
                  <div class="bg-base-300 rounded-lg px-2 py-1 text-xs whitespace-nowrap shadow">
                    <p class="font-bold">${{ fmt(bar.revenue) }}</p>
                    <p class="text-base-content/60">{{ bar.orders }} pedido{{ bar.orders !== 1 ? 's' : '' }}</p>
                  </div>
                  <div class="w-0 h-0" style="border-left:4px solid transparent;border-right:4px solid transparent;border-top:4px solid var(--fallback-b3,oklch(var(--b3)))"></div>
                </div>

                <!-- Barra -->
                <div
                  class="w-full rounded-t transition-all duration-300 group-hover:opacity-80"
                  :class="bar.revenue > 0 ? 'bg-primary' : 'bg-base-200'"
                  :style="{
                    height: bar.barHeight > 0
                      ? `${Math.max(bar.barHeight, 3)}%`
                      : '2px',
                  }"
                ></div>

                <!-- Label eje X — solo si hay espacio -->
                <span
                  v-if="chartData.length <= 14"
                  class="text-base-content/40 whitespace-nowrap"
                  style="font-size: 9px; writing-mode: vertical-lr; transform: rotate(180deg); height: 24px;"
                >
                  {{ bar.label }}
                </span>
              </div>
            </div>
          </div>

        </div>
      </div>

      <!-- Top productos ────────────────────────────────────────────────── -->
      <div class="card bg-base-100 shadow-sm">
        <div class="card-body p-4 gap-3">
          <h3 class="font-semibold text-sm">Top 10 productos</h3>

          <div
            v-if="data.topProducts.length === 0"
            class="text-center py-8 text-base-content/30 text-sm"
          >
            Sin datos de productos en este período
          </div>

          <div v-else class="flex flex-col gap-2">
            <div
              v-for="(product, index) in data.topProducts"
              :key="product.productId"
              class="flex items-center gap-3"
            >
              <!-- Posición -->
              <span
                class="shrink-0 size-6 rounded-full flex items-center justify-center text-xs font-bold"
                :class="{
                  'bg-yellow-100 text-yellow-800': index === 0,
                  'bg-gray-100 text-gray-600':     index === 1,
                  'bg-orange-100 text-orange-700': index === 2,
                  'bg-base-200 text-base-content/50': index >= 3,
                }"
              >
                {{ index + 1 }}
              </span>

              <!-- Nombre + barra proporcional -->
              <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between gap-2 mb-1">
                  <span class="text-sm font-medium truncate">{{ product.productName }}</span>
                  <span class="text-xs text-base-content/50 shrink-0">
                    {{ product.unitsSold }} uds.
                  </span>
                </div>
                <!-- Barra proporcional al primer producto -->
                <div class="h-1.5 bg-base-200 rounded-full overflow-hidden">
                  <div
                    class="h-full bg-primary rounded-full transition-all duration-500"
                    :style="{
                      width: `${Math.round((product.revenue / data!.topProducts[0].revenue) * 100)}%`
                    }"
                  ></div>
                </div>
              </div>

              <!-- Ingresos -->
              <span class="shrink-0 font-bold text-sm text-base-content">
                ${{ fmt(product.revenue) }}
              </span>
            </div>
          </div>

        </div>
      </div>

      <!-- Tabla detallada por período ─────────────────────────────────── -->
      <div class="card bg-base-100 shadow-sm overflow-hidden">
        <div class="card-body p-4 gap-3">
          <h3 class="font-semibold text-sm">Detalle por período</h3>

          <div v-if="data.salesByPeriod.length === 0"
            class="text-center py-8 text-base-content/30 text-sm">
            Sin ventas en este período
          </div>

          <div v-else class="overflow-x-auto -mx-4">
            <table class="table table-sm">
              <thead>
                <tr>
                  <th>Período</th>
                  <th class="text-right">Pedidos</th>
                  <th class="text-right">Ingresos</th>
                  <th class="text-right">Ticket prom.</th>
                  <th class="text-right">Descuentos</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in [...data.salesByPeriod].reverse()"
                  :key="row.period"
                  class="hover"
                >
                  <td class="font-mono text-xs">{{ row.period }}</td>
                  <td class="text-right">{{ row.orders }}</td>
                  <td class="text-right font-medium">${{ fmt(row.revenue) }}</td>
                  <td class="text-right text-base-content/60">${{ fmt(row.avgOrderValue) }}</td>
                  <td class="text-right text-base-content/60">
                    <span v-if="row.discounts > 0" class="text-warning">
                      -${{ fmt(row.discounts) }}
                    </span>
                    <span v-else class="text-base-content/30">—</span>
                  </td>
                </tr>
              </tbody>
              <!-- Totales -->
              <tfoot>
                <tr class="font-bold border-t-2 border-base-300">
                  <td>Total</td>
                  <td class="text-right">{{ data.summary.totalOrders }}</td>
                  <td class="text-right text-primary">${{ fmt(data.summary.totalRevenue) }}</td>
                  <td class="text-right">${{ fmt(data.summary.avgOrderValue) }}</td>
                  <td class="text-right text-warning">
                    <span v-if="data.summary.totalDiscounts > 0">
                      -${{ fmt(data.summary.totalDiscounts) }}
                    </span>
                    <span v-else class="font-normal text-base-content/30">—</span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

    </template>

  </div>
</template>