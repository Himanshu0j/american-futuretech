import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, Mail, ArrowRight, ShieldCheck, GraduationCap } from 'lucide-react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

export default function StudentLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e?.preventDefault();
    setError('');
    try {
      setLoading(true);
      const res = await axios.post('/api/auth/login', { email, password });
      if (res.data.success) {
        localStorage.setItem('token', res.data.token);
        localStorage.setItem('aft_admin_token', res.data.token);
        await login(res.data.token, res.data.user);
        navigate('/student/dashboard');
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          (err.response
            ? 'Login failed. Please try again.'
            : 'Could not reach the server. Check your internet connection and try again.'),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-slate-900 flex flex-col justify-center items-center px-4 py-12 relative selection:bg-[rgb(var(--tw-gold-500))] selection:text-[color:rgb(var(--tw-ink-900))]">
      <div className="w-full max-w-md relative z-10">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center justify-center mb-3">
            <img
              src="/images/logo-horizontal.webp"
              alt="American FutureTech"
              className="h-12 w-auto object-contain"
            />
          </Link>
          <div className="text-xs font-bold uppercase tracking-wider text-[color:rgb(var(--tw-blue-700))] mt-1 flex items-center justify-center gap-1.5">
            <GraduationCap className="w-4 h-4" />
            <span>Student Classroom Portal</span>
          </div>
        </div>

        {/* Login Card */}
        <div className="rounded-3xl bg-white border border-slate-200 p-8 shadow-sm">
          <h1 className="text-2xl font-heading font-black text-[color:rgb(var(--tw-ink-900))] mb-1">Learner Authentication</h1>
          <p className="text-xs text-slate-600 mb-6">Enter your student portal credentials to access enrolled cohorts and labs.</p>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs mb-5 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Student Email Address</label>
              <div className="relative">
                <input
                  type="email"
                  required
                  placeholder="student@americanfuturetech.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-3 pl-10 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder:text-slate-400 text-xs focus:outline-none focus:border-[rgb(var(--tw-ink-900))] focus:bg-white transition-all"
                />
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-bold text-slate-700">Password</label>
              </div>
              <div className="relative">
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-3 pl-10 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder:text-slate-400 text-xs focus:outline-none focus:border-[rgb(var(--tw-ink-900))] focus:bg-white transition-all font-mono"
                />
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-6 rounded-full bg-[rgb(var(--tw-blue-700))] hover:bg-[rgb(var(--tw-blue-800))] text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2 cursor-pointer"
            >
              {loading ? 'Authenticating...' : (
                <>
                  Access Student Portal
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 space-y-2 text-center text-xs text-slate-600">
            <p>
              Forgot your password? Password resets are handled by the academy administrator —{' '}
              <Link to="/contact" className="text-[color:rgb(var(--tw-blue-700))] hover:text-[color:rgb(var(--tw-ink-900))] font-bold hover:underline">
                contact admissions
              </Link>
              . There is no self-service reset.
            </p>
            <p>
              Enrolling for the first time?{' '}
              <Link to="/contact" className="text-[color:rgb(var(--tw-blue-700))] hover:text-[color:rgb(var(--tw-ink-900))] font-bold hover:underline">
                Request access from admissions
              </Link>{' '}
              — student accounts are issued by our team.
            </p>
          </div>
        </div>

        <div className="mt-6 text-center">
          <Link to="/" className="text-xs text-slate-600 hover:text-[color:rgb(var(--tw-ink-900))] transition-colors font-semibold">
            &larr; Return to American FutureTech Homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
