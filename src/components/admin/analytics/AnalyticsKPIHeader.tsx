'use client';

import React from 'react';
import MetricCard from '@/components/common/MetricCard';
import { AnalyticsKPIHeaderProps } from '@/types/analytics';
import { ANALYTICS_TABS } from '@/lib/constants';


export function AnalyticsKPIHeader({
  data,
  timeframe,
  setTimeframe,
  activeTab,
  setActiveTab,
  onRefresh,
  refreshing,
}: AnalyticsKPIHeaderProps) {
  const stats = data?.stats;

  return (
    <>
      {/* Top Header Row with Timeframe Selector */}
      <div className="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-3">
        <div>
          <h3 className="fw-bold text-dark mb-1" style={{ letterSpacing: '-0.5px' }}>
            <i className="fas fa-chart-pie text-primary me-2" />
            Analytics &amp; Business Intelligence
          </h3>
          <p className="text-muted mb-0" style={{ fontSize: '0.88rem' }}>
            Recorded first-party activity and orders; payment status is separate from orders placed.
          </p>
        </div>

        <div className="d-flex align-items-center gap-2 flex-wrap">
          {/* Timeframe Selector */}
          <div className="btn-group btn-group-sm bg-white p-1 rounded-pill shadow-xs border" role="group">
            {(['7d', '30d', '90d', 'all'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`btn btn-sm rounded-pill px-3 fw-semibold ${
                  timeframe === tf ? 'btn-primary text-white shadow-xs' : 'btn-light text-muted border-0'
                }`}
                style={{ fontSize: '0.78rem' }}
              >
                {tf.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="btn btn-outline-secondary btn-sm rounded-pill px-3"
            title="Refresh Data"
          >
            <i className={`fas fa-sync-alt ${refreshing ? 'fa-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Top KPI Cards Row */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <MetricCard
            title="Paid order value (not refunded)"
            metricType="revenue"
            globalRange={data?.range}
            initialValue={stats?.revenue ?? null}
            formatValue={(v) => `PKR ${v.toLocaleString()}`}
            iconClass="fa-money-bill-wave"
            iconBg="rgba(234,88,12,0.12)"
            iconColor="#ea580c"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <MetricCard
            title="Orders placed (all statuses)"
            metricType="orders"
            globalRange={data?.range}
            initialValue={stats?.orders ?? null}
            formatValue={(v) => v.toString()}
            iconClass="fa-shopping-cart"
            iconBg="rgba(16,185,129,0.12)"
            iconColor="#10b981"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <MetricCard
            title="Average placed order value"
            metricType="aov"
            globalRange={data?.range}
            initialValue={stats ? Math.round(stats.averageOrderValue) : null}
            formatValue={(v) => `PKR ${v.toLocaleString()}`}
            iconClass="fa-calculator"
            iconBg="rgba(59,130,246,0.12)"
            iconColor="#3b82f6"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <MetricCard
            title="Tracked session → placed order"
            metricType="conversion"
            globalRange={data?.range}
            initialValue={stats?.conversionRate ?? null}
            formatValue={(v) => `${v}%`}
            iconClass="fa-percentage"
            iconBg="rgba(168,85,247,0.12)"
            iconColor="#a855f7"
          />
        </div>
      </div>

      {stats?.orderLifecycle && (
        <div className="card border rounded-4 p-3 mb-4">
          <div className="fw-bold mb-2">Order lifecycle for selected placement period</div>
          <div className="row g-2 small">
          {([['Confirmed / advanced',stats.orderLifecycle.confirmed],['Currently paid',stats.orderLifecycle.paid],['Delivered (recorded)',stats.orderLifecycle.delivered],['Refunded',stats.orderLifecycle.refunded],['Cancelled',stats.orderLifecycle.cancelled]] as const).map(([label,n])=><div className="col-6 col-lg" key={label}><span className="text-muted">{label}</span><div className="fw-bold fs-5">{n}</div></div>)}
          </div>
          <p className="text-muted small mb-0 mt-2">Status milestones may overlap. Paid order value reflects current marked-paid orders, not cash settlement or profit.</p>
        </div>
      )}
      <p className="text-muted small">First-party tracking starts with the privacy-safe release. Earlier traffic and platform dashboards are not imported. Order totals include orders lacking a tracked session; rates are based only on tracked sessions.</p>
      {/* Categorized Tab Navigation Bar */}
      <div className="bg-white p-2 p-md-3 rounded-4 shadow-sm border mb-4">
        <div className="d-flex align-items-center gap-1.5 gap-md-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
          {ANALYTICS_TABS.map((tab) => {
            const isActive = activeTab === tab.key;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`btn btn-sm rounded-pill px-3 py-2 d-flex align-items-center gap-2 flex-shrink-0 transition-all ${
                  isActive ? 'btn-primary text-white shadow-xs fw-bold' : 'btn-light text-secondary border fw-medium'
                }`}
                style={{
                  fontSize: '0.82rem',
                  letterSpacing: '-0.2px',
                  background: isActive ? 'linear-gradient(135deg, #ea580c, #c2410c)' : undefined,
                  border: isActive ? 'none' : undefined,
                }}
              >
                <i className={tab.icon} style={{ fontSize: '0.85rem' }} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
