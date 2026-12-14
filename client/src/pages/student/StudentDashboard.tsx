import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import type { IComplaint } from '../../types/index';
import { ComplaintCard } from '../../components/complaints/ComplaintCard';
import { NewComplaintModal } from '../../components/complaints/NewComplaintModal';
import { ComplaintDetailModal } from '../../components/complaints/ComplaintDetailModal';
import { StudentSidebar, type StudentNavView } from '../../components/common/StudentSidebar';
import { StudentBottomNav } from '../../components/common/StudentBottomNav';
import { useAuth } from '../../context/AuthContext';
import { connectSocket } from '../../services/socket';
import { 
  Plus, Search, Filter, AlertCircle, Clock, CheckCircle2, ShieldCheck, 
  Menu, Building2, Bell, Check, LogOut, X
} from 'lucide-react';

export type MyComplaintsFilter = 'all' | 'active' | 'resolved' | 'closed';

export const StudentDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [complaints, setComplaints] = useState<IComplaint[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Navigation & Mobile Drawer State
  const [currentNavView, setCurrentNavView] = useState<StudentNavView>('overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedType, setSelectedType] = useState<'all' | 'named' | 'anonymous'>('all');

  // My Complaints Filter & Search State
  const [myComplaintsFilter, setMyComplaintsFilter] = useState<MyComplaintsFilter>('all');
  const [mySearchTerm, setMySearchTerm] = useState('');

  // Notifications State
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);

  // Modals
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);

  const fetchComplaints = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/complaints', {
        params: {
          search: searchTerm || undefined,
          status: selectedStatus || undefined,
          type: selectedType !== 'all' ? selectedType : undefined,
        },
      });
      setComplaints(res.data.complaints || []);
    } catch (err) {
      console.error('Failed to fetch complaints', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, [selectedStatus, selectedType]);

  // Real-time live updates via Socket.IO
  useEffect(() => {
    const socket = connectSocket();

    const handleUpdate = () => {
      fetchComplaints();
    };

    socket.on('complaint:status_changed', handleUpdate);
    socket.on('complaint:assigned', handleUpdate);
    socket.on('complaint:created', handleUpdate);

    return () => {
      socket.off('complaint:status_changed', handleUpdate);
      socket.off('complaint:assigned', handleUpdate);
      socket.off('complaint:created', handleUpdate);
    };
  }, [selectedStatus, selectedType]);

  // Synchronize routing and query parameters with browser URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') as StudentNavView | null;
    const statusParam = params.get('status') as MyComplaintsFilter | null;
    if (viewParam && ['overview', 'my-complaints', 'notifications', 'profile'].includes(viewParam)) {
      setCurrentNavView(viewParam);
    }
    if (statusParam && ['all', 'active', 'resolved', 'closed'].includes(statusParam)) {
      setMyComplaintsFilter(statusParam);
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const viewParam = params.get('view') as StudentNavView | null;
      const statusParam = params.get('status') as MyComplaintsFilter | null;
      if (viewParam && ['overview', 'my-complaints', 'notifications', 'profile'].includes(viewParam)) {
        setCurrentNavView(viewParam);
      } else {
        setCurrentNavView('overview');
      }
      if (statusParam && ['all', 'active', 'resolved', 'closed'].includes(statusParam)) {
        setMyComplaintsFilter(statusParam);
      } else {
        setMyComplaintsFilter('all');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSelectNavView = (view: StudentNavView) => {
    setCurrentNavView(view);
    const url = new URL(window.location.href);
    url.searchParams.set('view', view);
    if (view !== 'my-complaints') {
      url.searchParams.delete('status');
    }
    window.history.pushState({}, '', url.toString());
  };

  const navigateToMyComplaints = (filter: MyComplaintsFilter = 'all') => {
    setMyComplaintsFilter(filter);
    setCurrentNavView('my-complaints');
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'my-complaints');
    if (filter !== 'all') {
      url.searchParams.set('status', filter);
    } else {
      url.searchParams.delete('status');
    }
    window.history.pushState({}, '', url.toString());
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchComplaints();
  };

  const handleUpvote = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.post(`/complaints/${id}/upvote`);
      fetchComplaints();
    } catch (err) {
      console.error('Failed to upvote', err);
    }
  };

  // Filter complaints for "My Complaints" view
  const myComplaints = complaints.filter((c) => {
    if (!user) return false;
    const authorId = user.id || (user as any)._id || (user as any).userId;
    const reportedById = (c.reportedBy as any)?._id || c.reportedBy;
    const reporterUserId = (c.reporterUserId as any)?._id || c.reporterUserId;
    return (
      (authorId && reportedById && String(reportedById) === String(authorId)) ||
      (authorId && reporterUserId && String(reporterUserId) === String(authorId)) ||
      (c.reportedByName && user.name && c.reportedByName.toLowerCase().includes(user.name.toLowerCase()))
    );
  });

  // Metrics specifically aligned with the logged-in student's issues
  const myTotalCount = myComplaints.length;
  const myActiveCount = myComplaints.filter((c) =>
    ['Reported', 'Assigned', 'Accepted', 'In Progress', 'Escalated'].includes(c.status)
  ).length;
  const myPendingVerifyCount = myComplaints.filter((c) => c.status === 'Resolved').length;
  const myClosedCount = myComplaints.filter((c) => ['Closed', 'Verified'].includes(c.status)).length;

  // Filtered complaints displayed in "My Complaints" view
  const filteredMyComplaints = myComplaints.filter((c) => {
    if (myComplaintsFilter === 'active') {
      if (!['Reported', 'Assigned', 'Accepted', 'In Progress', 'Escalated'].includes(c.status)) return false;
    } else if (myComplaintsFilter === 'resolved') {
      if (c.status !== 'Resolved') return false;
    } else if (myComplaintsFilter === 'closed') {
      if (!['Closed', 'Verified'].includes(c.status)) return false;
    }

    if (mySearchTerm.trim()) {
      const q = mySearchTerm.toLowerCase();
      const matchTitle = c.title.toLowerCase().includes(q);
      const matchTicket = c.ticketId.toLowerCase().includes(q);
      const matchRoom = (c.locationRoom || '').toLowerCase().includes(q);
      const matchDesc = (c.description || '').toLowerCase().includes(q);
      if (!matchTitle && !matchTicket && !matchRoom && !matchDesc) return false;
    }
    return true;
  });

  // Dynamic Real-time Notifications for Student & Faculty Portal
  const dynamicNotifications = React.useMemo(() => {
    const sourceList = myComplaints.length > 0 ? myComplaints : complaints.slice(0, 8);

    return sourceList.map((c) => {
      let title = `Update on ${c.title}`;
      let desc = `Ticket ${c.ticketId} is currently ${c.status}.`;
      let unread = c.status !== 'Closed';

      if (c.isEmergency || c.emergencyAlertSent) {
        title = `🚨 Emergency Protocol Active: ${c.title}`;
        desc = `Emergency safety protocol active for ${c.campusFacility || 'Campus Zone'}, Room: ${c.locationRoom || 'Site'}. Authorities notified.`;
      } else if (c.status === 'Assigned') {
        title = `Technician Assigned to ${c.title}`;
        desc = `${c.assignedDepartment || 'Maintenance department'} technician assigned to ${c.locationRoom || c.campusFacility || 'site'}.`;
      } else if (c.status === 'In Progress' || c.status === 'Accepted') {
        title = `Work In Progress: ${c.title}`;
        desc = `Active repair work underway at ${c.locationRoom || c.campusFacility || 'site'}.`;
      } else if (c.status === 'Resolved') {
        title = `Repair Completed: ${c.title}`;
        desc = `Maintenance work is complete. Please inspect the repair and submit verification.`;
      } else if (c.status === 'Closed' || c.status === 'Verified') {
        title = `Repair Verified & Closed: ${c.title}`;
        desc = `The repair for ${c.locationRoom || c.campusFacility || 'site'} has been verified and ticket closed.`;
        unread = false;
      } else {
        title = `Complaint Registered: ${c.title}`;
        desc = `Ticket recorded in ${c.campusFacility || 'Campus Facility'}. Awaiting departmental review.`;
      }

      const diffMs = Date.now() - new Date(c.updatedAt || c.createdAt).getTime();
      const diffMins = Math.floor(diffMs / 60000);
      let timeAgo = 'Just now';
      if (diffMins >= 1 && diffMins < 60) timeAgo = `${diffMins} mins ago`;
      else if (diffMins >= 60 && diffMins < 1440) {
        const hours = Math.floor(diffMins / 60);
        timeAgo = `${hours} hour${hours > 1 ? 's' : ''} ago`;
      } else if (diffMins >= 1440) {
        const days = Math.floor(diffMins / 1440);
        timeAgo = `${days} day${days > 1 ? 's' : ''} ago`;
      }

      return {
        id: `notif-${c._id}`,
        complaintId: c._id,
        ticketId: c.ticketId,
        title,
        desc,
        time: timeAgo,
        status: c.status,
        isEmergency: Boolean(c.isEmergency || c.emergencyAlertSent),
        unread: !readNotifIds.includes(c._id) && unread,
      };
    });
  }, [myComplaints, complaints, readNotifIds]);

  const unreadNotifCount = dynamicNotifications.filter((n) => n.unread).length;

  const handleOpenNotificationTicket = (notif: { complaintId: string; ticketId: string }) => {
    if (!readNotifIds.includes(notif.complaintId)) {
      setReadNotifIds((prev) => [...prev, notif.complaintId]);
    }
    setSelectedComplaintId(notif.complaintId || notif.ticketId);
  };

  const markAllNotifsAsRead = () => {
    setReadNotifIds(dynamicNotifications.map((n) => n.complaintId));
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row relative overflow-x-hidden">
      {/* 1. Left Sidebar Navigation (Desktop Fixed + Mobile Overlay) */}
      <StudentSidebar
        currentView={currentNavView}
        onSelectView={handleSelectNavView}
        onOpenReportModal={() => setIsNewModalOpen(true)}
        isMobileMenuOpen={isMobileMenuOpen}
        setIsMobileMenuOpen={setIsMobileMenuOpen}
        notificationCount={unreadNotifCount}
      />

      {/* 2. Main Content Area */}
      <div className={`main-area flex-1 md:pl-64 flex flex-col min-h-screen w-full overflow-x-hidden pb-20 md:pb-8 ${isMobileMenuOpen ? 'menu-open' : ''}`}>
        {/* Mobile Header Bar */}
        <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              data-testid="mobile-menu-button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              aria-label="Open sidebar menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                <Building2 className="h-4 w-4" />
              </div>
              <span className="font-outfit font-bold text-base text-slate-900 tracking-tight">
                smartcampus
              </span>
            </div>
          </div>
        </header>

        {/* Dynamic View Body */}
        <main className="p-4 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* ========================================================== */}
          {/* VIEW A: OVERVIEW (Default Dashboard)                        */}
          {/* ========================================================== */}
          {currentNavView === 'overview' && (
            <div className="space-y-6 animate-in fade-in-50 duration-150">
              {/* Top Banner with College Identity */}
              <div className="glass-card rounded-2xl p-6 border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative overflow-hidden">
                <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 h-64 w-64 bg-blue-600/5 rounded-full blur-3xl pointer-events-none" />

                <div className="space-y-1.5 z-10">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                      Adhiyamaan College of Engineering
                    </span>
                    {user?.role === 'FACULTY' ? (
                      <span className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse" />
                        👨‍🏫 Faculty & Academic Portal ({user?.department || 'CSE Department'})
                      </span>
                    ) : (
                      <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full font-semibold">
                        🎓 Student Portal
                      </span>
                    )}
                  </div>
                  <h1 className="text-2xl font-bold text-slate-800 font-outfit">
                    {user?.role === 'FACULTY' ? `Welcome Prof. ${user?.name}` : `Welcome back, ${user?.name || 'Alex Smith'}`}
                  </h1>
                  <p className="text-xs text-slate-500 font-medium max-w-2xl">
                    {user?.role === 'FACULTY'
                      ? 'Academic Faculty Portal. Direct campus issue reporting, priority departmental maintenance escalation, and classroom infrastructure tracking.'
                      : 'Centralized campus maintenance portal. Monitor facility operations across Main Building, Academic Wings, and Computing Labs.'}
                  </p>
                </div>

                <button
                  onClick={() => setIsNewModalOpen(true)}
                  className="z-10 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs shadow-xl shadow-blue-500/20 flex items-center gap-2 transition-all hover:scale-105 cursor-pointer shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  {user?.role === 'FACULTY' ? 'Report Classroom / Lab Issue' : 'Report New Campus Issue'}
                </button>
              </div>

              {/* Faculty Department Infrastructure & Equipment Hub (Visible to Faculty Persona) */}
              {user?.role === 'FACULTY' && (
                <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-900 via-slate-900 to-blue-950 text-white border border-indigo-700/40 shadow-xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-indigo-800/60 pb-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 px-2 py-0.5 rounded-full">
                          Faculty Priority Escalation Active
                        </span>
                        <span className="text-[11px] text-indigo-300 font-medium">
                          Dept: {user?.department || 'Computer Science & Engineering'}
                        </span>
                      </div>
                      <h3 className="text-base font-bold font-outfit text-white">
                        Academic Department Facility & Equipment Hub
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsNewModalOpen(true)}
                      className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Priority Faculty Escalation
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                      <p className="text-[10px] text-indigo-300 font-bold uppercase">Smart Classrooms</p>
                      <p className="text-sm font-bold text-white">Room 101, 204, 301</p>
                      <p className="text-[10px] text-emerald-400 font-medium">All Projectors Operational</p>
                    </div>
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                      <p className="text-[10px] text-indigo-300 font-bold uppercase">Computing Facilities</p>
                      <p className="text-sm font-bold text-white">Lab 1 & Multimedia Lab</p>
                      <p className="text-[10px] text-emerald-400 font-medium">High-Speed LAN 99.8%</p>
                    </div>
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                      <p className="text-[10px] text-indigo-300 font-bold uppercase">Auditorium / AV</p>
                      <p className="text-sm font-bold text-white">Seminar Hall A</p>
                      <p className="text-[10px] text-blue-300 font-medium">Sound System Verified</p>
                    </div>
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                      <p className="text-[10px] text-indigo-300 font-bold uppercase">Faculty Response SLA</p>
                      <p className="text-sm font-bold text-white">Guaranteed &lt; 12 Hours</p>
                      <p className="text-[10px] text-amber-300 font-medium">Dean Office Notified</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Campus Facility & Infrastructure Visual Cards */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    {user?.role === 'FACULTY' ? 'Academic Infrastructure Monitored' : 'Campus Infrastructure & Facilities Monitored'}
                  </h2>
                  <span className="text-[11px] text-blue-600 font-semibold">Live Status Active</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Card 1: Central Computer Center */}
                  <div className="glass-card rounded-2xl overflow-hidden border border-slate-200/80 group hover:shadow-xl transition-all duration-300">
                    <div className="h-36 w-full relative overflow-hidden">
                      <img
                        src="/campus_computer_lab.png"
                        alt="Central Computer Center"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                      <div className="absolute top-2.5 right-2.5 bg-emerald-500/90 text-white font-bold text-[10px] px-2 py-0.5 rounded-full backdrop-blur-xs flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                        Operational
                      </div>
                      <div className="absolute bottom-2.5 left-3 right-3 text-white">
                        <p className="font-bold text-sm tracking-tight">Computer Labs & IT Center</p>
                        <p className="text-[11px] text-slate-300">Lab 1, Lab 2 & Multimedia Systems</p>
                      </div>
                    </div>
                    <div className="p-3.5 flex items-center justify-between text-xs bg-white/60">
                      <span className="text-slate-600 font-medium">IT & AV Support</span>
                      <button
                        type="button"
                        onClick={() => setIsNewModalOpen(true)}
                        className="text-blue-600 hover:text-blue-700 font-bold text-[11px] cursor-pointer"
                      >
                        Report Lab Issue →
                      </button>
                    </div>
                  </div>

                  {/* Card 2: Academic & Department Wing */}
                  <div className="glass-card rounded-2xl overflow-hidden border border-slate-200/80 group hover:shadow-xl transition-all duration-300">
                    <div className="h-36 w-full relative overflow-hidden">
                      <img
                        src="/campus_academic_block.png"
                        alt="Academic & Department Block"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                      <div className="absolute top-2.5 right-2.5 bg-blue-500/90 text-white font-bold text-[10px] px-2 py-0.5 rounded-full backdrop-blur-xs flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        Active Classrooms
                      </div>
                      <div className="absolute bottom-2.5 left-3 right-3 text-white">
                        <p className="font-bold text-sm tracking-tight">Academic & Lecture Halls</p>
                        <p className="text-[11px] text-slate-300">Engineering Blocks & Workshop Area</p>
                      </div>
                    </div>
                    <div className="p-3.5 flex items-center justify-between text-xs bg-white/60">
                      <span className="text-slate-600 font-medium">Civil & Electrical Unit</span>
                      <button
                        type="button"
                        onClick={() => setIsNewModalOpen(true)}
                        className="text-blue-600 hover:text-blue-700 font-bold text-[11px] cursor-pointer"
                      >
                        Report Block Issue →
                      </button>
                    </div>
                  </div>

                  {/* Card 3: Main Administrative Portico */}
                  <div className="glass-card rounded-2xl overflow-hidden border border-slate-200/80 group hover:shadow-xl transition-all duration-300">
                    <div className="h-36 w-full relative overflow-hidden">
                      <img
                        src="/campus_main.png"
                        alt="Main Campus Building"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                      <div className="absolute top-2.5 right-2.5 bg-indigo-500/90 text-white font-bold text-[10px] px-2 py-0.5 rounded-full backdrop-blur-xs flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        Administration
                      </div>
                      <div className="absolute bottom-2.5 left-3 right-3 text-white">
                        <p className="font-bold text-sm tracking-tight">Main Campus & Portico</p>
                        <p className="text-[11px] text-slate-300">Auditorium, Library & Seminar Halls</p>
                      </div>
                    </div>
                    <div className="p-3.5 flex items-center justify-between text-xs bg-white/60">
                      <span className="text-slate-600 font-medium">Sanitation & Estate Team</span>
                      <button
                        type="button"
                        onClick={() => setIsNewModalOpen(true)}
                        className="text-blue-600 hover:text-blue-700 font-bold text-[11px] cursor-pointer"
                      >
                        Report Campus Issue →
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Stat Cards Strip (Clickable Navigation to My Complaints) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" role="region" aria-label="Complaint Statistics Navigation">
                <button
                  type="button"
                  onClick={() => navigateToMyComplaints('all')}
                  aria-label={`Total My Issues: ${myTotalCount} tickets. Click to view all.`}
                  className="glass-card rounded-xl p-4 border border-slate-200 flex items-center justify-between text-left hover:border-blue-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer group focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-200 group-hover:scale-110 transition-transform">
                      <AlertCircle className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total My Issues</p>
                      <p className="text-xl font-bold text-slate-800 font-outfit">{myTotalCount}</p>
                    </div>
                  </div>
                  <span className="text-slate-300 group-hover:text-blue-600 group-hover:translate-x-1 transition-all text-xs font-bold hidden sm:inline">
                    →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateToMyComplaints('active')}
                  aria-label={`Active Repairs: ${myActiveCount} tickets. Click to view.`}
                  className="glass-card rounded-xl p-4 border border-slate-200 flex items-center justify-between text-left hover:border-amber-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer group focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 group-hover:scale-110 transition-transform">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Active Repairs</p>
                      <p className="text-xl font-bold text-slate-800 font-outfit">{myActiveCount}</p>
                    </div>
                  </div>
                  <span className="text-slate-300 group-hover:text-amber-600 group-hover:translate-x-1 transition-all text-xs font-bold hidden sm:inline">
                    →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateToMyComplaints('resolved')}
                  aria-label={`Pending Verification: ${myPendingVerifyCount} tickets. Click to view.`}
                  className="glass-card rounded-xl p-4 border border-slate-200 flex items-center justify-between text-left hover:border-teal-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer group focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center border border-teal-200 group-hover:scale-110 transition-transform">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pending Verification</p>
                      <p className="text-xl font-bold text-teal-600 font-outfit">{myPendingVerifyCount}</p>
                    </div>
                  </div>
                  <span className="text-slate-300 group-hover:text-teal-600 group-hover:translate-x-1 transition-all text-xs font-bold hidden sm:inline">
                    →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateToMyComplaints('closed')}
                  aria-label={`Closed and Verified: ${myClosedCount} tickets. Click to view.`}
                  className="glass-card rounded-xl p-4 border border-slate-200 flex items-center justify-between text-left hover:border-emerald-400 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer group focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 group-hover:scale-110 transition-transform">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Closed & Verified</p>
                      <p className="text-xl font-bold text-emerald-650 font-outfit">{myClosedCount}</p>
                    </div>
                  </div>
                  <span className="text-slate-300 group-hover:text-emerald-650 group-hover:translate-x-1 transition-all text-xs font-bold hidden sm:inline">
                    →
                  </span>
                </button>
              </div>

              {/* Search & Filter Controls */}
              <div className="glass-card rounded-xl p-4 border border-slate-200 flex flex-col md:flex-row gap-3 items-center justify-between">
                <form onSubmit={handleSearchSubmit} className="relative w-full md:w-96">
                  <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search tickets by ID, room (e.g. Room 101), or issue title..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="glass-input w-full pl-9 pr-4 py-2.5 rounded-xl text-xs"
                  />
                </form>

                <div className="flex items-center gap-2 w-full md:w-auto flex-wrap sm:flex-nowrap">
                  {/* Named vs Anonymous Filter */}
                  <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs w-full sm:w-auto justify-center">
                    <button
                      type="button"
                      onClick={() => setSelectedType('all')}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                        selectedType === 'all'
                          ? 'bg-white text-blue-600 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedType('named')}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                        selectedType === 'named'
                          ? 'bg-white text-blue-600 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Named
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedType('anonymous')}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1 ${
                        selectedType === 'anonymous'
                          ? 'bg-white text-amber-800 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <span>🔒 Anonymous</span>
                    </button>
                  </div>

                  <Filter className="h-4 w-4 text-slate-400 hidden sm:block" />
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="glass-input rounded-xl px-3 py-2.5 text-xs w-full md:w-48"
                  >
                    <option value="" className="bg-white text-slate-800">All Statuses</option>
                    <option value="Reported" className="bg-white text-slate-800">Reported</option>
                    <option value="Assigned" className="bg-white text-slate-800">Assigned</option>
                    <option value="In Progress" className="bg-white text-slate-800">In Progress</option>
                    <option value="Resolved" className="bg-white text-slate-800">Resolved (Needs Verification)</option>
                    <option value="Closed" className="bg-white text-slate-800">Closed</option>
                  </select>
                </div>
              </div>

              {/* Complaints Cards Grid */}
              {isLoading ? (
                <div className="py-12 text-center text-slate-400 text-sm">Loading campus complaints...</div>
              ) : complaints.length === 0 ? (
                <div className="glass-card rounded-2xl p-12 text-center border border-slate-200 space-y-3">
                  <AlertCircle className="mx-auto h-12 w-12 text-slate-350" />
                  <h3 className="text-base font-semibold text-slate-800">No Complaints Found</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    You haven't reported or upvoted any complaints yet, or no issues match the current filter.
                  </p>
                  <button
                    onClick={() => setIsNewModalOpen(true)}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 inline-block cursor-pointer"
                  >
                    Report an Issue
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {complaints.map((comp) => (
                    <ComplaintCard
                      key={comp._id}
                      complaint={comp}
                      onSelect={(c) => setSelectedComplaintId(c._id)}
                      onUpvote={handleUpvote}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* VIEW B: MY COMPLAINTS                                      */}
          {/* ========================================================== */}
          {currentNavView === 'my-complaints' && (
            <div className="space-y-5 animate-in fade-in-50 duration-150">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-800 font-outfit">My Submitted Complaints</h1>
                  <p className="text-xs text-slate-500">Track and follow tickets you reported on campus</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="h-4 w-4" />
                  <span>Report New Issue</span>
                </button>
              </div>

              {/* Status Filter Tabs Strip & Search */}
              <div className="glass-card rounded-xl p-3 border border-slate-200 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0" role="tablist" aria-label="Status Filters">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={myComplaintsFilter === 'all'}
                    onClick={() => navigateToMyComplaints('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      myComplaintsFilter === 'all'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>All</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${myComplaintsFilter === 'all' ? 'bg-blue-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {myTotalCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={myComplaintsFilter === 'active'}
                    onClick={() => navigateToMyComplaints('active')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      myComplaintsFilter === 'active'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>Active Repairs</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${myComplaintsFilter === 'active' ? 'bg-amber-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {myActiveCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={myComplaintsFilter === 'resolved'}
                    onClick={() => navigateToMyComplaints('resolved')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      myComplaintsFilter === 'resolved'
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>Pending Verification</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${myComplaintsFilter === 'resolved' ? 'bg-teal-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {myPendingVerifyCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={myComplaintsFilter === 'closed'}
                    onClick={() => navigateToMyComplaints('closed')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      myComplaintsFilter === 'closed'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>Closed & Verified</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${myComplaintsFilter === 'closed' ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {myClosedCount}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 md:w-56">
                    <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search my tickets..."
                      value={mySearchTerm}
                      onChange={(e) => setMySearchTerm(e.target.value)}
                      className="glass-input w-full pl-8 pr-3 py-1.5 rounded-lg text-xs"
                    />
                  </div>

                  {(myComplaintsFilter !== 'all' || mySearchTerm) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMySearchTerm('');
                        navigateToMyComplaints('all');
                      }}
                      className="px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-lg font-semibold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                      title="Clear all filters"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              {filteredMyComplaints.length === 0 ? (
                <div className="glass-card rounded-2xl p-12 text-center border border-slate-200 space-y-3">
                  <div className="h-12 w-12 rounded-2xl bg-sky-50 text-blue-600 flex items-center justify-center mx-auto border border-blue-200">
                    <AlertCircle className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-800">
                    {myComplaints.length === 0
                      ? 'No Personal Tickets Yet'
                      : 'No Matching Complaints Found'}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    {myComplaints.length === 0
                      ? 'You have not submitted any complaints yet. When you report campus maintenance issues, they will appear here.'
                      : `No complaints match the filter "${myComplaintsFilter !== 'all' ? myComplaintsFilter : 'search'}". You can reset your filter to view all tickets.`}
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {myComplaintsFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => navigateToMyComplaints('all')}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Reset Filter
                      </button>
                    )}
                    <button
                      onClick={() => setIsNewModalOpen(true)}
                      className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 inline-block cursor-pointer"
                    >
                      Report Issue
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredMyComplaints.map((comp) => (
                    <ComplaintCard
                      key={comp._id}
                      complaint={comp}
                      onSelect={(c) => setSelectedComplaintId(c._id)}
                      onUpvote={handleUpvote}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* VIEW C: NOTIFICATIONS                                      */}
          {/* ========================================================== */}
          {currentNavView === 'notifications' && (
            <div className="space-y-5 animate-in fade-in-50 duration-150">
              <div className="border-b border-slate-200 pb-4 flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-xl font-bold text-slate-800 font-outfit">Notifications</h1>
                    {unreadNotifCount > 0 && (
                      <span className="bg-sky-100 text-sky-700 text-xs font-bold px-2.5 py-0.5 rounded-full border border-sky-200">
                        {unreadNotifCount} New
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">Real-time status alerts for your reported campus tickets</p>
                </div>

                {unreadNotifCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotifsAsRead}
                    className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                  >
                    Mark all as read
                  </button>
                )}
              </div>

              <div className="space-y-3 max-w-3xl">
                {dynamicNotifications.length === 0 ? (
                  <div className="glass-card rounded-2xl p-12 text-center border border-slate-200 space-y-3">
                    <Bell className="mx-auto h-12 w-12 text-slate-350" />
                    <h3 className="text-base font-semibold text-slate-800">No Notifications</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      You're all caught up! Updates regarding technician assignments and repair milestones will appear here.
                    </p>
                  </div>
                ) : (
                  dynamicNotifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`glass-card rounded-2xl p-4 border transition-all hover:shadow-md cursor-pointer flex items-start justify-between gap-4 group ${
                        notif.unread ? 'border-sky-200 bg-sky-50/40' : 'border-slate-200'
                      }`}
                      onClick={() => handleOpenNotificationTicket(notif)}
                    >
                      <div className="flex items-start gap-3.5">
                        <div className={`h-10 w-10 rounded-xl flex items-center justify-center border shrink-0 mt-0.5 ${
                          notif.isEmergency
                            ? 'bg-rose-50 text-rose-600 border-rose-200'
                            : notif.status === 'Resolved'
                            ? 'bg-teal-50 text-teal-600 border-teal-200'
                            : notif.status === 'Closed' || notif.status === 'Verified'
                            ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                            : 'bg-blue-50 text-blue-600 border-blue-200'
                        }`}>
                          <Bell className="h-5 w-5" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-blue-600 bg-white px-2 py-0.5 rounded border border-blue-200">
                              {notif.ticketId}
                            </span>
                            <span className="font-bold text-xs text-slate-800">{notif.title}</span>
                            {notif.unread && (
                              <span className="h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
                            )}
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">{notif.desc}</p>
                          <span className="text-[10px] text-slate-400 font-medium block">{notif.time}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenNotificationTicket(notif);
                        }}
                        className="text-xs font-semibold text-blue-600 group-hover:text-blue-700 hover:underline shrink-0 hidden sm:flex items-center gap-1 cursor-pointer"
                      >
                        <span>View Ticket</span>
                        <span>→</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* VIEW D: MY PROFILE                                         */}
          {/* ========================================================== */}
          {currentNavView === 'profile' && (
            <div className="space-y-5 animate-in fade-in-50 duration-150 max-w-3xl">
              <div className="border-b border-slate-200 pb-4">
                <h1 className="text-xl font-bold text-slate-800 font-outfit">Student Identity & Profile</h1>
                <p className="text-xs text-slate-500">Verified academic credentials and campus identification</p>
              </div>

              <div className="glass-card rounded-2xl p-6 border border-slate-200 space-y-6">
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
                  <div className="h-20 w-20 rounded-2xl bg-gradient-to-tr from-blue-700 to-indigo-600 text-white font-bold text-2xl flex items-center justify-center shadow-lg shadow-blue-500/20 shrink-0">
                    AS
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                      <h2 className="text-lg font-bold text-slate-900 font-outfit">
                        {user?.name || 'Alex Smith'}
                      </h2>
                      <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Check className="h-3 w-3 text-emerald-600" />
                        Official Campus Student
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 font-medium">
                      Course: <strong>Computer Science & Engineering</strong>
                    </p>
                    <p className="text-xs text-slate-500">
                      College: Adhiyamaan College of Engineering (Autonomous)
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block mb-0.5">Register Number</span>
                    <span className="font-mono font-bold text-slate-800">
                      {user?.registerNumber || user?.identifier || '6176AC21UCS143'}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block mb-0.5">Official Email</span>
                    <span className="font-medium text-slate-800 truncate block">
                      {user?.email || 'alex.smith@campus.edu'}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block mb-0.5">Department</span>
                    <span className="font-semibold text-slate-800">
                      {user?.department || 'CSE'}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block mb-0.5">Total Issues Reported</span>
                    <span className="font-bold text-blue-600">
                      {myComplaints.length} tickets
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentNavView('my-complaints');
                    }}
                    className="px-4 py-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    View My Reported Issues
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="px-4 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* 3. Mobile Bottom Navigation Bar (Hidden on Desktop) */}
      <StudentBottomNav
        currentView={currentNavView}
        onSelectView={handleSelectNavView}
        onOpenReportModal={() => setIsNewModalOpen(true)}
      />

      {/* New Complaint Modal */}
      <NewComplaintModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onSuccess={fetchComplaints}
      />

      {/* Complaint Detail Modal */}
      <ComplaintDetailModal
        complaintId={selectedComplaintId}
        onClose={() => setSelectedComplaintId(null)}
        onUpdate={fetchComplaints}
      />
    </div>
  );
};
