import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import type { IComplaint, IAnalyticsOverview } from '../../types/index';
import { ComplaintCard } from '../../components/complaints/ComplaintCard';
import { ComplaintDetailModal } from '../../components/complaints/ComplaintDetailModal';
import { AssetManagementTab } from '../../components/admin/AssetManagementTab';
import { MaintenanceIntelligenceTab } from '../../components/admin/MaintenanceIntelligenceTab';
import { LifecycleSustainabilityTab } from '../../components/admin/LifecycleSustainabilityTab';
import { EmergencyDashboardTab } from '../../components/admin/EmergencyDashboardTab';
import { CampusLocationManagementTab } from '../../components/admin/CampusLocationManagementTab';
import { WhatsAppNotificationTab } from '../../components/admin/WhatsAppNotificationTab';
import { LiveComplaintAnalyticsTab } from '../../components/admin/LiveComplaintAnalyticsTab';
import { NotificationHistoryTab } from '../../components/admin/NotificationHistoryTab';
import { connectSocket } from '../../services/socket';
import { Users, User, AlertCircle, Clock, CheckCircle2, AlertTriangle, TrendingUp, Wrench, Download, Plus, Search, FileText, Check, X, ShieldAlert, Shield, Mail, KeyRound, Phone, Briefcase, Lock, Package, Brain, Siren, MapPin, MessageSquare, BarChart3, Bell } from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'complaints' | 'analytics' | 'emergency' | 'locations' | 'assets' | 'intelligence' | 'lifecycle' | 'whatsapp' | 'notifications' | 'users' | 'audit'>('complaints');

  // Original Admin Dashboard state
  const [analytics, setAnalytics] = useState<IAnalyticsOverview | null>(null);
  const [complaints, setComplaints] = useState<IComplaint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [filterDept, setFilterDept] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'named' | 'anonymous'>('all');
  const [filterStatus, setFilterStatus] = useState('');

  // User Directory & Creation state
  const [users, setUsers] = useState<any[]>([]);
  const [searchUser, setSearchUser] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'FACULTY' | 'STAFF'>('FACULTY');

  useEffect(() => {
    if (!showCreateModal) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCreateModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showCreateModal]);
  const [newUserDept, setNewUserDept] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');

  // Audit Logs state
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [searchAudit, setSearchAudit] = useState('');

  const fetchAdminData = async () => {
    setIsLoading(true);
    try {
      const [analyticsRes, complaintsRes] = await Promise.all([
        api.get('/admin/analytics/overview'),
        api.get('/complaints', {
          params: {
            department: filterDept || undefined,
            priority: filterPriority || undefined,
            type: filterType !== 'all' ? filterType : undefined,
            status: filterStatus || undefined,
          },
        }),
      ]);
      setAnalytics(analyticsRes.data);
      setComplaints(complaintsRes.data.complaints || []);
    } catch (err) {
      console.error('Failed to load admin analytics', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/admin/users');
      setUsers(res.data.users || []);
    } catch (err) {
      console.error('Failed to fetch users', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchAuditLogs = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/admin/audit-logs');
      setAuditLogs(res.data.logs || []);
    } catch (err) {
      console.error('Failed to fetch audit logs', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'complaints') {
      fetchAdminData();
    } else if (activeTab === 'users') {
      fetchUsers();
    } else if (activeTab === 'audit') {
      fetchAuditLogs();
    }
  }, [activeTab, filterDept, filterPriority, filterType, filterStatus]);

  // Synchronize admin tab and status filter with URL query parameter
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as any;
    const statusParam = params.get('status');
    const validTabs = ['complaints', 'emergency', 'locations', 'assets', 'intelligence', 'lifecycle', 'whatsapp', 'users', 'audit'];
    if (tabParam && validTabs.includes(tabParam)) {
      setActiveTab(tabParam);
    }
    if (statusParam) {
      setFilterStatus(statusParam);
    }
  }, []);

  const handleSelectTab = (tab: 'complaints' | 'analytics' | 'emergency' | 'locations' | 'assets' | 'intelligence' | 'lifecycle' | 'whatsapp' | 'notifications' | 'users' | 'audit') => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    window.history.pushState({}, '', url.toString());
  };

  const handleSetStatusFilter = (status: string) => {
    setFilterStatus(status);
    const url = new URL(window.location.href);
    if (status) {
      url.searchParams.set('status', status);
    } else {
      url.searchParams.delete('status');
    }
    window.history.pushState({}, '', url.toString());
  };

  const handleResetFilters = () => {
    setFilterDept('');
    setFilterPriority('');
    setFilterType('all');
    setFilterStatus('');
    const url = new URL(window.location.href);
    url.searchParams.delete('status');
    window.history.pushState({}, '', url.toString());
  };

  // Real-time updates via Socket.IO
  useEffect(() => {
    const socket = connectSocket();

    const handleComplaintUpdate = () => {
      if (activeTab === 'complaints') {
        fetchAdminData();
      }
    };

    socket.on('complaint:created', handleComplaintUpdate);
    socket.on('complaint:status_changed', handleComplaintUpdate);
    socket.on('complaint:assigned', handleComplaintUpdate);

    return () => {
      socket.off('complaint:created', handleComplaintUpdate);
      socket.off('complaint:status_changed', handleComplaintUpdate);
      socket.off('complaint:assigned', handleComplaintUpdate);
    };
  }, [activeTab]);

  const handleToggleUserStatus = async (userId: string, currentStatus: boolean) => {
    try {
      await api.patch(`/admin/users/${userId}`, { isActive: !currentStatus });
      fetchUsers();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update user status.');
    }
  };

  const handleUpdateUserRole = async (userId: string, newRole: string) => {
    try {
      await api.patch(`/admin/users/${userId}`, { role: newRole });
      fetchUsers();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update user role.');
    }
  };

  const handleUpdateUserDept = async (userId: string, newDept: string) => {
    try {
      await api.patch(`/admin/users/${userId}`, { department: newDept });
      fetchUsers();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update user department.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/admin/users', {
        name: newUserName,
        email: newUserEmail,
        password: newUserPassword,
        role: newUserRole,
        department: newUserDept,
        phone: newUserPhone,
      });
      alert(res.data.message || 'User created successfully.');
      setShowCreateModal(false);
      
      // Reset form fields
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserRole('FACULTY');
      setNewUserDept('');
      setNewUserPhone('');
      
      fetchUsers();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to create user.');
    }
  };

  const exportCSV = () => {
    if (!complaints.length) return;

    const headers = ['Ticket ID', 'Title', 'Category', 'Building', 'Room', 'Priority', 'Status', 'Assigned Dept', 'Reported By', 'Created At'];
    const rows = complaints.map((c) => [
      c.ticketId,
      `"${c.title.replace(/"/g, '""')}"`,
      c.categoryName || '',
      c.locationDetails?.buildingName || '',
      c.locationDetails?.roomNumber || '',
      c.priority,
      c.status,
      c.assignedDepartment || '',
      c.reportedByName || '',
      new Date(c.createdAt).toLocaleDateString(),
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `SmartCampus_Maintenance_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const metrics = analytics?.metrics;

  // Filtered Users list
  const filteredUsers = users.filter((u) => {
    const matchesSearch = u.name.toLowerCase().includes(searchUser.toLowerCase()) || 
                          u.email.toLowerCase().includes(searchUser.toLowerCase());
    const matchesRole = selectedRoleFilter ? u.role === selectedRoleFilter : true;
    return matchesSearch && matchesRole;
  });

  // Filtered Audit Logs list
  const filteredAuditLogs = auditLogs.filter((log) => {
    return log.action.toLowerCase().includes(searchAudit.toLowerCase()) ||
           log.performedByName.toLowerCase().includes(searchAudit.toLowerCase()) ||
           (log.targetUserName && log.targetUserName.toLowerCase().includes(searchAudit.toLowerCase()));
  });

  return (
    <div className="space-y-6">
      {/* Top Command Banner */}
      <div className="glass-card rounded-2xl p-6 border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-800 font-outfit">Admin Command Center</h1>
            <span className="text-xs bg-rose-50 text-rose-750 border border-rose-250 px-2.5 py-0.5 rounded-full font-bold">
              Super Admin View
            </span>
          </div>
          <p className="text-xs text-slate-505 font-semibold">
            Real-time analytics, SLA monitoring, user directories, audit logs, and privileged account provisioning.
          </p>
        </div>

        {activeTab === 'complaints' && (
          <button
            onClick={exportCSV}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-blue-600 font-bold text-xs border border-slate-200 flex items-center gap-2 transition-all cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export Maintenance CSV Report
          </button>
        )}

        {activeTab === 'users' && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-650 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-blue-500/20 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Provision Faculty / Staff
          </button>
        )}
      </div>

      {/* Tabs Navigation */}
      <div className="flex border-b border-slate-200 gap-6 text-xs font-bold uppercase tracking-wider px-1">
        <button
          onClick={() => handleSelectTab('complaints')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit ${
            activeTab === 'complaints'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Complaints & Dispatch
        </button>
        <button
          onClick={() => handleSelectTab('analytics')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit flex items-center gap-1.5 ${
            activeTab === 'analytics'
              ? 'border-blue-600 text-blue-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5 text-blue-600" />
          Live Analytics
        </button>
        <button
          onClick={() => handleSelectTab('emergency')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit flex items-center gap-1.5 ${
            activeTab === 'emergency'
              ? 'border-rose-600 text-rose-600 font-bold'
              : 'border-transparent text-rose-500 hover:text-rose-700'
          }`}
        >
          <Siren className="h-3.5 w-3.5 animate-pulse text-rose-600" />
          Emergency & SOS
        </button>
        <button
          onClick={() => handleSelectTab('locations')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit flex items-center gap-1.5 ${
            activeTab === 'locations'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MapPin className="h-3.5 w-3.5 text-indigo-500" />
          Campus Locations
        </button>
        <button
          onClick={() => handleSelectTab('assets')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit flex items-center gap-1.5 ${
            activeTab === 'assets'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Package className="h-3.5 w-3.5" />
          Campus Assets & Maintenance
        </button>
        <button
          onClick={() => handleSelectTab('intelligence')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit flex items-center gap-1.5 ${
            activeTab === 'intelligence'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Brain className="h-3.5 w-3.5 text-indigo-500" />
          Maintenance Intelligence
        </button>
        <button
          onClick={() => handleSelectTab('lifecycle')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit flex items-center gap-1.5 ${
            activeTab === 'lifecycle'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
          Lifecycle & Sustainability
        </button>
        <button
          onClick={() => handleSelectTab('whatsapp')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit flex items-center gap-1.5 ${
            activeTab === 'whatsapp'
              ? 'border-emerald-600 text-emerald-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
          WhatsApp Alerts
        </button>
        <button
          onClick={() => handleSelectTab('notifications')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit flex items-center gap-1.5 ${
            activeTab === 'notifications'
              ? 'border-blue-600 text-blue-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Bell className="h-3.5 w-3.5 text-blue-600" />
          SMS & WA History
        </button>
        <button
          onClick={() => handleSelectTab('users')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit ${
            activeTab === 'users'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          User Directory & Security
        </button>
        <button
          onClick={() => handleSelectTab('audit')}
          className={`pb-3 transition-colors cursor-pointer border-b-2 font-outfit ${
            activeTab === 'audit'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Access & Audit Logs
        </button>
      </div>

      {/* Tab Contents: 1. Complaints & Dispatch */}
      {activeTab === 'complaints' && (
        <>
          {/* Campus Facility Infrastructure Status Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="glass-card rounded-xl p-3 border border-slate-200/80 flex items-center gap-3">
              <img
                src="/campus_main.png"
                alt="Main Building"
                className="h-12 w-16 rounded-lg object-cover shadow-xs"
              />
              <div>
                <p className="text-xs font-bold text-slate-800">Main Campus & Administration</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.2 rounded">Optimal</span>
                  <span className="text-[10px] text-slate-400">Auditorium & Offices</span>
                </div>
              </div>
            </div>

            <div className="glass-card rounded-xl p-3 border border-slate-200/80 flex items-center gap-3">
              <img
                src="/campus_academic_block.png"
                alt="Academic Wing"
                className="h-12 w-16 rounded-lg object-cover shadow-xs"
              />
              <div>
                <p className="text-xs font-bold text-slate-800">Academic & Engineering Wing</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-1.5 py-0.2 rounded">Active SLA</span>
                  <span className="text-[10px] text-slate-400">Rooms 101-304</span>
                </div>
              </div>
            </div>

            <div className="glass-card rounded-xl p-3 border border-slate-200/80 flex items-center gap-3">
              <img
                src="/campus_computer_lab.png"
                alt="Computer Labs"
                className="h-12 w-16 rounded-lg object-cover shadow-xs"
              />
              <div>
                <p className="text-xs font-bold text-slate-800">Central Digital Computer Labs</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.2 rounded">99.8% Uptime</span>
                  <span className="text-[10px] text-slate-400">IT & Multimedia</span>
                </div>
              </div>
            </div>
          </div>

          {/* Metric Cards Strip (Clickable Filter Navigation) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3" role="region" aria-label="KPI Filters Navigation">
            <button
              type="button"
              onClick={handleResetFilters}
              aria-label={`Total Tickets: ${metrics?.totalComplaints || 0}. Click to show all tickets and clear filters.`}
              className="glass-card rounded-xl p-4 border border-slate-200 space-y-1 text-left hover:border-blue-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Tickets</span>
                <AlertCircle className="h-4 w-4 text-blue-650" />
              </div>
              <p className="text-2xl font-bold text-slate-800 font-outfit">{metrics?.totalComplaints || 0}</p>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('emergency')}
              aria-label="🚨 Women / SOS Emergency Incidents. Click to view emergency dashboard."
              className="glass-card rounded-xl p-4 border border-rose-200 bg-rose-50/50 space-y-1 text-left hover:border-rose-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-rose-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider">🚨 Women / SOS</span>
                <ShieldAlert className="h-4 w-4 text-rose-600 animate-pulse" />
              </div>
              <p className="text-2xl font-bold text-rose-800 font-outfit">
                {complaints.filter((c) => c.isEmergency || c.emergencyAlertSent || /women|safety|emergency/i.test(`${c.title} ${c.categoryName || ''}`)).length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFilterType('anonymous')}
              aria-label={`Anonymous Complaints: ${metrics?.anonymousCount || 0}. Click to filter anonymous complaints.`}
              className="glass-card rounded-xl p-4 border border-slate-200 space-y-1 text-left hover:border-amber-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-amber-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">Anonymous</span>
                <Lock className="h-4 w-4 text-amber-600" />
              </div>
              <p className="text-2xl font-bold text-amber-700 font-outfit">{metrics?.anonymousCount || 0}</p>
            </button>

            <button
              type="button"
              onClick={() => handleSetStatusFilter('Reported')}
              aria-label={`Unassigned / New: ${metrics?.reportedCount || 0}. Click to filter reported tickets.`}
              className="glass-card rounded-xl p-4 border border-slate-200 space-y-1 text-left hover:border-amber-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-amber-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Unassigned / New</span>
                <Clock className="h-4 w-4 text-amber-600" />
              </div>
              <p className="text-2xl font-bold text-amber-600 font-outfit">{metrics?.reportedCount || 0}</p>
            </button>

            <button
              type="button"
              onClick={() => handleSetStatusFilter('In Progress')}
              aria-label={`In Repair: ${metrics?.inProgressCount || 0}. Click to filter in-progress repairs.`}
              className="glass-card rounded-xl p-4 border border-slate-200 space-y-1 text-left hover:border-indigo-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">In Repair</span>
                <Wrench className="h-4 w-4 text-indigo-650" />
              </div>
              <p className="text-2xl font-bold text-indigo-600 font-outfit">{metrics?.inProgressCount || 0}</p>
            </button>

            <button
              type="button"
              onClick={() => handleSetStatusFilter('Resolved')}
              aria-label={`Resolved & Closed: ${(metrics?.resolvedCount || 0) + (metrics?.closedCount || 0)}. Click to filter resolved tickets.`}
              className="glass-card rounded-xl p-4 border border-slate-200 space-y-1 text-left hover:border-emerald-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Resolved & Closed</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-emerald-600 font-outfit">
                {(metrics?.resolvedCount || 0) + (metrics?.closedCount || 0)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleSetStatusFilter('Escalated')}
              aria-label={`SLA Breached / Escalated: ${metrics?.escalatedCount || 0}. Click to filter escalated tickets.`}
              className="glass-card rounded-xl p-4 border border-slate-200 space-y-1 text-left hover:border-rose-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-rose-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">SLA Breached</span>
                <AlertTriangle className="h-4 w-4 text-rose-600" />
              </div>
              <p className="text-2xl font-bold text-rose-600 font-outfit">{metrics?.escalatedCount || 0}</p>
            </button>
          </div>

          {/* Analytics Grid: Category & Staff Workload */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Category Breakdown */}
            <div className="glass-card rounded-2xl p-5 border border-slate-200 space-y-3">
              <h3 className="text-xs font-bold text-slate-650 uppercase tracking-wider flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-blue-600" /> Top Fault Categories
              </h3>

              <div className="space-y-2.5">
                {analytics?.categoryStats?.map((cat) => (
                  <div key={cat._id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <span className="font-bold text-slate-700">{cat._id}</span>
                    <span className="bg-blue-50 text-blue-600 border border-blue-200 px-2 py-0.5 rounded font-mono font-bold">
                      {cat.count} tickets
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Staff Workload */}
            <div className="lg:col-span-2 glass-card rounded-2xl p-5 border border-slate-200 space-y-3">
              <h3 className="text-xs font-bold text-slate-650 uppercase tracking-wider flex items-center gap-2">
                <Users className="h-4 w-4 text-amber-600" /> Technician Workload Audit
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="pb-2 font-bold uppercase tracking-wider text-[10px]">Technician</th>
                      <th className="pb-2 font-bold uppercase tracking-wider text-[10px]">Department</th>
                      <th className="pb-2 font-bold uppercase tracking-wider text-[10px]">Active Tasks</th>
                      <th className="pb-2 font-bold uppercase tracking-wider text-[10px]">Completed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics?.staffWorkload?.map((staff) => (
                      <tr key={staff._id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 font-bold text-slate-800">{staff.name}</td>
                        <td className="py-2.5 text-slate-500 font-semibold">{staff.department}</td>
                        <td className="py-2.5">
                          <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded font-mono font-bold">
                            {staff.activeCount}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded font-mono font-bold">
                            {staff.totalCompleted}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Master Complaints Grid */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-800 font-outfit">Master Dispatch Queue ({complaints.length})</h2>

              <div className="flex items-center gap-2.5 w-full sm:w-auto flex-wrap">
                {/* Complaint Type Switcher */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setFilterType('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      filterType === 'all'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterType('named')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      filterType === 'named'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Named
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterType('anonymous')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                      filterType === 'anonymous'
                        ? 'bg-amber-100 text-amber-900 border border-amber-300 shadow-xs'
                        : 'text-slate-500 hover:text-amber-800'
                    }`}
                  >
                    <span>🔒</span> Anonymous
                  </button>
                </div>

                <select
                  value={filterStatus}
                  onChange={(e) => handleSetStatusFilter(e.target.value)}
                  className="glass-input rounded-xl px-3 py-2 text-xs w-full sm:w-36"
                >
                  <option value="" className="bg-white text-slate-800">All Statuses</option>
                  <option value="Reported" className="bg-white text-slate-800">Reported</option>
                  <option value="Assigned" className="bg-white text-slate-800">Assigned</option>
                  <option value="In Progress" className="bg-white text-slate-800">In Progress</option>
                  <option value="Resolved" className="bg-white text-slate-800">Resolved</option>
                  <option value="Closed" className="bg-white text-slate-800">Closed</option>
                  <option value="Escalated" className="bg-white text-slate-800">Escalated</option>
                </select>

                <select
                  value={filterDept}
                  onChange={(e) => setFilterDept(e.target.value)}
                  className="glass-input rounded-xl px-3 py-2 text-xs w-full sm:w-44"
                >
                  <option value="" className="bg-white text-slate-800">All Departments</option>
                  <option value="Security & Women Safety Cell" className="bg-white text-slate-800">🚨 Security & Women Safety</option>
                  <option value="Electrical Maintenance" className="bg-white text-slate-800">Electrical Maintenance</option>
                  <option value="Plumbing Unit" className="bg-white text-slate-800">Plumbing Unit</option>
                  <option value="IT & Multimedia Support" className="bg-white text-slate-800">IT & Support</option>
                  <option value="Civil & Furniture" className="bg-white text-slate-800">Civil & Furniture</option>
                </select>

                <select
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value)}
                  className="glass-input rounded-xl px-3 py-2 text-xs w-full sm:w-36"
                >
                  <option value="" className="bg-white text-slate-800">All Priorities</option>
                  <option value="Urgent" className="bg-white text-slate-800">🚨 Urgent (SMS Alert)</option>
                  <option value="High" className="bg-white text-slate-800">High</option>
                  <option value="Medium" className="bg-white text-slate-800">Medium</option>
                  <option value="Low" className="bg-white text-slate-800">Low</option>
                </select>

                {(filterStatus || filterDept || filterPriority || filterType !== 'all') && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-lg font-semibold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                    title="Clear all active filters"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {isLoading ? (
              <div className="py-12 text-center text-slate-400">Loading master queue...</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {complaints.map((comp) => (
                  <ComplaintCard
                    key={comp._id}
                    complaint={comp}
                    onSelect={(c) => setSelectedComplaintId(c._id)}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Tab Contents: 2. User Directory & Security */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-800 font-outfit">User & Security Directory</h2>
            
            <div className="flex items-center gap-3 w-full sm:w-auto flex-wrap">
              <a
                href="/api/v1/auth/export-users-excel"
                download="smart_campus_login_dataset.xlsx"
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer shrink-0"
                title="Download user directory in Excel format"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export to Excel (.xlsx)</span>
              </a>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchUser}
                  onChange={(e) => setSearchUser(e.target.value)}
                  placeholder="Search users or email..."
                  className="w-full glass-input rounded-xl pl-9 pr-3.5 py-2 text-xs"
                />
              </div>

              <select
                value={selectedRoleFilter}
                onChange={(e) => setSelectedRoleFilter(e.target.value)}
                className="glass-input rounded-xl px-3 py-2 text-xs w-full sm:w-40"
              >
                <option value="" className="bg-white text-slate-800">All Roles</option>
                <option value="STUDENT" className="bg-white text-slate-800">Student</option>
                <option value="FACULTY" className="bg-white text-slate-800">Faculty</option>
                <option value="STAFF" className="bg-white text-slate-800">Staff / Tech</option>
                <option value="ADMIN" className="bg-white text-slate-800">Admin</option>
              </select>
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-slate-400">Loading user directory...</div>
          ) : (
            <div className="glass-card rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                      <th className="p-4">User Details</th>
                      <th className="p-4">Role</th>
                      <th className="p-4">Department</th>
                      <th className="p-4">Email verified</th>
                      <th className="p-4 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 font-medium">
                          No users found matching parameters.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((user) => (
                        <tr key={user._id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={user.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.name}`}
                                alt={user.name}
                                className="h-9 w-9 rounded-full bg-slate-150 border border-slate-200"
                              />
                              <div>
                                <p className="font-bold text-slate-800">{user.name}</p>
                                <p className="text-[11px] text-slate-400 font-semibold">{user.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="p-4">
                            <select
                              value={user.role}
                              onChange={(e) => handleUpdateUserRole(user._id, e.target.value)}
                              disabled={user.role === 'ADMIN'}
                              className="glass-input rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase cursor-pointer disabled:opacity-50"
                            >
                              <option value="STUDENT">Student</option>
                              <option value="FACULTY">Faculty</option>
                              <option value="STAFF">Technician</option>
                              <option value="ADMIN" disabled>Admin</option>
                            </select>
                          </td>
                          <td className="p-4">
                            <input
                              type="text"
                              value={user.department || ''}
                              onChange={(e) => handleUpdateUserDept(user._id, e.target.value)}
                              onBlur={(e) => handleUpdateUserDept(user._id, e.target.value)}
                              placeholder="Not Assigned"
                              className="glass-input rounded-lg px-2 py-1 text-[11px] w-36 font-semibold"
                            />
                          </td>
                          <td className="p-4">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[10px] uppercase border ${
                              user.isEmailVerified 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}>
                              {user.isEmailVerified ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                              {user.isEmailVerified ? 'Verified' : 'Pending'}
                            </span>
                          </td>
                          <td className="p-4 text-center">
                            <button
                              onClick={() => handleToggleUserStatus(user._id, user.isActive)}
                              disabled={user.role === 'ADMIN'}
                              className={`px-3 py-1.5 rounded-xl font-bold text-[11px] border cursor-pointer transition-all disabled:opacity-40 ${
                                user.isActive
                                  ? 'bg-emerald-50 border-emerald-250 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-rose-50 border-rose-250 text-rose-700 hover:bg-rose-100'
                              }`}
                            >
                              {user.isActive ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab Contents: 3. Access & Audit Logs */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-800 font-outfit">Security & Access Audit Trail</h2>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchAudit}
                onChange={(e) => setSearchAudit(e.target.value)}
                placeholder="Search by action, performer, or target..."
                className="w-full glass-input rounded-xl pl-9 pr-3.5 py-2 text-xs"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-slate-400">Loading security logs...</div>
          ) : (
            <div className="glass-card rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                      <th className="p-4">Action</th>
                      <th className="p-4">Performed By</th>
                      <th className="p-4">Target User</th>
                      <th className="p-4">Log Details</th>
                      <th className="p-4 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 font-medium">
                          No audit logs recorded yet.
                        </td>
                      </tr>
                    ) : (
                      filteredAuditLogs.map((log) => (
                        <tr key={log._id} className="hover:bg-slate-50/50 transition-colors font-semibold">
                          <td className="p-4">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase ${
                              log.action === 'ROLE_CHANGE' 
                                ? 'bg-amber-50 text-amber-700 border-amber-250' 
                                : log.action === 'USER_CREATION' 
                                ? 'bg-blue-50 text-blue-700 border-blue-250' 
                                : log.action.includes('DEACTIVATION') 
                                ? 'bg-rose-50 text-rose-700 border-rose-250' 
                                : 'bg-emerald-50 text-emerald-700 border-emerald-250'
                            }`}>
                              <FileText className="h-3 w-3" />
                              {log.action}
                            </span>
                          </td>
                          <td className="p-4 text-slate-700 font-bold">
                            {log.performedByName}
                          </td>
                          <td className="p-4 text-slate-800">
                            {log.targetUserName || 'N/A'}
                          </td>
                          <td className="p-4 text-slate-500 font-mono text-[10px]">
                            {log.details ? JSON.stringify(log.details) : '{}'}
                          </td>
                          <td className="p-4 text-slate-400 text-right text-[11px]">
                            {new Date(log.timestamp).toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab Contents: Emergency & SOS Dispatch */}
      {activeTab === 'emergency' && <EmergencyDashboardTab />}

      {/* Tab Contents: Campus Locations & Facility Zones */}
      {activeTab === 'locations' && <CampusLocationManagementTab />}

      {/* Tab Contents: 4. Campus Assets & Maintenance */}
      {activeTab === 'assets' && <AssetManagementTab />}

      {/* Tab Contents: 5. Maintenance Intelligence */}
      {activeTab === 'intelligence' && <MaintenanceIntelligenceTab />}

      {/* Tab Contents: 6. Lifecycle & Sustainability */}
      {activeTab === 'lifecycle' && <LifecycleSustainabilityTab />}

      {/* Tab Contents: 7. WhatsApp Cloud API Monitoring */}
      {activeTab === 'whatsapp' && <WhatsAppNotificationTab />}

      {/* Tab Contents: Live Analytics Dashboard */}
      {activeTab === 'analytics' && <LiveComplaintAnalyticsTab />}

      {/* Tab Contents: Central Notification History & Delivery Audit */}
      {activeTab === 'notifications' && <NotificationHistoryTab />}


      {/* Privileged Account Creation Modal */}
      {showCreateModal && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in overflow-y-auto"
          onClick={() => setShowCreateModal(false)}
        >
          <div 
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl space-y-4 relative z-10 my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-850 font-outfit flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-indigo-650" />
                Provision Privileged Account
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="h-7 w-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Prof. Albert Einstein"
                    className="w-full glass-input rounded-xl pl-9 pr-3.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Official College Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="einstein@adhiyamaan.ac.in"
                    className="w-full glass-input rounded-xl pl-9 pr-3.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Temporary Password</label>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full glass-input rounded-xl pl-9 pr-3.5 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Select Role</label>
                  <div className="relative">
                    <Shield className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <select
                      value={newUserRole}
                      onChange={(e: any) => setNewUserRole(e.target.value)}
                      className="w-full glass-input rounded-xl pl-9 pr-3.5 py-2 text-xs cursor-pointer"
                    >
                      <option value="FACULTY">Faculty</option>
                      <option value="STAFF">Technician</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Assign Department</label>
                  <div className="relative">
                    <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={newUserDept}
                      onChange={(e) => setNewUserDept(e.target.value)}
                      placeholder="Physics Dept"
                      className="w-full glass-input rounded-xl pl-9 pr-3.5 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Phone Number</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="tel"
                      value={newUserPhone}
                      onChange={(e) => setNewUserPhone(e.target.value)}
                      placeholder="+91 9876543210"
                      className="w-full glass-input rounded-xl pl-9 pr-3.5 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-650 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-blue-500/20 transition-all cursor-pointer mt-2"
              >
                Provision Account & Issue Activation Request
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Complaint Detail Modal */}
      {selectedComplaintId && (
        <ComplaintDetailModal
          complaintId={selectedComplaintId}
          onClose={() => setSelectedComplaintId(null)}
          onUpdate={fetchAdminData}
        />
      )}
    </div>
  );
};
