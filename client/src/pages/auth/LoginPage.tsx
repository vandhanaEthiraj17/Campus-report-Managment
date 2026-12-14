import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../../components/common/BrandLogo';
import {
  User,
  GraduationCap,
  Lock,
  ArrowRight,
  ShieldAlert,
  Wrench,
  Shield,
  Phone,
  Mail,
  RotateCw,
} from 'lucide-react';
import type { UserRole } from '../../types';

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();

  // Tab State: 'signin' | 'register'
  const [activeTab, setActiveTab] = useState<'signin' | 'register'>('signin');

  // Selected Role: Supports STUDENT, FACULTY, STAFF, ADMIN for signin; STUDENT, FACULTY for registration
  const [selectedRole, setSelectedRole] = useState<UserRole>('STUDENT');

  // Input states
  const [identifier, setIdentifier] = useState(''); // For signin
  const [regIdentifier, setRegIdentifier] = useState(''); // Register Number / Faculty ID for registration
  const [name, setName] = useState(''); // Full Name
  const [mobile, setMobile] = useState(''); // Mobile Number
  const [email, setEmail] = useState(''); // Campus Email
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Background scene switcher
  const [currentBg, setCurrentBg] = useState('/campus_main.png');

  const handleTabChange = (tab: 'signin' | 'register') => {
    setActiveTab(tab);
    setErrorMsg('');
    setSuccessMsg('');
    setIdentifier('');
    setRegIdentifier('');
    setName('');
    setMobile('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');

    // If switching to register, restrict role to STUDENT or FACULTY
    if (tab === 'register' && selectedRole !== 'STUDENT' && selectedRole !== 'FACULTY') {
      setSelectedRole('STUDENT');
    }
  };

  const handleRoleSelect = (role: UserRole) => {
    setSelectedRole(role);
    setErrorMsg('');
    setSuccessMsg('');
  };

  // Sign In submit handler
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!identifier.trim()) {
      setErrorMsg('Please enter your Mobile Number, Register Number, or Email.');
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setIsLoading(true);
    try {
      await login(identifier.trim(), password, selectedRole);
    } catch (err: any) {
      console.error('Sign in error:', err);
      const isNetworkOrProxy =
        err.message?.includes('Network') ||
        err.code === 'ERR_BAD_RESPONSE' ||
        err.code === 'ERR_NETWORK' ||
        (err.response?.status && err.response.status >= 500 && !err.response.data?.message);
      setErrorMsg(
        err.response?.data?.message ||
        (isNetworkOrProxy
          ? 'Cannot connect to backend server. Please verify the backend service is running on port 5000.'
          : 'Invalid Mobile Number, ID, or password. Please try again.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Direct Student & Faculty Account Creation submit handler
  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (selectedRole !== 'STUDENT' && selectedRole !== 'FACULTY') {
      setErrorMsg('Self-registration is available for Students and Faculty only.');
      return;
    }

    if (!name.trim()) {
      setErrorMsg('Please enter your Full Name.');
      return;
    }

    if (!regIdentifier.trim()) {
      setErrorMsg(selectedRole === 'STUDENT' ? 'Please enter your Student Register Number.' : 'Please enter your Faculty ID.');
      return;
    }

    if (!mobile.trim() || mobile.replace(/\D/g, '').length < 10) {
      setErrorMsg('Please enter a valid 10-digit Mobile Number.');
      return;
    }

    if (!password) {
      setErrorMsg('Please enter a password.');
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      await register({
        identifier: regIdentifier.trim().toUpperCase(),
        name: name.trim(),
        mobile: mobile.trim(),
        email: email.trim() || `${regIdentifier.trim().toLowerCase()}@campus.edu`,
        password,
        confirmPassword,
        role: selectedRole,
      });
      setSuccessMsg('Account created and saved to Excel roster successfully! Redirecting...');
    } catch (err: any) {
      console.error('Registration Error:', err);
      setErrorMsg(err.response?.data?.message || 'Failed to complete registration. Please check your details.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen relative flex items-center justify-center p-4 bg-cover bg-center transition-all duration-700 font-sans"
      style={{ backgroundImage: `url(${currentBg})` }}
    >
      {/* Background Dim & Backdrop Blur */}
      <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-[3px]" />

      {/* Campus Location Environment Switcher */}
      <div className="absolute top-4 left-4 z-20 hidden md:flex items-center gap-1.5 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-white/10 shadow-lg text-white">
        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mr-1">
          Scene:
        </span>
        <button
          type="button"
          onClick={() => setCurrentBg('/campus_main.png')}
          className={`px-2.5 py-1 rounded-xl text-[10px] font-bold transition-all cursor-pointer ${
            currentBg === '/campus_main.png' || currentBg === '/campus_background.png'
              ? 'bg-blue-600 text-white shadow-md'
              : 'hover:bg-white/10 text-slate-300'
          }`}
        >
          Main Building
        </button>
        <button
          type="button"
          onClick={() => setCurrentBg('/campus_academic_block.png')}
          className={`px-2.5 py-1 rounded-xl text-[10px] font-bold transition-all cursor-pointer ${
            currentBg === '/campus_academic_block.png'
              ? 'bg-blue-600 text-white shadow-md'
              : 'hover:bg-white/10 text-slate-300'
          }`}
        >
          Academic Block
        </button>
        <button
          type="button"
          onClick={() => setCurrentBg('/campus_computer_lab.png')}
          className={`px-2.5 py-1 rounded-xl text-[10px] font-bold transition-all cursor-pointer ${
            currentBg === '/campus_computer_lab.png'
              ? 'bg-blue-600 text-white shadow-md'
              : 'hover:bg-white/10 text-slate-300'
          }`}
        >
          Computer Labs
        </button>
      </div>

      {/* Main Login / Registration Card */}
      <div className="relative z-10 w-full max-w-md bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/60 p-6 sm:p-8 transition-all my-8">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo size="lg" className="mb-3" />
          <div className="inline-block px-2.5 py-0.5 mb-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-black uppercase tracking-wider">
            Adhiyamaan College of Engineering
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">SmartCampus</h1>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            Issue Reporting & Maintenance Management Platform
          </p>
        </div>

        {/* Tab Switcher: Sign In vs Create Account */}
        <div className="flex rounded-xl bg-slate-100 p-1 border border-slate-200/80 mb-5">
          <button
            type="button"
            onClick={() => handleTabChange('signin')}
            className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'signin'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('register')}
            className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'register'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Role Selector */}
        <div className="mb-5">
          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
            SELECT ROLE
          </label>
          {activeTab === 'signin' ? (
            /* Sign In: All 4 Roles Available */
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => handleRoleSelect('STUDENT')}
                className={`py-2 px-1 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  selectedRole === 'STUDENT'
                    ? 'bg-blue-50 border-blue-500 text-blue-700 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <GraduationCap className="h-4 w-4 text-blue-600" />
                <span>Student</span>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSelect('FACULTY')}
                className={`py-2 px-1 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  selectedRole === 'FACULTY'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <User className="h-4 w-4 text-indigo-600" />
                <span>Faculty</span>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSelect('STAFF')}
                className={`py-2 px-1 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  selectedRole === 'STAFF'
                    ? 'bg-amber-50 border-amber-500 text-amber-700 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Wrench className="h-4 w-4 text-amber-600" />
                <span>Technician</span>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSelect('ADMIN')}
                className={`py-2 px-1 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  selectedRole === 'ADMIN'
                    ? 'bg-rose-50 border-rose-500 text-rose-700 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Shield className="h-4 w-4 text-rose-600" />
                <span>Admin</span>
              </button>
            </div>
          ) : (
            /* Create Account: ONLY Student and Faculty (Admins & Technicians are permanent) */
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleRoleSelect('STUDENT')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  selectedRole === 'STUDENT'
                    ? 'bg-blue-50 border-blue-500 text-blue-700 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <GraduationCap className="h-4.5 w-4.5 text-blue-600" />
                <span>Student</span>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSelect('FACULTY')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  selectedRole === 'FACULTY'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <User className="h-4.5 w-4.5 text-indigo-600" />
                <span>Faculty</span>
              </button>
            </div>
          )}
        </div>

        {/* Error and Success Banners */}
        {errorMsg && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium flex items-center gap-2 animate-in fade-in duration-200">
            <ShieldAlert className="h-4 w-4 text-rose-500 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-medium flex items-center gap-2 animate-in fade-in duration-200">
            <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* TAB 1: SIGN IN FORM */}
        {activeTab === 'signin' && (
          <form onSubmit={handleSignIn} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                {selectedRole === 'STUDENT'
                  ? 'Student Register Number, Mobile, or Email'
                  : selectedRole === 'FACULTY'
                  ? 'Faculty ID, Mobile, or Email'
                  : selectedRole === 'ADMIN'
                  ? 'Admin ID, Mobile, or Email'
                  : 'Technician Staff ID, Mobile, or Email'}
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    selectedRole === 'STUDENT'
                      ? 'e.g. 6176AC21UCS143 or Mobile'
                      : selectedRole === 'FACULTY'
                      ? 'e.g. FAC-CSE-001 or Mobile'
                      : selectedRole === 'ADMIN'
                      ? 'e.g. ADMIN-001, ADMIN-002, or 919952912177'
                      : 'e.g. STAFF-PLUMB-001 or 9876500001'
                  }
                  className="w-full glass-input rounded-xl pl-10 pr-3.5 py-2.5 text-xs bg-slate-50/50 border border-slate-200 focus:border-blue-500 focus:bg-white transition-all outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full glass-input rounded-xl pl-10 pr-3.5 py-2.5 text-xs bg-slate-50/50 border border-slate-200 focus:border-blue-500 focus:bg-white transition-all outline-none"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-lg shadow-blue-500/25 disabled:opacity-60 flex items-center justify-center gap-2 transition-all cursor-pointer mt-2"
            >
              {isLoading ? (
                <>
                  <RotateCw className="h-4 w-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign In to SmartCampus</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* TAB 2: CREATE ACCOUNT FORM (Direct Student & Faculty Account Creation) */}
        {activeTab === 'register' && (
          <form onSubmit={handleCreateAccount} className="space-y-3.5">
            {/* Full Name */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Full Name *
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full glass-input rounded-xl pl-10 pr-3.5 py-2.5 text-xs bg-slate-50/50 border border-slate-200 focus:border-blue-500 focus:bg-white transition-all outline-none"
                  required
                />
              </div>
            </div>

            {/* Student Register Number or Faculty ID */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                {selectedRole === 'STUDENT' ? 'Student Register Number *' : 'Faculty ID *'}
              </label>
              <div className="relative">
                <GraduationCap className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={regIdentifier}
                  onChange={(e) => setRegIdentifier(e.target.value)}
                  placeholder={selectedRole === 'STUDENT' ? 'e.g. 6176AC21UCS143' : 'e.g. FAC-CSE-001'}
                  className="w-full glass-input rounded-xl pl-10 pr-3.5 py-2.5 text-xs font-mono font-bold bg-slate-50/50 border border-slate-200 focus:border-blue-500 focus:bg-white transition-all outline-none uppercase"
                  required
                />
              </div>
            </div>

            {/* Mobile Number */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Mobile Number *
              </label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="Enter 10-digit mobile number"
                  className="w-full glass-input rounded-xl pl-10 pr-3.5 py-2.5 text-xs bg-slate-50/50 border border-slate-200 focus:border-blue-500 focus:bg-white transition-all outline-none"
                  required
                />
              </div>
            </div>

            {/* Email (Optional, auto-generated if left blank) */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Campus Email <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={selectedRole === 'STUDENT' ? 'e.g. yourname@campus.edu' : 'e.g. faculty@campus.edu'}
                  className="w-full glass-input rounded-xl pl-10 pr-3.5 py-2.5 text-xs bg-slate-50/50 border border-slate-200 focus:border-blue-500 focus:bg-white transition-all outline-none"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Create Password *
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create password (min. 6 characters)"
                  className="w-full glass-input rounded-xl pl-10 pr-3.5 py-2.5 text-xs bg-slate-50/50 border border-slate-200 focus:border-blue-500 focus:bg-white transition-all outline-none"
                  required
                />
              </div>
            </div>

            {/* Confirm Password */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Confirm Password *
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password to confirm"
                  className="w-full glass-input rounded-xl pl-10 pr-3.5 py-2.5 text-xs bg-slate-50/50 border border-slate-200 focus:border-blue-500 focus:bg-white transition-all outline-none"
                  required
                />
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-blue-500/25 disabled:opacity-60 flex items-center justify-center gap-2 transition-all cursor-pointer mt-3"
            >
              {isLoading ? (
                <>
                  <RotateCw className="h-4 w-4 animate-spin" />
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <span>Create Account & Access Portal</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
