import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { Complaint } from '../models/Complaint';
import { User } from '../models/User';
import { AuditLog } from '../models/AuditLog';
import { AuthRequest } from '../middlewares/authMiddleware';

export const getAnalyticsOverview = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const totalComplaints = await Complaint.countDocuments();
    const anonymousCount = await Complaint.countDocuments({ isAnonymous: true });
    const reportedCount = await Complaint.countDocuments({ status: 'Reported' });
    const inProgressCount = await Complaint.countDocuments({ status: { $in: ['Assigned', 'Accepted', 'In Progress'] } });
    const resolvedCount = await Complaint.countDocuments({ status: 'Resolved' });
    const closedCount = await Complaint.countDocuments({ status: 'Closed' });
    const escalatedCount = await Complaint.countDocuments({ isEscalated: true });

    // Category breakdown
    const categoryStats = await Complaint.aggregate([
      { $group: { _id: '$categoryName', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    // Building breakdown
    const buildingStats = await Complaint.aggregate([
      { $group: { _id: '$locationDetails.buildingName', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    // Priority breakdown
    const priorityStats = await Complaint.aggregate([
      { $group: { _id: '$priority', count: { $sum: 1 } } },
    ]);

    // Staff Workload
    const staffWorkload = await User.aggregate([
      { $match: { role: 'STAFF' } },
      {
        $lookup: {
          from: 'complaints',
          localField: '_id',
          foreignField: 'assignedStaff',
          as: 'assignedComplaints',
        },
      },
      {
        $project: {
          name: 1,
          email: 1,
          department: 1,
          activeCount: {
            $size: {
              $filter: {
                input: '$assignedComplaints',
                as: 'c',
                cond: { $in: ['$$c.status', ['Assigned', 'Accepted', 'In Progress']] },
              },
            },
          },
          totalCompleted: {
            $size: {
              $filter: {
                input: '$assignedComplaints',
                as: 'c',
                cond: { $in: ['$$c.status', ['Resolved', 'Closed']] },
              },
            },
          },
        },
      },
    ]);

    res.status(200).json({
      metrics: {
        totalComplaints,
        anonymousCount,
        reportedCount,
        inProgressCount,
        resolvedCount,
        closedCount,
        escalatedCount,
      },
      categoryStats,
      buildingStats,
      priorityStats,
      staffWorkload,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error generating analytics overview.' });
  }
};

export const getUsers = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { role, department } = req.query;
    const query: any = {};
    if (role) query.role = role;
    if (department) query.department = department;

    const users = await User.find(query).select('-passwordHash').sort({ role: 1, name: 1 });
    res.status(200).json({ users });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error fetching users.' });
  }
};

export const updateUserRole = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Not authenticated.' });
      return;
    }

    const { userId } = req.params;
    const { role, department, isActive } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      res.status(404).json({ message: 'User not found.' });
      return;
    }

    const oldRole = user.role;
    const oldIsActive = user.isActive;
    const oldDepartment = user.department;

    let hasChanges = false;
    let auditAction = '';
    const auditDetails: any = {};

    if (role && role !== oldRole) {
      user.role = role;
      hasChanges = true;
      auditAction = 'ROLE_CHANGE';
      auditDetails.oldRole = oldRole;
      auditDetails.newRole = role;
    }

    if (isActive !== undefined && isActive !== oldIsActive) {
      user.isActive = isActive;
      hasChanges = true;
      auditAction = isActive ? 'USER_ACTIVATION' : 'USER_DEACTIVATION';
      auditDetails.oldIsActive = oldIsActive;
      auditDetails.newIsActive = isActive;
    }

    if (department !== undefined && department !== oldDepartment) {
      user.department = department;
      hasChanges = true;
      if (!auditAction) {
        auditAction = 'PROFILE_UPDATE';
      }
      auditDetails.oldDepartment = oldDepartment;
      auditDetails.newDepartment = department;
    }

    if (hasChanges) {
      await user.save();

      // Log the change in AuditLog
      await AuditLog.create({
        action: auditAction,
        performedBy: req.user.userId,
        performedByName: req.user.name,
        targetUser: user._id,
        targetUserName: user.name,
        details: auditDetails,
      });
    }

    res.status(200).json({ message: 'User profile updated successfully.', user });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error updating user profile.' });
  }
};

export const createUser = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Not authenticated.' });
      return;
    }

    const { name, email, password, role, department, phone } = req.body;

    if (!name || !email || !password || !role) {
      res.status(400).json({ message: 'Name, email, password, and role are required.' });
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Verify official domain
    const domain = process.env.COLLEGE_EMAIL_DOMAIN || '@adhiyamaan.ac.in';
    const expectedDomain = domain.startsWith('@') ? domain : `@${domain}`;
    if (!normalizedEmail.endsWith(expectedDomain.toLowerCase())) {
      res.status(400).json({ message: 'Please use your official college email address.' });
      return;
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      res.status(400).json({ message: 'User with this email already exists.' });
      return;
    }

    if (!['FACULTY', 'STAFF'].includes(role)) {
      res.status(400).json({ message: 'Only Faculty and Staff roles can be created by Admin.' });
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const newUser = await User.create({
      name,
      email: normalizedEmail,
      passwordHash,
      role,
      department: department || '',
      phone: phone || '',
      isActive: true,
      isEmailVerified: false, // Must verify on first login/OTP send
      avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`,
    });

    // Log the user creation action
    await AuditLog.create({
      action: 'USER_CREATION',
      performedBy: req.user.userId,
      performedByName: req.user.name,
      targetUser: newUser._id,
      targetUserName: newUser.name,
      details: { role, department },
    });

    res.status(201).json({
      message: `${role} account created successfully. User must verify email on first login.`,
      user: {
        id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        department: newUser.department,
        phone: newUser.phone,
        isActive: newUser.isActive,
        isEmailVerified: newUser.isEmailVerified,
      },
    });
  } catch (error: any) {
    console.error('Admin Create User Error:', error);
    res.status(500).json({ message: error.message || 'Server error during user creation.' });
  }
};

export const getAuditLogs = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const logs = await AuditLog.find().sort({ timestamp: -1 }).limit(100);
    res.status(200).json({ logs });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error fetching audit logs.' });
  }
};

/**
 * GET /api/v1/admin/analytics/live
 * Comprehensive, production-grade Live Complaint Analytics calculated from actual MongoDB complaint records.
 */
export const getLiveComplaintAnalytics = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { range, startDate, endDate, category, building, technicianId } = req.query;

    const matchQuery: any = {};

    // 1. Date Range Filter
    const now = new Date();
    let filterStart: Date | null = null;
    let filterEnd: Date = now;

    if (startDate && endDate) {
      filterStart = new Date(String(startDate));
      filterEnd = new Date(String(endDate));
    } else if (range) {
      const r = String(range).toLowerCase();
      if (r === 'today') {
        filterStart = new Date();
        filterStart.setHours(0, 0, 0, 0);
      } else if (r === '7d') {
        filterStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      } else if (r === '30d') {
        filterStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      } else if (r === '90d') {
        filterStart = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      } else if (r === 'year') {
        filterStart = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
      }
    }

    if (filterStart) {
      matchQuery.createdAt = { $gte: filterStart, $lte: filterEnd };
    }

    // 2. Category Filter
    if (category) {
      const catStr = String(category).trim();
      if (catStr !== 'all' && catStr !== '') {
        if (catStr.match(/^[0-9a-fA-F]{24}$/)) {
          matchQuery.category = catStr;
        } else {
          matchQuery.categoryName = { $regex: new RegExp(`^${catStr}$`, 'i') };
        }
      }
    }

    // 3. Building Filter
    if (building) {
      const bStr = String(building).trim();
      if (bStr !== 'all' && bStr !== '') {
        matchQuery['locationDetails.buildingName'] = { $regex: new RegExp(bStr, 'i') };
      }
    }

    // 4. Technician Filter
    if (technicianId) {
      const techStr = String(technicianId).trim();
      if (techStr !== 'all' && techStr !== '') {
        matchQuery.assignedStaff = techStr;
      }
    }

    // Fetch matching complaints
    const complaints = await Complaint.find(matchQuery).lean();

    const totalComplaints = complaints.length;
    let reportedComplaints = 0;
    let assignedComplaints = 0;
    let inProgressComplaints = 0;
    let resolvedComplaints = 0;
    let closedComplaints = 0;
    let reopenedComplaints = 0;
    let overdueComplaints = 0;

    let totalResolutionHours = 0;
    let resolvedCountForAvg = 0;

    // SLA tracking counters
    let withinSLA = 0;
    let approachingDeadline = 0;
    let breachedSLA = 0;

    const sixHoursFromNow = new Date(Date.now() + 6 * 60 * 60 * 1000);

    for (const c of complaints) {
      const status = c.status;
      if (status === 'Reported') reportedComplaints++;
      else if (status === 'Assigned') assignedComplaints++;
      else if (status === 'In Progress' || status === 'Accepted') inProgressComplaints++;
      else if (status === 'Resolved') resolvedComplaints++;
      else if (status === 'Closed') closedComplaints++;

      // Check reopened
      const hasReopen = Boolean(
        c.reopenReason ||
        (Array.isArray(c.timeline) &&
          c.timeline.some((t: any) =>
            t.remarks?.toLowerCase().includes('reopen') || t.remarks?.toLowerCase().includes('re-open')
          ))
      );
      if (hasReopen) reopenedComplaints++;

      // Check overdue / SLA
      const isComplete = status === 'Resolved' || status === 'Closed';
      const isOverdue = !isComplete && c.slaDueDate && new Date(c.slaDueDate) < now;
      if (isOverdue || (!isComplete && c.isEscalated)) {
        overdueComplaints++;
        breachedSLA++;
      } else if (!isComplete && c.slaDueDate) {
        const dueDate = new Date(c.slaDueDate);
        if (dueDate <= sixHoursFromNow && dueDate >= now) {
          approachingDeadline++;
        } else {
          withinSLA++;
        }
      } else if (!isComplete) {
        withinSLA++;
      }

      // Average Resolution Time (ONLY calculated on resolved/closed complaints)
      if (isComplete) {
        const createdTime = new Date(c.createdAt).getTime();
        // Look for resolution timeline timestamp
        let resolvedTime = new Date(c.updatedAt).getTime();
        if (Array.isArray(c.timeline)) {
          const resolvedEvent = c.timeline.find((t: any) => t.status === 'Resolved' || t.status === 'Closed');
          if (resolvedEvent && resolvedEvent.timestamp) {
            resolvedTime = new Date(resolvedEvent.timestamp).getTime();
          }
        }
        const diffHours = Math.max(0, (resolvedTime - createdTime) / (1000 * 60 * 60));
        totalResolutionHours += diffHours;
        resolvedCountForAvg++;
      }
    }

    const averageResolutionTime =
      resolvedCountForAvg > 0 ? Number((totalResolutionHours / resolvedCountForAvg).toFixed(1)) : 0;

    // 5. Category Distribution Breakdown
    const categoryMap = new Map<string, { count: number; resolvedCount: number }>();
    for (const c of complaints) {
      const catName = c.categoryName || 'General';
      const curr = categoryMap.get(catName) || { count: 0, resolvedCount: 0 };
      curr.count++;
      if (c.status === 'Resolved' || c.status === 'Closed') {
        curr.resolvedCount++;
      }
      categoryMap.set(catName, curr);
    }

    const categoryDistribution = Array.from(categoryMap.entries())
      .map(([categoryName, data]) => ({
        categoryName,
        count: data.count,
        resolvedCount: data.resolvedCount,
        percentage: totalComplaints > 0 ? Number(((data.count / totalComplaints) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    // 6. Campus Building / Location Distribution Breakdown
    const buildingMap = new Map<string, { count: number; activeCount: number; resolvedCount: number }>();
    for (const c of complaints) {
      const bName = c.locationDetails?.buildingName || c.locationPath || 'Campus Main Block';
      const curr = buildingMap.get(bName) || { count: 0, activeCount: 0, resolvedCount: 0 };
      curr.count++;
      if (['Reported', 'Assigned', 'Accepted', 'In Progress'].includes(c.status)) {
        curr.activeCount++;
      } else if (['Resolved', 'Closed'].includes(c.status)) {
        curr.resolvedCount++;
      }
      buildingMap.set(bName, curr);
    }

    const buildingDistribution = Array.from(buildingMap.entries())
      .map(([buildingName, data]) => ({
        buildingName,
        count: data.count,
        activeCount: data.activeCount,
        resolvedCount: data.resolvedCount,
        isHotspot: data.count >= 3,
      }))
      .sort((a, b) => b.count - a.count);

    // 7. Monthly Complaint Trends (Past 6 months based on actual MongoDB records)
    const monthMap = new Map<string, { receivedCount: number; resolvedCount: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthMap.set(key, { receivedCount: 0, resolvedCount: 0 });
    }

    // Group actual complaints by month
    for (const c of complaints) {
      const cDate = new Date(c.createdAt);
      const key = `${cDate.getFullYear()}-${String(cDate.getMonth() + 1).padStart(2, '0')}`;
      if (monthMap.has(key)) {
        const item = monthMap.get(key)!;
        item.receivedCount++;
        if (c.status === 'Resolved' || c.status === 'Closed') {
          item.resolvedCount++;
        }
      }
    }

    const monthlyTrends = Array.from(monthMap.entries()).map(([month, data]) => ({
      month,
      receivedCount: data.receivedCount,
      resolvedCount: data.resolvedCount,
    }));

    // 8. Technician Performance
    const technicians = await User.find({ role: 'STAFF', isActive: true })
      .select('name department email phone')
      .lean();

    const technicianPerformance = technicians.map((tech) => {
      const techIdStr = tech._id.toString();
      const techComplaints = complaints.filter(
        (c) => c.assignedStaff && c.assignedStaff.toString() === techIdStr
      );

      const assigned = techComplaints.length;
      let completed = 0;
      let pending = 0;
      let techHours = 0;

      for (const tc of techComplaints) {
        if (tc.status === 'Resolved' || tc.status === 'Closed') {
          completed++;
          const crTime = new Date(tc.createdAt).getTime();
          const upTime = new Date(tc.updatedAt).getTime();
          techHours += Math.max(0, (upTime - crTime) / (1000 * 60 * 60));
        } else {
          pending++;
        }
      }

      return {
        technicianId: tech._id,
        name: tech.name,
        department: tech.department || 'Maintenance',
        phone: tech.phone,
        assigned,
        completed,
        pending,
        avgResolutionHours: completed > 0 ? Number((techHours / completed).toFixed(1)) : 0,
      };
    }).sort((a, b) => b.completed - a.completed);

    res.status(200).json({
      success: true,
      statistics: {
        totalComplaints,
        reportedComplaints,
        assignedComplaints,
        inProgressComplaints,
        resolvedComplaints,
        closedComplaints,
        reopenedComplaints,
        overdueComplaints,
        averageResolutionTime,
      },
      categoryDistribution,
      buildingDistribution,
      monthlyTrends,
      technicianPerformance,
      slaMonitoring: {
        withinSLA,
        approachingDeadline,
        breachedSLA,
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('[Live Complaint Analytics Error]:', error);
    res.status(500).json({ success: false, message: error.message || 'Error generating live complaint analytics.' });
  }
};

/**
 * GET /api/v1/admin/notifications/history
 * Central administrative notification history across SMS, WhatsApp, and In-App channels.
 */
export const getNotificationHistory = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { channel, status, search, page = 1, limit = 20 } = req.query;
    const query: any = {};

    if (channel && String(channel) !== 'all') {
      query.channel = String(channel).toUpperCase();
    }

    if (status && String(status) !== 'all') {
      query.status = String(status).toUpperCase();
    }

    if (search) {
      const searchStr = String(search).trim();
      query.$or = [
        { ticketId: { $regex: searchStr, $options: 'i' } },
        { recipientPhone: { $regex: searchStr, $options: 'i' } },
        { recipientPhoneMasked: { $regex: searchStr, $options: 'i' } },
        { recipientName: { $regex: searchStr, $options: 'i' } },
        { messageType: { $regex: searchStr, $options: 'i' } },
      ];
    }

    const { NotificationLog } = await import('../models/NotificationLog');

    const p = Math.max(1, Number(page));
    const l = Math.min(100, Math.max(1, Number(limit)));
    const skip = (p - 1) * l;

    const [logs, total, totalFailed, totalDelivered, totalSent, totalSimulated] = await Promise.all([
      NotificationLog.find(query).sort({ createdAt: -1 }).skip(skip).limit(l).lean(),
      NotificationLog.countDocuments(query),
      NotificationLog.countDocuments({ status: 'FAILED' }),
      NotificationLog.countDocuments({ status: 'DELIVERED' }),
      NotificationLog.countDocuments({ status: 'SENT' }),
      NotificationLog.countDocuments({ status: 'SIMULATED' }),
    ]);

    res.status(200).json({
      success: true,
      logs,
      pagination: {
        total,
        page: p,
        pages: Math.ceil(total / l),
        limit: l,
      },
      kpi: {
        total,
        totalDelivered,
        totalSent,
        totalFailed,
        totalSimulated,
      },
    });
  } catch (error: any) {
    console.error('[Notification History Error]:', error);
    res.status(500).json({ success: false, message: error.message || 'Error fetching notification history.' });
  }
};

/**
 * POST /api/v1/admin/notifications/retry/:id
 * Re-attempts dispatch of a failed notification record.
 */
export const retryFailedNotification = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { NotificationLog } = await import('../models/NotificationLog');

    const log = await NotificationLog.findById(id);
    if (!log) {
      res.status(404).json({ success: false, message: 'Notification record not found.' });
      return;
    }

    const { getSmsProvider } = await import('../services/twilioSmsService');
    const { dispatchWhatsAppNotification } = await import('../services/metaWhatsAppService');

    let dispatchSuccess = false;
    let providerMsgId: string | undefined;
    let errMsg: string | undefined;

    if (log.channel === 'SMS' && log.recipientPhone) {
      const smsProvider = getSmsProvider();
      const resSms = await smsProvider.sendSms(log.recipientPhone, log.messageBody, `${log.ticketId}_RETRY`);
      dispatchSuccess = resSms.success;
      providerMsgId = resSms.carrierMessageId;
      errMsg = resSms.error;
    } else if (log.channel === 'WHATSAPP' && log.recipientPhone) {
      const waRes = await dispatchWhatsAppNotification({
        ticketId: log.ticketId || 'RETRY',
        recipientPhone: log.recipientPhone,
        recipientRole: log.recipientRole || 'ADMIN',
        notificationType: log.messageType as any,
        bypassDuplicateCheck: true,
      });
      dispatchSuccess = waRes.status === 'SENT' || waRes.status === 'DELIVERED';
      providerMsgId = waRes.providerMessageId;
      errMsg = waRes.failureReason;
    }

    log.attempts = (log.attempts || 1) + 1;
    log.lastAttemptAt = new Date();
    if (dispatchSuccess) {
      log.status = 'SENT';
      log.failureReason = undefined;
      log.providerMessageId = providerMsgId || log.providerMessageId;
      log.sentAt = new Date();
    } else {
      log.status = 'FAILED';
      log.failureReason = errMsg || 'Retry dispatch failed.';
    }

    await log.save();

    res.status(200).json({
      success: dispatchSuccess,
      message: dispatchSuccess ? 'Notification successfully re-dispatched.' : 'Retry attempt failed.',
      notification: log,
    });
  } catch (error: any) {
    console.error('[Notification Retry Error]:', error);
    res.status(500).json({ success: false, message: error.message || 'Error retrying notification.' });
  }
};

