import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { LogOut, Bell } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import api from '../../services/api';
import { connectSocket } from '../../services/socket';
import { ComplaintDetailModal } from '../complaints/ComplaintDetailModal';
import type { UserRole, IComplaint } from '../../types/index';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const roleColors: Record<UserRole, string> = {
    STUDENT: 'bg-emerald-50 text-emerald-600 border-emerald-200',
    FACULTY: 'bg-indigo-50 text-indigo-600 border-indigo-200',
    ADMIN: 'bg-rose-50 text-rose-600 border-rose-200',
    STAFF: 'bg-amber-50 text-amber-700 border-amber-200',
  };

  const fetchRecentUpdates = async () => {
    try {
      const res = await api.get('/complaints', { params: { limit: 6 } });
      const comps: IComplaint[] = res.data.complaints || [];
      const notifs = comps.map((c) => {
        let title = `Update on ${c.title}`;
        let desc = `Ticket ${c.ticketId} is currently ${c.status}.`;
        if (c.isEmergency || c.emergencyAlertSent) {
          title = `🚨 High-Risk / Safety Alert: ${c.title}`;
          desc = `Emergency safety protocol active. Located at ${c.campusFacility || 'Campus Zone'}, ${c.locationRoom || 'Site'}.`;
        } else if (c.status === 'Assigned') {
          title = `Technician Assigned to ${c.title}`;
          desc = `Assigned to ${c.assignedDepartment || 'Department'}. Location: ${c.locationRoom || 'Site'}.`;
        } else if (c.status === 'In Progress' || c.status === 'Accepted') {
          title = `Work In Progress: ${c.title}`;
          desc = `Repair work commenced on site for ${c.locationRoom || c.campusFacility || 'site'}.`;
        } else if (c.status === 'Resolved') {
          title = `Repair Completed: ${c.title}`;
          desc = `Technician completed resolution. Pending reporter verification.`;
        } else if (c.status === 'Closed') {
          title = `Repair Verified & Closed: ${c.title}`;
          desc = `Ticket verified and closed successfully.`;
        }
        return {
          id: c._id,
          complaintId: c._id,
          ticketId: c.ticketId,
          title,
          desc,
          status: c.status,
          isEmergency: Boolean(c.isEmergency || c.emergencyAlertSent),
          time: new Date(c.updatedAt || c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
      });
      setNotifications(notifs);
    } catch (err) {
      console.error('Failed to fetch navbar notifications', err);
    }
  };

  useEffect(() => {
    if (!user) return;
    fetchRecentUpdates();
    const socket = connectSocket();
    const handleUpdate = () => {
      fetchRecentUpdates();
    };
    socket.on('complaint:created', handleUpdate);
    socket.on('complaint:status_changed', handleUpdate);
    socket.on('complaint:assigned', handleUpdate);
    return () => {
      socket.off('complaint:created', handleUpdate);
      socket.off('complaint:status_changed', handleUpdate);
      socket.off('complaint:assigned', handleUpdate);
    };
  }, [user]);

  // Click outside to dismiss notification menu
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifMenu(false);
      }
    };
    if (showNotifMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showNotifMenu]);

  return (
    <header className="sticky top-0 z-40 glass-nav border-b border-slate-200 px-4 lg:px-8 py-3">
      <div className="mx-auto max-w-7xl flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <BrandLogo size="md" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg text-slate-800 tracking-tight font-outfit">SmartCampus</span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">Issue Reporting & Maintenance Management Platform</p>
          </div>
        </div>

        {/* Right Section */}
        {user ? (
          <div className="flex items-center gap-3">
            {/* Notification Bell (for Staff and Admin) */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotifMenu(!showNotifMenu);
                }}
                className="relative p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
                title="Notifications"
                aria-label="View notifications"
              >
                <Bell className="h-5 w-5" />
                {notifications.length > 0 && (
                  <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
                )}
              </button>

              {showNotifMenu && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 glass-card bg-white rounded-2xl border border-slate-200 shadow-2xl p-3 z-[100] animate-in fade-in slide-in-from-top-2">
                  <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-100 mb-2">
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Bell className="h-3.5 w-3.5 text-blue-600" /> Notifications
                    </span>
                    <span className="text-[10px] bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded-full border border-blue-200">
                      Live Updates
                    </span>
                  </div>

                  <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">No recent notifications</div>
                    ) : (
                      notifications.map((notif) => (
                        <div
                          key={notif.id || notif.ticketId}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setSelectedComplaintId(notif.complaintId || notif.ticketId);
                            setShowNotifMenu(false);
                          }}
                          className="p-2.5 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-blue-50/40 transition-all cursor-pointer group flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                              {notif.ticketId}
                            </span>
                            <span className="text-[10px] text-slate-400">{notif.time}</span>
                          </div>
                          <p className="text-xs font-bold text-slate-800 group-hover:text-blue-700 transition-colors">
                            {notif.title}
                          </p>
                          <p className="text-[11px] text-slate-500 line-clamp-2">{notif.desc}</p>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] font-semibold text-slate-400">{notif.status}</span>
                            <span className="text-[11px] font-bold text-blue-600 group-hover:underline flex items-center gap-0.5">
                              View My Ticket →
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Role & Identity Badge */}
            <div className={`flex items-center gap-2 text-xs font-bold px-3 py-1.5 rounded-xl border ${roleColors[user.role]} shadow-2xs`}>
              <span className="h-2 w-2 rounded-full bg-current" />
              <span>Role: {user.role}</span>
            </div>

            {/* User Profile Pill */}
            <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
              <img
                src={user.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.name}`}
                alt={user.name}
                className="h-9 w-9 rounded-full bg-slate-100 border border-blue-500/20"
              />
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold text-slate-800 leading-tight">{user.name}</p>
                <p className="text-[11px] text-slate-500 font-medium">
                  {user.identifier || user.department || user.email}
                </p>
              </div>

              <button
                onClick={logout}
                className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Ticket Detail Modal Triggered from Navbar Notifications */}
      {selectedComplaintId && (
        <ComplaintDetailModal
          complaintId={selectedComplaintId}
          onClose={() => setSelectedComplaintId(null)}
          onUpdate={fetchRecentUpdates}
        />
      )}
    </header>
  );
};

