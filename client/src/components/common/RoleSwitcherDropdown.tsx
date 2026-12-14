import React from 'react';
import { useAuth } from '../../context/AuthContext';
import type { UserRole } from '../../types/index';

export const RoleSwitcherDropdown: React.FC = () => {
  const { user } = useAuth();

  if (!user) return null;

  const roleColors: Record<UserRole, string> = {
    STUDENT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    FACULTY: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    ADMIN: 'bg-rose-50 text-rose-700 border-rose-200',
    STAFF: 'bg-amber-50 text-amber-700 border-amber-200',
  };

  return (
    <div
      className={`flex items-center gap-2 text-xs font-bold px-3 py-1.5 rounded-xl border ${
        roleColors[user.role]
      } shadow-2xs`}
    >
      <span className="h-2 w-2 rounded-full bg-current" />
      <span>Role: {user.role}</span>
    </div>
  );
};

