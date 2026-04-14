// src/api/reports.ts

import { fetcher } from './fetcher'

export interface SalesByPeriod {
  period:        string
  orders:        number
  revenue:       number
  avgOrderValue: number
  discounts:     number
}

export interface TopProduct {
  productId:   number
  productName: string
  unitsSold:   number
  revenue:     number
}

export interface ReportSummary {
  totalRevenue:   number
  totalOrders:    number
  avgOrderValue:  number
  totalDiscounts: number
  totalUnitsSold: number
  revenueGrowth:  number | null
  ordersGrowth:   number | null
}

export interface ReportData {
  summary:       ReportSummary
  salesByPeriod: SalesByPeriod[]
  topProducts:   TopProduct[]
  filters: {
    from:    string | null
    to:      string | null
    groupBy: string
  }
}

export interface ReportFilters {
  from?:    string   // "YYYY-MM-DD"
  to?:      string
  groupBy?: 'day' | 'week' | 'month'
}

export const reportsApi = {
  get(filters: ReportFilters = {}) {
    const params = new URLSearchParams()
    if (filters.from)    params.set('from',    filters.from)
    if (filters.to)      params.set('to',      filters.to)
    if (filters.groupBy) params.set('groupBy', filters.groupBy)

    const qs = params.toString()
    return fetcher<ReportData>(`/reports${qs ? `?${qs}` : ''}`, { auth: true })
  },
}