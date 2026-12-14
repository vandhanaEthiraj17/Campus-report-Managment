import React, { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { connectSocket } from '../../services/socket';
import type { ILiveComplaintAnalytics } from '../../types';
import {
  BarChart3,
  TrendingUp,
  Clock,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Building2,
  Wrench,
  Layers,
  Flame,
  Users,
  ShieldCheck,
} from 'lucide-react';

export const LiveComplaintAnalyticsTab: React.FC = () => {
  const [data, setData] = useState<ILiveComplaintAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());

  // Filter states
  const [rangeFilter, setRangeFilter] = useState<'all' | 'today' | '7d' | '30d' | '90d' | 'year'>('30d');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedBuilding, setSelectedBuilding] = useState<string>('all');
  const [selectedTechnician, setSelectedTechnician] = useState<string>('all');

  // Categories and buildings for filter dropdowns
  const [availableCategories, setAvailableCategories] = useState<{ id: string; name: string }[]>([]);
  const [availableBuildings, setAvailableBuildings] = useState<string[]>([]);
  const [availableTechnicians, setAvailableTechnicians] = useState<{ id: string; name: string }[]>([]);

  const fetchAnalytics = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await api.get('/admin/analytics/live', {
        params: {
          range: rangeFilter !== 'all' ? rangeFilter : undefined,
          category: selectedCategory !== 'all' ? selectedCategory : undefined,
          building: selectedBuilding !== 'all' ? selectedBuilding : undefined,
          technicianId: selectedTechnician !== 'all' ? selectedTechnician : undefined,
        },
      });

      if (res.data && res.data.success) {
        setData(res.data);
        setLastRefreshed(new Date());

        // Populate available filter options if empty
        if (res.data.categoryDistribution) {
          const cats = res.data.categoryDistribution.map((c: any) => ({
            id: c.categoryName,
            name: c.categoryName,
          }));
          setAvailableCategories(cats);
        }
        if (res.data.buildingDistribution) {
          const bldgs = res.data.buildingDistribution.map((b: any) => b.buildingName);
          setAvailableBuildings(bldgs);
        }
        if (res.data.technicianPerformance) {
          const techs = res.data.technicianPerformance.map((t: any) => ({
            id: t.technicianId,
            name: t.name,
          }));
          setAvailableTechnicians(techs);
        }
      }
    } catch (err: any) {
      console.error('Failed to load live complaint analytics:', err);
      setErrorMsg(err.response?.data?.message || 'Error fetching analytics from MongoDB.');
    } finally {
      setIsLoading(false);
    }
  }, [rangeFilter, selectedCategory, selectedBuilding, selectedTechnician]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  // Real-time live updates via Socket.IO
  useEffect(() => {
    const socket = connectSocket();

    const handleSocketUpdate = () => {
      fetchAnalytics();
    };

    socket.on('complaint:created', handleSocketUpdate);
    socket.on('complaint:status_changed', handleSocketUpdate);
    socket.on('complaint:assigned', handleSocketUpdate);
    socket.on('emergency:created', handleSocketUpdate);

    return () => {
      socket.off('complaint:created', handleSocketUpdate);
      socket.off('complaint:status_changed', handleSocketUpdate);
      socket.off('complaint:assigned', handleSocketUpdate);
      socket.off('emergency:created', handleSocketUpdate);
    };
  }, [fetchAnalytics]);

  const stats = data?.statistics || {
    totalComplaints: 0,
    reportedComplaints: 0,
    assignedComplaints: 0,
    inProgressComplaints: 0,
    resolvedComplaints: 0,
    closedComplaints: 0,
    reopenedComplaints: 0,
    overdueComplaints: 0,
    averageResolutionTime: 0,
  };

  const sla = data?.slaMonitoring || {
    withinSLA: 0,
    approachingDeadline: 0,
    breachedSLA: 0,
  };

  // Status breakdown array for charts
  const statusItems = [
    { label: 'Reported', count: stats.reportedComplaints, color: 'bg-amber-500', text: 'text-amber-500', bar: '#f59e0b' },
    { label: 'Assigned', count: stats.assignedComplaints, color: 'bg-blue-500', text: 'text-blue-500', bar: '#3b82f6' },
    { label: 'In Progress', count: stats.inProgressComplaints, color: 'bg-indigo-500', text: 'text-indigo-500', bar: '#6366f1' },
    { label: 'Resolved', count: stats.resolvedComplaints, color: 'bg-emerald-500', text: 'text-emerald-500', bar: '#10b981' },
    { label: 'Closed', count: stats.closedComplaints, color: 'bg-teal-500', text: 'text-teal-500', bar: '#14b8a6' },
  ];

  const maxMonthValue = Math.max(
    ...(data?.monthlyTrends?.map((m) => Math.max(m.receivedCount, m.resolvedCount)) || [10]),
    1
  );

  return (
    <div className="space-y-6">
      {/* Header & Filter Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
                <BarChart3 className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  Live Complaint Analytics
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse mr-1.5" />
                    Live Sync
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real-time MongoDB aggregation metrics, SLA compliance tracking, technician capacity, and campus failure hotspots.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => fetchAnalytics()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition"
              title="Refresh database analytics"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
              Refresh
            </button>
            <span className="text-[11px] text-slate-400">
              Updated: {lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {/* Time Range */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Date Range
            </label>
            <div className="relative">
              <select
                value={rangeFilter}
                onChange={(e) => setRangeFilter(e.target.value as any)}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="today">Today (Last 24h)</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="90d">Last 90 Days</option>
                <option value="year">Last 12 Months</option>
                <option value="all">All-Time Database Records</option>
              </select>
            </div>
          </div>

          {/* Category Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Category
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Categories</option>
              {availableCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Building Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Campus Location / Building
            </label>
            <select
              value={selectedBuilding}
              onChange={(e) => setSelectedBuilding(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Buildings / Zones</option>
              {availableBuildings.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* Technician Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Assigned Technician
            </label>
            <select
              value={selectedTechnician}
              onChange={(e) => setSelectedTechnician(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Technicians</option>
              {availableTechnicians.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Primary KPI Grid (All 12 Required Dashboard Statistics) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* 1. Total Complaints */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm hover:border-slate-300 transition">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Complaints</span>
            <Layers className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900">{stats.totalComplaints}</div>
          <span className="text-[10px] text-slate-400">All matching tickets</span>
        </div>

        {/* 2. Reported (New) */}
        <div className="bg-white rounded-2xl border border-amber-200 bg-amber-50/20 p-4 shadow-sm hover:border-amber-300 transition">
          <div className="flex items-center justify-between text-amber-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Reported</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-900">{stats.reportedComplaints}</div>
          <span className="text-[10px] text-amber-600">Pending intake / dispatch</span>
        </div>

        {/* 3. Assigned */}
        <div className="bg-white rounded-2xl border border-blue-200 bg-blue-50/20 p-4 shadow-sm hover:border-blue-300 transition">
          <div className="flex items-center justify-between text-blue-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Assigned</span>
            <Wrench className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-blue-900">{stats.assignedComplaints}</div>
          <span className="text-[10px] text-blue-600">Allocated to staff</span>
        </div>

        {/* 4. In Progress */}
        <div className="bg-white rounded-2xl border border-indigo-200 bg-indigo-50/20 p-4 shadow-sm hover:border-indigo-300 transition">
          <div className="flex items-center justify-between text-indigo-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">In Progress</span>
            <Clock className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-indigo-900">{stats.inProgressComplaints}</div>
          <span className="text-[10px] text-indigo-600">Active physical repair</span>
        </div>

        {/* 5. Resolved */}
        <div className="bg-white rounded-2xl border border-emerald-200 bg-emerald-50/20 p-4 shadow-sm hover:border-emerald-300 transition">
          <div className="flex items-center justify-between text-emerald-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Resolved</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-900">{stats.resolvedComplaints}</div>
          <span className="text-[10px] text-emerald-600">Awaiting student review</span>
        </div>

        {/* 6. Closed */}
        <div className="bg-white rounded-2xl border border-teal-200 bg-teal-50/20 p-4 shadow-sm hover:border-teal-300 transition">
          <div className="flex items-center justify-between text-teal-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Closed</span>
            <ShieldCheck className="w-4 h-4 text-teal-500" />
          </div>
          <div className="text-2xl font-black text-teal-900">{stats.closedComplaints}</div>
          <span className="text-[10px] text-teal-600">Verified & feedback saved</span>
        </div>
      </div>

      {/* Operational Highlights (Reopened, Overdue, Average Resolution Time) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* 7. Reopened Complaints */}
        <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Reopened Complaints</div>
            <div className="text-2xl font-black text-rose-700">{stats.reopenedComplaints}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">Tickets rejected during student verification</p>
          </div>
        </div>

        {/* 8. Overdue Complaints */}
        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Overdue / SLA Breached</div>
            <div className="text-2xl font-black text-amber-700">{stats.overdueComplaints}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">Active tickets past maximum SLA window</p>
          </div>
        </div>

        {/* 9. Average Resolution Time */}
        <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Avg Resolution Time</div>
            <div className="text-2xl font-black text-indigo-700">
              {stats.averageResolutionTime}{' '}
              <span className="text-sm font-semibold text-slate-500">hours</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">Calculated exclusively from completed work</p>
          </div>
        </div>
      </div>

      {/* Visualizations Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Visualization A: Complaint Status Overview */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">Status Distribution Overview</h3>
              <p className="text-xs text-slate-500">Breakdown of complaints across lifecycle stages</p>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-600">
              {stats.totalComplaints} tickets
            </span>
          </div>

          {/* Composite Bar */}
          <div className="h-4 rounded-full overflow-hidden flex bg-slate-100 my-4">
            {statusItems.map((item) => {
              const pct = stats.totalComplaints > 0 ? (item.count / stats.totalComplaints) * 100 : 0;
              if (pct === 0) return null;
              return (
                <div
                  key={item.label}
                  style={{ width: `${pct}%`, backgroundColor: item.bar }}
                  className="h-full transition-all duration-500"
                  title={`${item.label}: ${item.count} (${pct.toFixed(1)}%)`}
                />
              );
            })}
          </div>

          {/* Status Breakdown Legend & Counts */}
          <div className="space-y-2 mt-4">
            {statusItems.map((item) => {
              const pct = stats.totalComplaints > 0 ? ((item.count / stats.totalComplaints) * 100).toFixed(1) : '0';
              return (
                <div key={item.label} className="flex items-center justify-between text-xs py-1 px-2 rounded-lg hover:bg-slate-50">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${item.color}`} />
                    <span className="font-medium text-slate-700">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-slate-900">{item.count}</span>
                    <span className="text-slate-400 font-mono w-12 text-right">{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Visualization B: Monthly Complaint Trends */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">Monthly Trends (Intake vs Resolved)</h3>
              <p className="text-xs text-slate-500">Monthly historical curve from MongoDB complaint records</p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1 font-medium text-blue-600">
                <span className="w-2 h-2 rounded bg-blue-500" /> Received
              </span>
              <span className="flex items-center gap-1 font-medium text-emerald-600">
                <span className="w-2 h-2 rounded bg-emerald-500" /> Resolved
              </span>
            </div>
          </div>

          {/* Responsive Monthly Bar / Curve Chart */}
          <div className="h-56 flex items-end justify-between gap-3 pt-6 pb-2 px-2 border-b border-slate-100">
            {data?.monthlyTrends && data.monthlyTrends.length > 0 ? (
              data.monthlyTrends.map((m) => {
                const receivedHeight = (m.receivedCount / maxMonthValue) * 100;
                const resolvedHeight = (m.resolvedCount / maxMonthValue) * 100;
                return (
                  <div key={m.month} className="flex-1 flex flex-col items-center h-full justify-end group">
                    <div className="w-full flex items-end justify-center gap-1.5 h-44">
                      {/* Received Bar */}
                      <div
                        style={{ height: `${Math.max(4, receivedHeight)}%` }}
                        className="w-3.5 bg-blue-500 rounded-t-md hover:bg-blue-600 transition-all relative group-hover:shadow"
                      >
                        <span className="absolute -top-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 bg-slate-800 text-white text-[10px] px-1.5 py-0.5 rounded pointer-events-none transition z-10">
                          {m.receivedCount}
                        </span>
                      </div>
                      {/* Resolved Bar */}
                      <div
                        style={{ height: `${Math.max(4, resolvedHeight)}%` }}
                        className="w-3.5 bg-emerald-500 rounded-t-md hover:bg-emerald-600 transition-all relative group-hover:shadow"
                      >
                        <span className="absolute -top-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 bg-slate-800 text-white text-[10px] px-1.5 py-0.5 rounded pointer-events-none transition z-10">
                          {m.resolvedCount}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 mt-2 truncate w-full text-center">
                      {m.month.slice(5)}/{m.month.slice(2, 4)}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="w-full text-center text-xs text-slate-400 py-10">No monthly trends recorded</div>
            )}
          </div>
        </div>
      </div>

      {/* Grid: Category Analysis & SLA Monitoring */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Visualization C: Category-wise Analysis */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">Category-Wise Breakdown</h3>
              <p className="text-xs text-slate-500">Distribution across campus operational domains</p>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {data?.categoryDistribution?.length || 0} Categories
            </span>
          </div>

          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {data?.categoryDistribution && data.categoryDistribution.length > 0 ? (
              data.categoryDistribution.map((cat) => (
                <div key={cat.categoryName} className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-800">{cat.categoryName}</span>
                    <span className="font-mono text-slate-600">
                      <strong>{cat.count}</strong> tickets ({cat.percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden flex">
                    <div
                      style={{ width: `${cat.percentage}%` }}
                      className="bg-blue-600 h-full rounded-full"
                    />
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 flex justify-between">
                    <span>Resolved: {cat.resolvedCount}</span>
                    <span>Pending: {cat.count - cat.resolvedCount}</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-6 text-center">No categories recorded in this filter</p>
            )}
          </div>
        </div>

        {/* Visualization F: SLA Monitoring & Deadlines */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">SLA Performance & Risk Monitoring</h3>
              <p className="text-xs text-slate-500">Tracking compliance against institutional resolution targets</p>
            </div>
            <span className="text-xs font-semibold text-slate-500">24h / 48h / 72h SLAs</span>
          </div>

          <div className="grid grid-cols-3 gap-3 mb-5">
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/30 text-center">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">Within SLA</span>
              <span className="text-2xl font-black text-emerald-800">{sla.withinSLA}</span>
              <span className="text-[10px] text-emerald-600 block mt-0.5">On Schedule</span>
            </div>

            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/30 text-center">
              <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider block">Approaching</span>
              <span className="text-2xl font-black text-amber-800">{sla.approachingDeadline}</span>
              <span className="text-[10px] text-amber-600 block mt-0.5">&lt; 6h Remaining</span>
            </div>

            <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/30 text-center">
              <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider block">Breached</span>
              <span className="text-2xl font-black text-rose-800">{sla.breachedSLA}</span>
              <span className="text-[10px] text-rose-600 block mt-0.5">Escalated Priority</span>
            </div>
          </div>

          <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-2 text-xs text-slate-600">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">SLA Compliance Rate:</span>
              <span className="font-bold font-mono text-slate-900">
                {stats.totalComplaints > 0
                  ? (((stats.totalComplaints - sla.breachedSLA) / stats.totalComplaints) * 100).toFixed(1)
                  : '100'}%
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Auto-Escalation Interval:</span>
              <span className="font-mono text-slate-500">Every 10 minutes</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Priority Upgrade Rule:</span>
              <span className="font-mono text-rose-600">Auto promoted to Urgent on breach</span>
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Campus Location Analysis & Technician Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Visualization E: Campus Location Analysis (Recurring Hotspots) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                Campus Location Analysis
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-600 border border-rose-200">
                  Hotspot Detector
                </span>
              </h3>
              <p className="text-xs text-slate-500">Buildings with active complaints and recurring failure hotspots (&ge;3 issues)</p>
            </div>
            <Building2 className="w-5 h-5 text-slate-400" />
          </div>

          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {data?.buildingDistribution && data.buildingDistribution.length > 0 ? (
              data.buildingDistribution.map((b) => (
                <div
                  key={b.buildingName}
                  className={`p-3 rounded-xl border transition flex items-center justify-between text-xs ${
                    b.isHotspot
                      ? 'border-rose-200 bg-rose-50/20 hover:border-rose-300'
                      : 'border-slate-100 bg-slate-50/50 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        b.isHotspot ? 'bg-rose-100 text-rose-600' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {b.isHotspot ? <Flame className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                    </span>
                    <div>
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        {b.buildingName}
                        {b.isHotspot && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                            HOTSPOT
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {b.activeCount} active | {b.resolvedCount} completed
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono font-bold text-slate-800">
                    {b.count} <span className="text-[10px] font-normal text-slate-400">total</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">No location records available</p>
            )}
          </div>
        </div>

        {/* Visualization D: Technician Performance */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">Technician Performance & Capacity</h3>
              <p className="text-xs text-slate-500">Maintenance staff workload, task completion, and resolution efficiency</p>
            </div>
            <Users className="w-5 h-5 text-slate-400" />
          </div>

          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {data?.technicianPerformance && data.technicianPerformance.length > 0 ? (
              data.technicianPerformance.map((tech) => (
                <div key={tech.technicianId} className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 text-xs">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <span className="font-bold text-slate-900">{tech.name}</span>
                      <span className="text-slate-400 text-[11px] ml-2">({tech.department})</span>
                    </div>
                    <span className="text-[11px] font-mono text-indigo-600 font-semibold">
                      Avg: {tech.avgResolutionHours}h
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                    <div className="p-1.5 rounded bg-white border border-slate-100">
                      <span className="text-slate-400 block text-[10px]">Assigned</span>
                      <span className="font-bold text-slate-800">{tech.assigned}</span>
                    </div>
                    <div className="p-1.5 rounded bg-white border border-emerald-100 text-emerald-700">
                      <span className="text-emerald-500 block text-[10px]">Completed</span>
                      <span className="font-bold">{tech.completed}</span>
                    </div>
                    <div className="p-1.5 rounded bg-white border border-amber-100 text-amber-700">
                      <span className="text-amber-500 block text-[10px]">Pending</span>
                      <span className="font-bold">{tech.pending}</span>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">No technician records assigned in this query</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
