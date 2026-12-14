import React, { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import type { INotificationHistoryItem } from '../../types';
import {
  Bell,
  MessageSquare,
  Phone,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  Search,
  RotateCw,
  Send,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export const NotificationHistoryTab: React.FC = () => {
  const [logs, setLogs] = useState<INotificationHistoryItem[]>([]);
  const [kpi, setKpi] = useState({
    total: 0,
    totalDelivered: 0,
    totalSent: 0,
    totalFailed: 0,
    totalSimulated: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | 'SMS' | 'WHATSAPP'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'DELIVERED' | 'SENT' | 'FAILED' | 'SIMULATED'>('all');
  const [page, setPage] = useState(1);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchHistory = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/admin/notifications/history', {
        params: {
          channel: channelFilter !== 'all' ? channelFilter : undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          search: searchTerm || undefined,
          page,
          limit: 20,
        },
      });

      if (res.data && res.data.success) {
        setLogs(res.data.logs || []);
        if (res.data.kpi) {
          setKpi(res.data.kpi);
        }
      }
    } catch (err) {
      console.error('Failed to load notification history:', err);
    } finally {
      setIsLoading(false);
    }
  }, [channelFilter, statusFilter, searchTerm, page]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleRetry = async (logId: string) => {
    setRetryingId(logId);
    setActionMsg(null);
    try {
      const res = await api.post(`/admin/notifications/retry/${logId}`);
      if (res.data && res.data.success) {
        setActionMsg({ text: 'Notification re-dispatched successfully.', type: 'success' });
        fetchHistory();
      } else {
        setActionMsg({ text: res.data?.message || 'Retry attempt failed.', type: 'error' });
      }
    } catch (err: any) {
      setActionMsg({ text: err.response?.data?.message || 'Error executing retry.', type: 'error' });
    } finally {
      setRetryingId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DELIVERED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" /> Delivered
          </span>
        );
      case 'SENT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <Send className="w-3 h-3" /> Sent
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <AlertCircle className="w-3 h-3" /> Failed
          </span>
        );
      case 'SIMULATED':
      case 'SIMULATED_DEV':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3" /> Dev Simulation
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-50 text-slate-700 border border-slate-200">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Total Dispatched</span>
          <span className="text-2xl font-black text-slate-900 block mt-1">{kpi.total}</span>
          <span className="text-[10px] text-slate-400">All channels logged</span>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 bg-emerald-50/20 p-4 shadow-sm">
          <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">Delivered</span>
          <span className="text-2xl font-black text-emerald-800 block mt-1">{kpi.totalDelivered}</span>
          <span className="text-[10px] text-emerald-600">Carrier confirmed</span>
        </div>

        <div className="bg-white rounded-2xl border border-blue-200 bg-blue-50/20 p-4 shadow-sm">
          <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider block">Sent / In Flight</span>
          <span className="text-2xl font-black text-blue-800 block mt-1">{kpi.totalSent}</span>
          <span className="text-[10px] text-blue-600">Dispatched to gateway</span>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200 bg-rose-50/20 p-4 shadow-sm">
          <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider block">Failed</span>
          <span className="text-2xl font-black text-rose-800 block mt-1">{kpi.totalFailed}</span>
          <span className="text-[10px] text-rose-600">Delivery errors</span>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 bg-amber-50/20 p-4 shadow-sm">
          <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider block">Simulated</span>
          <span className="text-2xl font-black text-amber-800 block mt-1">{kpi.totalSimulated}</span>
          <span className="text-[10px] text-amber-600">Dev sandbox mode</span>
        </div>
      </div>

      {actionMsg && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            actionMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {actionMsg.type === 'success' ? <Check className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{actionMsg.text}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Ticket ID, Phone, or Recipient..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            {/* Channel filter */}
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as any)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Channels</option>
              <option value="SMS">Twilio SMS</option>
              <option value="WHATSAPP">Meta WhatsApp</option>
            </select>

            {/* Status filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Delivery Statuses</option>
              <option value="DELIVERED">Delivered Only</option>
              <option value="SENT">Sent Only</option>
              <option value="FAILED">Failed Only</option>
              <option value="SIMULATED">Simulated Only</option>
            </select>

            <button
              onClick={() => fetchHistory()}
              className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
              title="Refresh logs"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>
        </div>

        {/* History Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/50">
                <th className="py-2.5 px-3">Channel</th>
                <th className="py-2.5 px-3">Recipient</th>
                <th className="py-2.5 px-3">Complaint ID</th>
                <th className="py-2.5 px-3">Event Type</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Sent Time</th>
                <th className="py-2.5 px-3">Failure Reason / Notes</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length > 0 ? (
                logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50/60 transition">
                    <td className="py-3 px-3">
                      {log.channel === 'SMS' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-blue-600">
                          <Phone className="w-3.5 h-3.5" /> SMS
                        </span>
                      ) : log.channel === 'WHATSAPP' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                          <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                          <Bell className="w-3.5 h-3.5" /> In-App
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">{log.recipientName || 'Member'}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {log.recipientPhoneMasked || log.recipientPhone || 'N/A'}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-700">
                      {log.ticketId || 'N/A'}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                        {log.messageType}
                      </span>
                    </td>
                    <td className="py-3 px-3">{getStatusBadge(log.status)}</td>
                    <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">
                      {new Date(log.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-3 max-w-xs truncate text-slate-500 text-[11px]" title={log.failureReason || ''}>
                      {log.failureReason || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {log.status === 'FAILED' && (
                        <button
                          onClick={() => handleRetry(log._id)}
                          disabled={retryingId === log._id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold transition"
                        >
                          <RotateCw className={`w-3 h-3 ${retryingId === log._id ? 'animate-spin' : ''}`} />
                          Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 text-xs">
                    {isLoading ? 'Loading notification audit records...' : 'No notification history matching query.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination bar */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 bg-slate-50/50">
          <p className="text-xs text-slate-500">
            Page <span className="font-bold text-slate-700">{page}</span>
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 px-3 py-1 text-xs rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium shadow-sm transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={logs.length < 20}
              className="inline-flex items-center gap-1 px-3 py-1 text-xs rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium shadow-sm transition"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
