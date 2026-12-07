import Link from 'next/link';
import { FiArrowLeft } from 'react-icons/fi';

// The frame the sign-in, forgot-password and reset-password screens share.
export default function AuthShell({ title, subtitle, children }: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#f2f2f7] flex items-center justify-center p-4">
      <Link
        href="/auth/login"
        className="fixed top-5 left-5 flex items-center gap-1.5 text-[13px] font-medium text-[rgba(60,60,67,0.6)] hover:text-[#007AFF] transition-colors group"
      >
        <FiArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform duration-150" />
        Sign in
      </Link>
      <div className="w-full max-w-sm animate-slide-up">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-[20px] bg-[#007AFF] flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-200/60">
            <span className="text-white font-bold text-2xl tracking-tight">G</span>
          </div>
          <h1 className="text-[26px] font-bold text-gray-900 tracking-tight leading-tight">{title}</h1>
          {subtitle && <p className="text-sm text-[rgba(60,60,67,0.55)] mt-1.5 font-medium">{subtitle}</p>}
        </div>
        <div className="bg-white rounded-3xl shadow-sm border border-[rgba(60,60,67,0.07)] px-7 py-8">
          {children}
        </div>
      </div>
    </div>
  );
}

export const inputClass =
  'w-full pl-10 pr-4 py-3 bg-[#f2f2f7] rounded-xl border-0 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/30 text-gray-900 placeholder-gray-400 text-sm transition-all';
export const buttonClass =
  'w-full bg-[#007AFF] hover:bg-[#0071E3] active:bg-[#0062CC] disabled:bg-[#007AFF]/50 text-white font-semibold py-3 rounded-xl transition-all duration-200 flex items-center justify-center gap-2 text-sm shadow-sm shadow-blue-200';
export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/$/, '');
