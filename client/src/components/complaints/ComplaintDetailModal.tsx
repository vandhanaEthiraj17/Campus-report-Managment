import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import type { IComplaint, IUser, IDepartment } from '../../types/index';
import { StatusBadge } from '../common/StatusBadge';
import { PriorityBadge } from '../common/PriorityBadge';
import { TimelineVisualizer } from './TimelineVisualizer';
import { useAuth } from '../../context/AuthContext';
import { X, MapPin, User, Wrench, CheckCircle2, Image as ImageIcon, Upload, Lock, Phone, Clock, ShieldAlert, Package } from 'lucide-react';
import canvasConfetti from 'canvas-confetti';

const isVideoUrl = (url: string) => {
  if (!url) return false;
  const videoExtensions = ['.mp4', '.mov', '.avi', '.mkv', '.webm'];
  return videoExtensions.some(ext => url.toLowerCase().endsWith(ext) || url.includes('/video/'));
};

interface ComplaintDetailModalProps {
  complaintId: string | null;
  onClose: () => void;
  onUpdate: () => void;
}

export const ComplaintDetailModal: React.FC<ComplaintDetailModalProps> = ({ complaintId, onClose, onUpdate }) => {
  const { user } = useAuth();
  const [complaint, setComplaint] = useState<IComplaint | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Admin Assign State
  const [departments, setDepartments] = useState<IDepartment[]>([]);
  const [staffUsers, setStaffUsers] = useState<IUser[]>([]);
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState('');

  // Staff Resolve State
  const [afterImageUrl, setAfterImageUrl] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [lightboxMedia, setLightboxMedia] = useState<{ url: string; title: string } | null>(null);

  const handleStaffFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadProgress(0);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await api.post('/complaints/upload', formData, {
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress(percent);
          }
        },
      });
      const url = res.data?.url || res.data?.imageUrl;
      if (url) {
        setAfterImageUrl(url);
      }
    } catch (err: any) {
      console.error('File upload failed', err);
      alert(err.response?.data?.message || 'Failed to upload resolution proof file.');
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  // Student Verify State
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!complaintId) return;

    const fetchDetail = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const res = await api.get(`/complaints/${complaintId}`);
        setComplaint(res.data.complaint);
        setSelectedDept(res.data.complaint.assignedDepartment || '');

        if (user?.role === 'ADMIN') {
          try {
            const [deptRes, userRes] = await Promise.all([
              api.get('/departments'),
              api.get('/admin/users', { params: { role: 'STAFF' } }),
            ]);
            setDepartments(deptRes.data.departments || []);
            setStaffUsers(userRes.data.users || []);
          } catch (adminAuxErr) {
            console.warn('Failed to load auxiliary admin assignment options', adminAuxErr);
          }
        }
      } catch (err: any) {
        console.error('Failed to load complaint details', err);
        const msg =
          err.response?.data?.message ||
          'Unable to load ticket details. The ticket may not exist, may have been removed, or you might not have authorization to view it.';
        setErrorMessage(msg);
      } finally {
        setIsLoading(false);
      }
    };
    fetchDetail();
  }, [complaintId, user?.role]);

  // Lock background scroll and listen for Escape key while modal is active
  useEffect(() => {
    if (!complaintId) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxMedia) {
          setLightboxMedia(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [complaintId, lightboxMedia, onClose]);

  const handleAdminAssign = async () => {
    if (!complaint) return;
    setActionLoading(true);
    try {
      await api.patch(`/complaints/${complaint._id}/assign`, {
        department: selectedDept,
        staffId: selectedStaffId || undefined,
      });
      alert('Technician and Department assigned successfully.');
      onUpdate();
      onClose();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to assign.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStaffAccept = async () => {
    if (!complaint) return;
    setActionLoading(true);
    try {
      await api.patch(`/complaints/${complaint._id}/status`, {
        status: 'Accepted',
        remarks: 'Technician accepted assignment',
      });
      onUpdate();
      onClose();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to accept task.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStaffStartWork = async () => {
    if (!complaint) return;
    setActionLoading(true);
    try {
      await api.patch(`/complaints/${complaint._id}/status`, {
        status: 'In Progress',
        remarks: 'Repair work commenced on site',
      });
      onUpdate();
      onClose();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to start work.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStaffResolve = async () => {
    if (!complaint) return;
    if (!afterImageUrl) {
      alert('Please upload After Repair photo proof before resolving the ticket.');
      return;
    }

    setActionLoading(true);
    try {
      await api.post(`/complaints/${complaint._id}/resolve`, {
        afterImages: [afterImageUrl],
        resolutionNotes,
      });
      canvasConfetti({ particleCount: 60, spread: 60 });
      alert('Complaint marked as Resolved. Awaiting student verification.');
      onUpdate();
      onClose();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to resolve complaint.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStudentVerify = async (satisfied: boolean) => {
    if (!complaint) return;
    setActionLoading(true);
    try {
      await api.post(`/complaints/${complaint._id}/verify`, {
        isSatisfied: satisfied,
        rating,
        comment: reviewComment,
      });
      if (satisfied) {
        canvasConfetti({ particleCount: 90, spread: 70 });
        alert('Thank you! Complaint verified and closed successfully.');
      } else {
        alert('Complaint re-opened for further maintenance inspection.');
      }
      onUpdate();
      onClose();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to verify complaint.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResendEmergencySMS = async () => {
    if (!complaint) return;
    setActionLoading(true);
    try {
      const res = await api.post(`/complaints/${complaint._id}/emergency-notify`);
      alert(`Emergency SMS alert re-dispatched successfully to: ${res.data.recipients?.join(', ')}`);
      onUpdate();
      setComplaint(res.data.complaint);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to dispatch emergency SMS.');
    } finally {
      setActionLoading(false);
    }
  };

  if (!complaintId) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="glass-card rounded-2xl border border-slate-200 w-full max-w-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 my-8 relative z-10 bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        {isLoading ? (
          <div className="p-12 text-center text-slate-500 font-medium flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <p>Loading ticket details...</p>
          </div>
        ) : errorMessage || !complaint ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">Ticket Not Available</h3>
              <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                {errorMessage || 'This ticket could not be loaded or you do not have permission to view it.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Close
              </button>
              {(errorMessage?.includes('Authentication') || errorMessage?.includes('token')) && (
                <button
                  onClick={() => {
                    onClose();
                    window.location.reload();
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer shadow-sm"
                >
                  Sign In Again
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/90">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-mono text-sm font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded border border-blue-200">
                  {complaint.ticketId}
                </span>
                <StatusBadge status={complaint.status} size="lg" />
                <PriorityBadge priority={complaint.priority} />
                {complaint.isAnonymous && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-100 border border-amber-300 px-2.5 py-0.5 rounded-full shadow-2xs">
                    <Lock className="h-3 w-3 text-amber-700" />
                    Anonymous Complaint
                  </span>
                )}
              </div>
              <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
              {/* SIMPLIFIED COMPACT EMERGENCY HIGH-RISK / WOMEN SAFETY ALERT BANNER */}
              {(complaint.isEmergency || complaint.emergencyAlertSent || (typeof complaint.category === 'object' && complaint.category?.name?.toLowerCase().includes('women')) || complaint.categoryName?.toLowerCase().includes('women')) && (
                <div 
                  role="alert" 
                  aria-live="assertive"
                  className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 flex items-center justify-between flex-wrap gap-2 shadow-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldAlert className="h-4.5 w-4.5 text-rose-600 shrink-0" aria-hidden="true" />
                    <span className="font-extrabold text-xs sm:text-sm uppercase tracking-wide text-rose-900 break-words">
                      🚨 High-Risk / Women Safety Emergency Protocol Active
                    </span>
                  </div>
                  {complaint.emergencyAlertSent && (
                    <span className="bg-rose-100 text-rose-800 border border-rose-200 font-bold text-[10px] px-2.5 py-0.5 rounded-full shrink-0">
                      SMS Dispatched
                    </span>
                  )}
                </div>
              )}

              {/* ADMIN ONLY: Expandable Emergency Dispatch Status */}
              {user?.role === 'ADMIN' && (complaint.isEmergency || complaint.emergencyAlertSent || (typeof complaint.category === 'object' && complaint.category?.name?.toLowerCase().includes('women')) || complaint.categoryName?.toLowerCase().includes('women')) && (
                <details className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-700">
                  <summary className="font-semibold cursor-pointer select-none text-slate-800 hover:text-slate-900 flex items-center justify-between">
                    <span>Emergency Notification Audit & Dispatch Details</span>
                    <span className="text-[11px] text-slate-500 font-normal">Click to view/manage</span>
                  </summary>
                  <div className="mt-3 pt-3 border-t border-slate-200 space-y-2">
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span>
                        <strong>Recipients (Masked):</strong>{' '}
                        {complaint.emergencyRecipients && complaint.emergencyRecipients.length > 0
                          ? complaint.emergencyRecipients.map((r: string) => r.length > 6 ? r.slice(0, 4) + '*****' + r.slice(-2) : r).join(', ')
                          : 'Campus Emergency Team'}
                      </span>
                    </div>
                    {complaint.emergencySentAt && (
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>Dispatched at: {new Date(complaint.emergencySentAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
                      </div>
                    )}
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={handleResendEmergencySMS}
                        disabled={actionLoading}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
                      >
                        <Phone className="h-3 w-3" />
                        <span>{actionLoading ? 'Dispatching...' : 'Re-send Mobile SMS Alert'}</span>
                      </button>
                    </div>
                  </div>
                </details>
              )}

              {/* Issue Overview */}
              <div>
                <h2 className="text-xl font-bold text-slate-800 mb-2 font-outfit">{complaint.title}</h2>
                <p className="text-xs text-slate-600 bg-slate-50 p-3.5 rounded-xl border border-slate-200 leading-relaxed font-medium">
                  {complaint.description}
                </p>
              </div>

              {/* Anonymous Privacy Banner */}
              {complaint.isAnonymous && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2 font-medium">
                  <Lock className="h-4 w-4 text-amber-600 flex-shrink-0" />
                  <span>
                    This ticket is filed as an <strong>Anonymous Complaint</strong>. The reporter's personal details are protected from technicians.
                  </span>
                </div>
              )}

              {/* Linked Campus Asset Information */}
              {(complaint.assetCode || complaint.asset) && (
                <div className="p-3.5 rounded-xl bg-indigo-50/80 border border-indigo-200 text-xs text-indigo-950 flex items-center justify-between flex-wrap gap-2 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                      <Package className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold bg-indigo-200/80 text-indigo-900 px-2 py-0.5 rounded text-[11px] border border-indigo-300">
                          {complaint.assetCode || (typeof complaint.asset === 'object' ? (complaint.asset as any).assetCode : 'ASSET')}
                        </span>
                        <h4 className="font-bold text-slate-800">
                          {complaint.assetName || (typeof complaint.asset === 'object' ? (complaint.asset as any).assetName : 'Campus Asset')}
                        </h4>
                      </div>
                      <span className="text-[11px] text-indigo-700 font-medium">
                        Tagged Campus Equipment • Tracked in Asset Register
                      </span>
                    </div>
                  </div>
                  {typeof complaint.asset === 'object' && (complaint.asset as any).condition && (
                    <span className="bg-white px-2.5 py-1 rounded-lg border border-indigo-200 font-bold text-[11px] text-slate-700">
                      Condition: {(complaint.asset as any).condition}
                    </span>
                  )}
                </div>
              )}

              {/* Location & Metadata Pill Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-100/40 border border-slate-200/80 text-xs shadow-sm">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-rose-500" />
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Location</span>
                    <span className="text-slate-800 font-bold">
                      {complaint.locationDetails?.buildingName} • {complaint.locationDetails?.roomNumber}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-indigo-500" />
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Reported By</span>
                    <span className="text-slate-800 font-bold">
                      {complaint.isAnonymous ? (
                        <span className="inline-flex items-center gap-1 text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded text-[11px] font-bold">
                          <Lock className="h-3 w-3 text-amber-600" />
                          {complaint.reportedByName || 'Anonymous Reporter'}
                        </span>
                      ) : (
                        complaint.reportedByName || 'Student'
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-amber-600" />
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Assigned Staff</span>
                    <span className="text-slate-800 font-bold">
                      {complaint.assignedStaffName || complaint.assignedDepartment || 'Unassigned'}
                    </span>
                  </div>
                </div>
              </div>

              {/* SIDE-BY-SIDE PROOF OF WORK COMPARISON */}
              <div className="space-y-3 border-t border-slate-200 pt-4">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-blue-600" /> Before vs After Repair Visual Proof
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">Click image to enlarge • Videos playable inline</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Before Images & Videos */}
                  <div className="glass-card rounded-xl p-3 border border-slate-200">
                    <span className="text-xs font-bold text-rose-600 block mb-2">📸 Reported Before Repair</span>
                    {complaint.beforeImages && complaint.beforeImages.length > 0 ? (
                      <div className="space-y-2">
                        {complaint.beforeImages.map((mediaUrl, idx) => (
                          <div key={idx} className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-900/5 group">
                            {isVideoUrl(mediaUrl) ? (
                              <video
                                src={mediaUrl}
                                className="h-48 w-full object-cover rounded-lg bg-black"
                                controls
                                playsInline
                              />
                            ) : (
                              <div
                                onClick={() =>
                                  setLightboxMedia({
                                    url: mediaUrl,
                                    title: `Reported Evidence Proof #${idx + 1} (${complaint.ticketId})`,
                                  })
                                }
                                className="relative cursor-pointer group"
                                title="Click to view full-size image"
                              >
                                <img
                                  src={mediaUrl}
                                  alt={`Reported Evidence #${idx + 1}`}
                                  className="h-48 w-full object-cover rounded-lg transition-transform duration-200 group-hover:scale-[1.02]"
                                />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                                  <span className="bg-black/75 text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow-lg">
                                    🔍 Click to Enlarge
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="h-48 w-full rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-xs text-slate-400 italic font-medium">
                        No Before Evidence Provided
                      </div>
                    )}
                  </div>

                  {/* After Images & Videos */}
                  <div className="glass-card rounded-xl p-3 border border-slate-200">
                    <span className="text-xs font-bold text-emerald-600 block mb-2">✅ After Repair Proof</span>
                    {complaint.afterImages && complaint.afterImages.length > 0 ? (
                      <div className="space-y-2">
                        {complaint.afterImages.map((mediaUrl, idx) => (
                          <div key={idx} className="relative rounded-lg overflow-hidden border border-emerald-200 bg-slate-900/5 group">
                            {isVideoUrl(mediaUrl) ? (
                              <video
                                src={mediaUrl}
                                className="h-48 w-full object-cover rounded-lg bg-black"
                                controls
                                playsInline
                              />
                            ) : (
                              <div
                                onClick={() =>
                                  setLightboxMedia({
                                    url: mediaUrl,
                                    title: `Resolution Completion Proof #${idx + 1} (${complaint.ticketId})`,
                                  })
                                }
                                className="relative cursor-pointer group"
                                title="Click to view full-size image"
                              >
                                <img
                                  src={mediaUrl}
                                  alt={`After Repair #${idx + 1}`}
                                  className="h-48 w-full object-cover rounded-lg transition-transform duration-200 group-hover:scale-[1.02]"
                                />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                                  <span className="bg-emerald-900/80 text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow-lg">
                                    🔍 Click to Enlarge
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                        {complaint.resolutionNotes && (
                          <p className="text-[11px] text-emerald-700 mt-2 bg-emerald-50 p-2 rounded border border-emerald-200 font-semibold">
                            Notes: {complaint.resolutionNotes}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="h-48 w-full rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-xs text-slate-400 italic font-medium">
                        Pending technician repair photo upload...
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* TIMELINE VISUALIZER */}
              <div className="border-t border-slate-200 pt-4">
                <TimelineVisualizer timeline={complaint.timeline || []} currentStatus={complaint.status} />
              </div>

              {/* ROLE BASED ACTION PANELS */}

              {/* ADMIN ACTION PANEL */}
              {user?.role === 'ADMIN' && (
                <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 space-y-3">
                  <h4 className="text-xs font-bold text-purple-700 uppercase tracking-wider">Admin Dispatch Controls</h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[11px] text-slate-500 font-bold block mb-1">Department</span>
                      <select
                        value={selectedDept}
                        onChange={(e) => setSelectedDept(e.target.value)}
                        className="w-full glass-input rounded-xl px-3 py-2 text-xs"
                      >
                        <option value="" className="bg-white text-slate-800">Select Department...</option>
                        {departments.map((d) => (
                          <option key={d._id} value={d.name} className="bg-white text-slate-800">{d.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <span className="text-[11px] text-slate-500 font-bold block mb-1">Assign Technician</span>
                      <select
                        value={selectedStaffId}
                        onChange={(e) => setSelectedStaffId(e.target.value)}
                        className="w-full glass-input rounded-xl px-3 py-2 text-xs"
                      >
                        <option value="" className="bg-white text-slate-800">Select Technician...</option>
                        {staffUsers.map((s) => (
                          <option key={s.id || s._id} value={s.id || s._id} className="bg-white text-slate-800">
                            {s.name} ({s.department || 'General'})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    onClick={handleAdminAssign}
                    disabled={actionLoading}
                    className="w-full py-2.5 bg-purple-650 hover:bg-purple-600 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all"
                  >
                    Assign Department & Staff
                  </button>
                </div>
              )}

              {/* STAFF ACTION PANEL */}
              {(user?.role === 'STAFF' || user?.role === 'ADMIN') && (() => {
                const isAssignedToMe = Boolean(
                  user && complaint && (
                    (typeof complaint.assignedStaff === 'object' && ((complaint.assignedStaff as any)?._id === user.id || (complaint.assignedStaff as any)?._id === user._id)) ||
                    complaint.assignedStaff === user.id ||
                    complaint.assignedStaff === user._id
                  )
                );
                const isMyDepartment = Boolean(
                  user?.department && complaint?.assignedDepartment &&
                  user.department.trim().toLowerCase() === complaint.assignedDepartment.trim().toLowerCase()
                );
                const isAssignedToOther = Boolean(
                  complaint?.assignedStaff && !isAssignedToMe
                );
                const canTechnicianAction = user?.role === 'ADMIN' || isAssignedToMe || (!complaint.assignedStaff && isMyDepartment);

                if (user?.role === 'STAFF' && !canTechnicianAction) {
                  return (
                    <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
                      <Lock className="h-4 w-4 text-amber-700 flex-shrink-0" />
                      <span>
                        {isAssignedToOther ? (
                          <>This task is assigned to technician <strong>{complaint.assignedStaffName || 'another technician'}</strong>. Tasks assigned to other technicians cannot be modified.</>
                        ) : (
                          <>This task is assigned to <strong>{complaint.assignedDepartment || 'another department'}</strong>. You can only work on tasks for your department.</>
                        )}
                      </span>
                    </div>
                  );
                }

                return (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                    <h4 className="text-xs font-bold text-amber-800 uppercase tracking-wider">Technician Work Terminal</h4>

                    {complaint.status === 'Assigned' && (
                      <button
                        onClick={handleStaffAccept}
                        disabled={actionLoading}
                        className="w-full py-2.5 bg-amber-500 hover:bg-amber-450 text-slate-950 font-bold text-xs rounded-xl shadow-md cursor-pointer"
                      >
                        Accept Assignment
                      </button>
                    )}

                    {complaint.status === 'Accepted' && (
                      <button
                        onClick={handleStaffStartWork}
                        disabled={actionLoading}
                        className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer"
                      >
                        Commence Work (Set In Progress)
                      </button>
                    )}

                    {complaint.status === 'In Progress' && (
                      <div className="space-y-3">
                        <div>
                          <label className="text-[11px] text-slate-600 font-bold block mb-1">
                            After Repair Photo/Video (Proof of Work)
                          </label>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2">
                            {/* File upload */}
                            <div className="relative border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors bg-white/40">
                              <input
                                type="file"
                                accept="image/*,video/*"
                                onChange={handleStaffFileUpload}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                disabled={isUploading}
                              />
                              {isUploading ? (
                                <div className="w-full flex flex-col items-center gap-1.5 px-2">
                                  <div className="flex items-center gap-1.5">
                                    <div className="h-4 w-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                                    <span className="text-[10px] font-semibold text-emerald-600">
                                      Uploading to Cloud ({uploadProgress}%)...
                                    </span>
                                  </div>
                                  <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                    <div 
                                      className="bg-emerald-600 h-1.5 rounded-full transition-all duration-200" 
                                      style={{ width: `${uploadProgress}%` }} 
                                    />
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <Upload className="h-5 w-5 text-slate-400" />
                                  <span className="text-[10px] font-semibold text-slate-655 font-medium">Click to upload photo/video</span>
                                  <span className="text-[8px] text-slate-400 text-center">Opens Gallery on Mobile, Files on PC</span>
                                </>
                              )}
                            </div>

                            {/* URL Paste */}
                            <div className="flex flex-col justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">Or Paste Web URL</span>
                              <input
                                type="url"
                                value={afterImageUrl}
                                onChange={(e) => setAfterImageUrl(e.target.value)}
                                placeholder="Paste link..."
                                className="w-full glass-input rounded-xl px-2.5 py-1.5 text-xs bg-white"
                              />
                            </div>
                          </div>

                          {afterImageUrl && (
                            <div className="relative h-28 w-full rounded-lg overflow-hidden border border-slate-200 mt-2 bg-slate-100 flex items-center justify-center">
                              {isVideoUrl(afterImageUrl) ? (
                                <video src={afterImageUrl} className="h-full w-full object-contain bg-black" controls />
                              ) : (
                                <img src={afterImageUrl} alt="After repair proof preview" className="h-full w-full object-contain" />
                              )}
                              <button
                                type="button"
                                onClick={() => setAfterImageUrl('')}
                                className="absolute top-1 right-1 bg-black/60 hover:bg-black/80 text-white rounded-full p-1 transition-colors"
                                title="Clear upload"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="text-[11px] text-slate-600 font-bold block mb-1">Technician Resolution Notes</label>
                          <input
                            type="text"
                            value={resolutionNotes}
                            onChange={(e) => setResolutionNotes(e.target.value)}
                            placeholder="e.g. Replaced capacitor, tested for 15 minutes."
                            className="w-full glass-input rounded-xl px-3 py-2 text-xs"
                          />
                        </div>

                        <button
                          onClick={handleStaffResolve}
                          disabled={actionLoading}
                          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all"
                        >
                          Submit Proof & Mark Resolved
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* STUDENT VERIFICATION & FEEDBACK PANEL */}
              {complaint.status === 'Resolved' && (
                (() => {
                  const isReporter = Boolean(
                    user && complaint && (
                      (typeof complaint.reportedBy === 'object' && ((complaint.reportedBy as any)?._id === user.id || (complaint.reportedBy as any)?._id === user._id)) ||
                      complaint.reportedBy === user.id ||
                      complaint.reportedBy === user._id ||
                      complaint.reporterUserId === user.id ||
                      complaint.reporterUserId === user._id
                    )
                  );
                  const canVerify = isReporter || user?.role === 'ADMIN';

                  if (!canVerify) {
                    return (
                      <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-teal-850 text-xs flex items-center gap-2.5 font-medium">
                        <CheckCircle2 className="h-4 w-4 text-teal-600 flex-shrink-0" />
                        <span>Repair work completed. Awaiting student verification and rating to close ticket.</span>
                      </div>
                    );
                  }

                  return (
                    <div className="p-5 rounded-xl bg-teal-50 border border-teal-200 space-y-4">
                      <div className="flex items-center gap-2 text-teal-700 font-bold text-xs uppercase">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Student Verification & Service Rating</span>
                      </div>
                      <p className="text-xs text-slate-600 font-medium leading-relaxed">
                        The maintenance staff marked this issue as resolved. Please review the after-repair photo above and rate the service to close the ticket!
                      </p>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-600 font-bold">Rating:</span>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            className={`p-1 text-lg transition-transform cursor-pointer ${
                              rating >= star ? 'text-amber-500 scale-110' : 'text-slate-300'
                            }`}
                          >
                            ★
                          </button>
                        ))}
                      </div>

                      <input
                        type="text"
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Feedback remarks (optional)..."
                        className="w-full glass-input rounded-xl px-3 py-2 text-xs"
                      />

                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => handleStudentVerify(true)}
                          disabled={actionLoading}
                          className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all"
                        >
                          Verify & Close Ticket
                        </button>
                        <button
                          onClick={() => handleStudentVerify(false)}
                          disabled={actionLoading}
                          className="py-2.5 px-4 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl cursor-pointer"
                        >
                          Reopen (Not Fixed)
                        </button>
                      </div>
                    </div>
                  );
                })()
              )}

              {/* RATING DISPLAY IF CLOSED */}
              {complaint.feedback && complaint.status === 'Closed' && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs flex items-center justify-between shadow-sm">
                  <div>
                    <span className="text-emerald-700 font-bold block mb-0.5">Verified & Closed</span>
                    <span className="text-slate-500 italic font-semibold">"{complaint.feedback.comment}"</span>
                  </div>
                  <div className="text-amber-500 font-bold text-base">
                    {'★'.repeat(complaint.feedback.rating)}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* High-Resolution Evidence Lightbox Modal */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-[10001] bg-black/90 backdrop-blur-lg flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setLightboxMedia(null)}
              className="absolute -top-12 right-0 text-white/80 hover:text-white p-2 rounded-full bg-white/10 hover:bg-white/20 transition-all cursor-pointer"
              title="Close Preview (Esc)"
              aria-label="Close Preview"
            >
              <X className="h-6 w-6" />
            </button>
            {isVideoUrl(lightboxMedia.url) ? (
              <video
                src={lightboxMedia.url}
                controls
                autoPlay
                className="max-h-[80vh] max-w-full rounded-2xl shadow-2xl border border-white/20 bg-black"
              />
            ) : (
              <img
                src={lightboxMedia.url}
                alt={lightboxMedia.title}
                className="max-h-[80vh] max-w-full rounded-2xl shadow-2xl object-contain border border-white/20"
              />
            )}
            <div className="mt-3 text-center text-white/90 text-xs font-semibold bg-black/60 px-4 py-1.5 rounded-full backdrop-blur-xs">
              {lightboxMedia.title} • Click outside or ✕ to close
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
