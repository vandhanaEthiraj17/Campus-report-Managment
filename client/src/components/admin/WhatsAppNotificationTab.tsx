import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import {
  MessageSquare,
  Clock,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Search,
  Eye,
  Send,
  Info,
  Phone,
  CheckCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';

interface IWhatsAppStats {
  TOTAL: number;
  SENT: number;
  DELIVERED: number;
  READ: number;
  FAILED: number;
  UNCONFIGURED_CREDENTIALS: number;
  OPTED_OUT: number;
}

interface IWhatsAppLog {
  _id: string;
  notificationId: string;
  ticketId: string;
  recipientPhone: string;
  recipientPhoneMasked?: string;
  recipientRole: string;
  recipientName: string;
  notificationType: string;
  templateName: string;
  messageBody: string;
  providerMessageId?: string;
  status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED' | 'UNCONFIGURED_CREDENTIALS' | 'OPTED_OUT';
  failureReason?: string;
  attempts: number;
  sentAt?: string;
  deliveredAt?: string;
  readAt?: string;
  createdAt: string;
}

export const WhatsAppNotificationTab: React.FC = () => {
  const [stats, setStats] = useState<IWhatsAppStats>({
    TOTAL: 0,
    SENT: 0,
    DELIVERED: 0,
    READ: 0,
    FAILED: 0,
    UNCONFIGURED_CREDENTIALS: 0,
    OPTED_OUT: 0,
  });
  const [deliveryRate, setDeliveryRate] = useState<number>(0);
  const [configInfo, setConfigInfo] = useState<{ isConfigured: boolean; apiVersion: string; phoneNumberId: string }>({
    isConfigured: false,
    apiVersion: 'v21.0',
    phoneNumberId: 'Unset',
  });
  const [logs, setLogs] = useState<IWhatsAppLog[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals
  const [selectedLog, setSelectedLog] = useState<IWhatsAppLog | null>(null);
  const [showTestModal, setShowTestModal] = useState<boolean>(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState<boolean>(false);
  const [templateCatalog, setTemplateCatalog] = useState<any>(null);

  // Test Dispatch form
  const [testPhone, setTestPhone] = useState<string>('');
  const [testType, setTestType] = useState<string>('COMPLAINT_SUBMITTED');
  const [isSendingTest, setIsSendingTest] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const fetchOverview = async () => {
    try {
      const res = await api.get('/whatsapp/admin/overview');
      if (res.data) {
        setStats(res.data.stats || stats);
        setDeliveryRate(res.data.deliveryRate || 0);
        setConfigInfo(res.data.config || configInfo);
      }
    } catch (err) {
      console.error('Failed to fetch WhatsApp overview:', err);
    }
  };

  const fetchLogs = async (targetPage = page) => {
    setIsLoading(true);
    try {
      const res = await api.get('/whatsapp/admin/logs', {
        params: {
          page: targetPage,
          limit: 15,
          status: statusFilter || undefined,
          type: typeFilter || undefined,
          search: searchQuery || undefined,
        },
      });
      setLogs(res.data.logs || []);
      setTotalPages(res.data.pages || 1);
      setTotalCount(res.data.total || 0);
      setPage(res.data.page || 1);
    } catch (err) {
      console.error('Failed to fetch WhatsApp logs:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchTemplates = async () => {
    try {
      const res = await api.get('/whatsapp/templates');
      setTemplateCatalog(res.data);
    } catch (err) {
      console.error('Failed to load templates:', err);
    }
  };

  useEffect(() => {
    fetchOverview();
    fetchLogs(1);
    fetchTemplates();
  }, [statusFilter, typeFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLogs(1);
  };

  const handleRefresh = () => {
    fetchOverview();
    fetchLogs(page);
  };

  const handleSendTestMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhone) return;
    setIsSendingTest(true);
    setTestResult(null);
    try {
      const res = await api.post('/whatsapp/admin/test-dispatch', {
        phone: testPhone,
        templateType: testType,
      });
      setTestResult({
        success: true,
        message: res.data.message || 'Test notification processed.',
      });
      handleRefresh();
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.response?.data?.message || 'Failed to dispatch test notification.',
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'READ':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
            <CheckCheck className="w-3.5 h-3.5 text-blue-600" /> Read
          </span>
        );
      case 'DELIVERED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-300">
            <CheckCheck className="w-3.5 h-3.5 text-blue-600" /> Delivered
          </span>
        );
      case 'SENT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-800 border border-sky-300">
            <Check className="w-3.5 h-3.5" /> Sent
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-300">
            <XCircle className="w-3.5 h-3.5 text-rose-600" /> Failed
          </span>
        );
      case 'UNCONFIGURED_CREDENTIALS':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Unconfigured
          </span>
        );
      case 'OPTED_OUT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
            Opted Out
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
            <Clock className="w-3.5 h-3.5" /> {status}
          </span>
        );
    }
  };

  const getTypeBadge = (type: string) => {
    switch (type) {
      case 'COMPLAINT_SUBMITTED':
        return <span className="text-xs font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">New Complaint</span>;
      case 'TECHNICIAN_ASSIGNED':
        return <span className="text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">Staff Assigned</span>;
      case 'STATUS_IN_PROGRESS':
        return <span className="text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">In Progress</span>;
      case 'STATUS_COMPLETED':
        return <span className="text-xs font-medium text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">Work Completed</span>;
      case 'STATUS_CLOSED':
        return <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">Closed & Verified</span>;
      case 'URGENT_ALERT':
        return <span className="text-xs font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded border border-red-300">🚨 Urgent Hazard</span>;
      default:
        return <span className="text-xs text-gray-600">{type}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 rounded-2xl p-6 text-white shadow-lg border border-emerald-800/40 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold tracking-wider uppercase">
                Official Meta Cloud API
              </span>
              <span className="text-xs text-slate-300 font-mono">Graph API {configInfo.apiVersion}</span>
            </div>
            <h2 className="text-2xl font-bold mt-2 font-display flex items-center gap-2 text-white">
              <MessageSquare className="w-7 h-7 text-emerald-400" />
              WhatsApp Notification Control Center
            </h2>
            <p className="text-sm text-emerald-100/80 mt-1 max-w-2xl">
              Real-time automated incident dispatch, technician task alerts, lifecycle status notifications, and Webhook delivery tracking via Meta WhatsApp Business Platform.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowTemplatesModal(true)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold flex items-center gap-1.5 transition-all"
            >
              <Info className="w-4 h-4 text-emerald-300" /> Message Templates
            </button>
            <button
              onClick={() => setShowTestModal(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md transition-all"
            >
              <Send className="w-4 h-4" /> Test Dispatch
            </button>
            <button
              onClick={handleRefresh}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white transition-all"
              title="Refresh Analytics"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Configuration Status Notice */}
        <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between text-xs text-emerald-200 gap-2">
          <div className="flex items-center gap-2">
            <div className={`w-2.5 h-2.5 rounded-full ${configInfo.isConfigured ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            <span>
              Gateway Status:{' '}
              <strong className={configInfo.isConfigured ? 'text-emerald-300' : 'text-amber-300'}>
                {configInfo.isConfigured ? 'Live (Meta WhatsApp Cloud API Active)' : 'Development Mode (Credentials Unset in .env)'}
              </strong>
            </span>
          </div>
          <div className="text-slate-300 font-mono text-[11px]">
            Webhook: <code className="bg-black/30 px-1.5 py-0.5 rounded text-emerald-300">/api/v1/whatsapp/webhook</code>
          </div>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Attempts</span>
          <div className="text-2xl font-bold text-slate-900 mt-1">{stats.TOTAL}</div>
          <span className="text-[11px] text-slate-400">All dispatches</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold text-sky-600 uppercase tracking-wider">Sent (API Accepted)</span>
          <div className="text-2xl font-bold text-sky-900 mt-1">{stats.SENT}</div>
          <span className="text-[11px] text-sky-600/80">Dispatched to Meta</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Delivered</span>
          <div className="text-2xl font-bold text-blue-900 mt-1">{stats.DELIVERED}</div>
          <span className="text-[11px] text-blue-600/80">Device received</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Read Receipts</span>
          <div className="text-2xl font-bold text-emerald-900 mt-1">{stats.READ}</div>
          <span className="text-[11px] text-emerald-600/80">Recipient viewed</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">Failed / Error</span>
          <div className="text-2xl font-bold text-rose-900 mt-1">{stats.FAILED}</div>
          <span className="text-[11px] text-rose-600/80">Delivery rejected</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold text-teal-600 uppercase tracking-wider">Delivery Rate</span>
          <div className="text-2xl font-bold text-teal-900 mt-1">{deliveryRate}%</div>
          <span className="text-[11px] text-teal-600/80">Verified receipt</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Ticket ID (CMP-2026...), phone, or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <button type="submit" className="px-3 py-2 bg-slate-800 text-white rounded-lg text-xs font-semibold hover:bg-slate-700">
            Search
          </button>
        </form>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="SENT">Sent</option>
            <option value="DELIVERED">Delivered</option>
            <option value="READ">Read</option>
            <option value="FAILED">Failed</option>
            <option value="UNCONFIGURED_CREDENTIALS">Unconfigured</option>
            <option value="OPTED_OUT">Opted Out</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-700"
          >
            <option value="">All Notification Types</option>
            <option value="COMPLAINT_SUBMITTED">New Complaint</option>
            <option value="TECHNICIAN_ASSIGNED">Staff Assigned</option>
            <option value="STATUS_IN_PROGRESS">In Progress</option>
            <option value="STATUS_COMPLETED">Work Completed</option>
            <option value="STATUS_CLOSED">Closed & Verified</option>
            <option value="URGENT_ALERT">Urgent Hazard Alert</option>
          </select>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex justify-between items-center bg-slate-50">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            WhatsApp Dispatch Audit Trail ({totalCount} total)
          </span>
          <span className="text-[11px] text-slate-500">Live Meta Cloud API event tracking</span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
            <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            Loading WhatsApp notification logs...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            No WhatsApp notification logs found matching your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                  <th className="p-3">Time</th>
                  <th className="p-3">Ticket ID</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Recipient</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Template</th>
                  <th className="p-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                      {new Date(log.createdAt).toLocaleString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                      })}
                    </td>
                    <td className="p-3 font-semibold text-slate-900 font-mono">
                      {log.ticketId}
                    </td>
                    <td className="p-3">
                      {getTypeBadge(log.notificationType)}
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-slate-900">{log.recipientName}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {log.recipientPhoneMasked || log.recipientPhone} • <span className="font-semibold text-slate-600">{log.recipientRole}</span>
                      </div>
                    </td>
                    <td className="p-3">
                      {getStatusBadge(log.status)}
                    </td>
                    <td className="p-3 text-slate-600 font-mono text-[11px]">
                      {log.templateName}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => setSelectedLog(log)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-colors"
                        title="View Full Payload & Timeline"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50">
            <div>Page {page} of {totalPages}</div>
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => fetchLogs(page - 1)}
                className="px-2.5 py-1 rounded border border-slate-300 disabled:opacity-40 hover:bg-white"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => fetchLogs(page + 1)}
                className="px-2.5 py-1 rounded border border-slate-300 disabled:opacity-40 hover:bg-white"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Log Detail Modal */}
      {selectedLog && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-emerald-600" />
                  Notification Audit Dossier
                </h3>
                <span className="text-xs text-slate-500 font-mono">{selectedLog.notificationId}</span>
              </div>
              <button onClick={() => setSelectedLog(null)} className="text-slate-400 hover:text-slate-700">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 p-2.5 rounded-lg border">
                <span className="text-slate-400 font-bold block text-[10px] uppercase">Ticket ID</span>
                <span className="font-mono font-bold text-slate-900">{selectedLog.ticketId}</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border">
                <span className="text-slate-400 font-bold block text-[10px] uppercase">Delivery Status</span>
                <div>{getStatusBadge(selectedLog.status)}</div>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border">
                <span className="text-slate-400 font-bold block text-[10px] uppercase">Recipient</span>
                <span className="font-medium text-slate-800">{selectedLog.recipientName} ({selectedLog.recipientRole})</span>
                <div className="text-[10px] text-slate-500 font-mono">{selectedLog.recipientPhoneMasked || selectedLog.recipientPhone}</div>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border">
                <span className="text-slate-400 font-bold block text-[10px] uppercase">Template Name</span>
                <span className="font-mono text-slate-800">{selectedLog.templateName}</span>
              </div>
            </div>

            {selectedLog.providerMessageId && (
              <div className="bg-blue-50 border border-blue-200 p-2.5 rounded-lg text-xs">
                <span className="font-bold text-blue-900 block text-[10px] uppercase">Meta Provider Message ID (wamid)</span>
                <span className="font-mono text-blue-800 break-all">{selectedLog.providerMessageId}</span>
              </div>
            )}

            {selectedLog.failureReason && (
              <div className="bg-rose-50 border border-rose-200 p-2.5 rounded-lg text-xs text-rose-800">
                <span className="font-bold text-rose-900 block text-[10px] uppercase">Failure Diagnostics</span>
                <p>{selectedLog.failureReason}</p>
              </div>
            )}

            <div className="bg-slate-50 p-3 rounded-lg border">
              <span className="text-slate-500 font-bold block text-[10px] uppercase mb-1.5">Rendered Message Body</span>
              <pre className="text-xs text-slate-800 whitespace-pre-wrap font-sans bg-white p-3 rounded border border-slate-200">
                {selectedLog.messageBody}
              </pre>
            </div>

            <div className="border-t pt-3 flex justify-between items-center text-xs text-slate-500">
              <span>Attempts: {selectedLog.attempts}</span>
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Test Dispatch Modal */}
      {showTestModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <Send className="w-5 h-5 text-emerald-600" />
                  Meta WhatsApp Test Dispatcher
                </h3>
                <p className="text-xs text-slate-500">Test live transmission or verify unconfigured fallback</p>
              </div>
              <button onClick={() => setShowTestModal(false)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>

            <form onSubmit={handleSendTestMessage} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Recipient Mobile Number</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    placeholder="+919876543210 (or 10-digit number)"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                </div>
                <span className="text-[10px] text-slate-500">Indian 10-digit numbers automatically prefix with +91</span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Notification Template Type</label>
                <select
                  value={testType}
                  onChange={(e) => setTestType(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg p-2 bg-white"
                >
                  <option value="COMPLAINT_SUBMITTED">Complaint Submitted (smartcampus_complaint_submitted)</option>
                  <option value="TECHNICIAN_ASSIGNED">Technician Assigned (smartcampus_technician_assigned)</option>
                  <option value="STATUS_IN_PROGRESS">Status In Progress (smartcampus_complaint_in_progress)</option>
                  <option value="STATUS_COMPLETED">Status Completed (smartcampus_complaint_completed)</option>
                  <option value="STATUS_CLOSED">Status Closed (smartcampus_complaint_closed)</option>
                  <option value="URGENT_ALERT">Urgent Alert (smartcampus_urgent_alert)</option>
                </select>
              </div>

              {testResult && (
                <div className={`p-3 rounded-lg text-xs border ${testResult.success ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                  {testResult.message}
                </div>
              )}

              <div className="border-t pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTestModal(false)}
                  className="px-3 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSendingTest}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow"
                >
                  {isSendingTest ? 'Dispatching...' : 'Send WhatsApp Message'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Templates Catalog Modal */}
      {showTemplatesModal && templateCatalog && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-600" />
                  Meta WhatsApp Message Templates Catalog
                </h3>
                <p className="text-xs text-slate-500">6 pre-defined Utility category templates for Meta Business Manager submission</p>
              </div>
              <button onClick={() => setShowTemplatesModal(false)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>

            <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-xs text-amber-900 space-y-1">
              <strong>Meta Business Manager Approval Guide:</strong>
              <p className="text-[11px] leading-relaxed">
                Submit these exact template names under <strong>WhatsApp Manager → Message Templates</strong> in your Meta Business Suite. Choose Category: <strong>UTILITY</strong> and Language: <strong>English (en)</strong>.
              </p>
            </div>

            <div className="space-y-3">
              {Object.entries(templateCatalog.templates || {}).map(([key, t]: any) => (
                <div key={key} className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-xs text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      {t.name}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500 uppercase">{t.category} • {t.variableCount} vars</span>
                  </div>
                  <p className="text-xs text-slate-600">{t.description}</p>
                  <pre className="text-[11px] font-mono text-slate-700 bg-white p-2.5 rounded border border-slate-200 whitespace-pre-wrap">
                    {t.formatBody(['{{1}}', '{{2}}', '{{3}}', '{{4}}', '{{5}}'])}
                  </pre>
                </div>
              ))}
            </div>

            <div className="border-t pt-3 flex justify-end">
              <button
                onClick={() => setShowTemplatesModal(false)}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
