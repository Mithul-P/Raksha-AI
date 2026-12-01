import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Shield, Network, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE } from '../lib/api';
import BrandMark from '../components/BrandMark';

export default function Login() {
  const [step, setStep] = useState<'login' | 'mfa' | 'signup'>('login');
  const [investigatorId, setInvestigatorId] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  const [signupData, setSignupData] = useState({
    username: '',
    password: '',
    fullName: '',
    rank: 'Investigator',
    department: 'Police Department'
  });
  
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [mfaToken, setMfaToken] = useState('');

  const navigate = useNavigate();
  const { login, continueAsGuest } = useAuth();

  const handleGuest = async () => {
    setError('');
    setIsLoading(true);
    const ok = await continueAsGuest();
    setIsLoading(false);
    if (ok) navigate('/dashboard');
    else setError('Guest access is not available right now.');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    
    if (!investigatorId.trim()) {
      setError('Investigator ID is required.');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(API_BASE + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: investigatorId, password })
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.detail || data.error || 'Invalid Investigator ID or password.');
      } else if (data.mfa_required) {
        setMfaToken(data.mfa_token);
        setStep('mfa');
      } else {
        login(data.token, data.user);
        navigate('/dashboard');
      }
    } catch (err) {
      setError('An error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    
    if (mfaCode.length !== 6) {
      setError('Enter a valid 6-digit code.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(API_BASE + '/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mfa_token: mfaToken, code: mfaCode })
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.detail || data.error || 'Invalid verification code.');
      } else {
        login(data.token, data.user);
        navigate('/dashboard');
      }
    } catch (err) {
      setError('An error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    
    if (!signupData.username || !signupData.password || !signupData.fullName) {
      setError('Please fill in all required fields.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(API_BASE + '/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: signupData.username,
          password: signupData.password,
          full_name: signupData.fullName,
          rank: signupData.rank,
          department: signupData.department
        })
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.detail || data.error || 'Failed to create account.');
      } else {
        setSuccessMsg('Account created successfully! You can now sign in.');
        setStep('login');
      }
    } catch (err) {
      setError('An error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-base-bg flex flex-col md:flex-row text-base-text font-sans">
      {/* Left side: Branding & Network Viz */}
      <div className="hidden md:flex md:w-1/2 lg:w-3/5 hero-wash relative flex-col justify-between p-12 overflow-hidden border-r border-base-border">
        <div className="relative z-10">
          <div className="flex items-center space-x-3 mb-6">
            <BrandMark size={40} />
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Raksha AI</h1>
              <p className="font-mono text-xs tracking-wider text-base-muted uppercase">Criminal network intelligence</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-auto">
          <span className="ink-tag mb-4">Secure investigator portal</span>
          <h2 className="text-3xl font-semibold tracking-tight mb-4 max-w-lg">Follow the people, phones and money across every case.</h2>
          <p className="text-base-muted max-w-md text-sm leading-relaxed mb-8">
            Advanced network analytics, entity resolution, and cross-case intelligence gathering module. 
            All access and investigative activities are strictly logged.
          </p>
          <div className="flex items-center space-x-6 text-xs font-semibold text-base-muted">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-base-success"></span>
              <span>System Operational</span>
            </div>
            <div className="font-mono">150 case graphs</div>
          </div>
        </div>

        {/* Abstract Animated Network Background */}
        <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
          <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--dot)" strokeWidth="1" />
              </pattern>
              
              <style>
                {`
                  @keyframes pulse-node {
                    0%, 100% { opacity: 0.3; transform: scale(0.9); }
                    50% { opacity: 0.8; transform: scale(1.1); }
                  }
                  @keyframes float-node {
                    0%, 100% { transform: translateY(0) translateX(0); }
                    33% { transform: translateY(-10px) translateX(5px); }
                    66% { transform: translateY(5px) translateX(-10px); }
                  }
                  @keyframes line-pulse {
                    0%, 100% { opacity: 0.1; }
                    50% { opacity: 0.4; }
                  }
                  .anim-node {
                    animation: float-node 20s infinite ease-in-out;
                  }
                  .anim-node-core {
                    fill: var(--accent);
                    animation: pulse-node 4s infinite ease-in-out;
                  }
                  .n-1 { animation-delay: 0s; }
                  .n-2 { animation-delay: -3s; }
                  .n-3 { animation-delay: -7s; }
                  .n-4 { animation-delay: -11s; }
                  .n-5 { animation-delay: -14s; }
                  .n-6 { animation-delay: -17s; }
                  .n-7 { animation-delay: -2s; }

                  .anim-edge {
                    stroke: var(--accent);
                    stroke-width: 1;
                    animation: line-pulse 8s infinite ease-in-out;
                  }
                  .e-1 { animation-delay: 0s; }
                  .e-2 { animation-delay: -2s; }
                  .e-3 { animation-delay: -4s; }
                  .e-4 { animation-delay: -6s; }
                `}
              </style>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />
            
            <g className="opacity-40">
              {/* Edges */}
              <line x1="15%" y1="20%" x2="35%" y2="50%" className="anim-edge e-1" />
              <line x1="35%" y1="50%" x2="65%" y2="35%" className="anim-edge e-2" />
              <line x1="65%" y1="35%" x2="85%" y2="70%" className="anim-edge e-3" />
              <line x1="35%" y1="50%" x2="50%" y2="85%" className="anim-edge e-4" />
              <line x1="50%" y1="85%" x2="85%" y2="70%" className="anim-edge e-1" />
              <line x1="15%" y1="20%" x2="65%" y2="35%" className="anim-edge e-2" />
              <line x1="10%" y1="65%" x2="35%" y2="50%" className="anim-edge e-3" />
              <line x1="10%" y1="65%" x2="50%" y2="85%" className="anim-edge e-4" />
              <line x1="80%" y1="15%" x2="65%" y2="35%" className="anim-edge e-1" />

              {/* Nodes */}
              <g className="anim-node n-1" style={{ transformOrigin: '15% 20%' }}>
                <circle cx="15%" cy="20%" r="6" className="anim-node-core" />
                <circle cx="15%" cy="20%" r="14" fill="none" stroke="var(--sand)" strokeWidth="1" strokeDasharray="4 2" />
              </g>

              <g className="anim-node n-2" style={{ transformOrigin: '35% 50%' }}>
                <circle cx="35%" cy="50%" r="8" className="anim-node-core" />
                <circle cx="35%" cy="50%" r="18" fill="none" stroke="var(--sand)" strokeWidth="1" />
              </g>

              <g className="anim-node n-3" style={{ transformOrigin: '65% 35%' }}>
                <circle cx="65%" cy="35%" r="7" className="anim-node-core" />
                <circle cx="65%" cy="35%" r="16" fill="none" stroke="var(--sand)" strokeWidth="1" strokeDasharray="2 4" />
              </g>

              <g className="anim-node n-4" style={{ transformOrigin: '85% 70%' }}>
                <circle cx="85%" cy="70%" r="5" className="anim-node-core" />
              </g>

              <g className="anim-node n-5" style={{ transformOrigin: '50% 85%' }}>
                <circle cx="50%" cy="85%" r="9" className="anim-node-core" />
                <circle cx="50%" cy="85%" r="22" fill="none" stroke="var(--sand)" strokeWidth="0.5" />
              </g>

              <g className="anim-node n-6" style={{ transformOrigin: '10% 65%' }}>
                <circle cx="10%" cy="65%" r="4" className="anim-node-core" />
              </g>

              <g className="anim-node n-7" style={{ transformOrigin: '80% 15%' }}>
                <circle cx="80%" cy="15%" r="5" className="anim-node-core" />
              </g>
            </g>
          </svg>
        </div>
      </div>

      {/* Right side: Login Form */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          {/* Mobile branding */}
          <div className="md:hidden flex flex-col items-center mb-10 text-center">
            <div className="mb-4"><BrandMark size={44} /></div>
            <h1 className="text-xl font-bold tracking-tight">Raksha AI</h1>
            <p className="text-xs font-semibold text-base-muted uppercase mt-1">AI-Powered Investigation Platform</p>
          </div>

          <div className="bg-base-card border border-base-border rounded p-8 relative overflow-hidden animate-rise">
            
            {step === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-6">
                {successMsg && (
                  <div className="bg-base-success/10 border border-base-success/50 text-base-success text-sm rounded p-3">
                    {successMsg}
                  </div>
                )}
                <div>
                  <label className="block text-sm font-semibold text-base-muted mb-2" htmlFor="username">
                    Investigator ID / Email
                  </label>
                  <input
                    id="username"
                    type="text"
                    value={investigatorId}
                    onChange={(e) => setInvestigatorId(e.target.value)}
                    placeholder="Enter Investigator ID or Email"
                    className="w-full bg-base-bg border border-base-border rounded px-4 py-3 text-sm text-base-text focus:outline-none focus:border-base-accent focus:ring-1 focus:ring-base-accent transition-colors"
                    disabled={isLoading}
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-semibold text-base-muted mb-2" htmlFor="password">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full bg-base-bg border border-base-border rounded px-4 py-3 text-sm text-base-text focus:outline-none focus:border-base-accent focus:ring-1 focus:ring-base-accent transition-colors pr-12"
                      disabled={isLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-base-muted hover:text-base-text focus:outline-none"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="bg-base-critical/10 border border-base-critical/50 text-base-critical text-sm rounded p-3 flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <label className="flex items-center space-x-2 cursor-pointer group">
                    <input type="checkbox" className="w-4 h-4 rounded border-base-border bg-base-bg text-base-accent focus:ring-base-accent focus:ring-offset-base-card" />
                    <span className="text-sm text-base-muted group-hover:text-base-text transition-colors">Remember this device</span>
                  </label>
                  <button type="button" className="text-sm font-semibold text-base-muted hover:text-base-text transition-colors">
                    Forgot Password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="press w-full bg-base-accent text-base-on-accent hover:brightness-110 font-semibold py-3 px-4 rounded transition-colors flex justify-center items-center"
                >
                  {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Sign in'}
                </button>

                <button
                  type="button"
                  onClick={handleGuest}
                  disabled={isLoading}
                  className="press w-full border border-base-border-strong hover:border-base-accent text-base-text font-semibold py-3 px-4 rounded transition-colors"
                >
                  Explore the demo as a guest
                </button>

                <div className="mt-6 pt-6 border-t border-base-border text-center">
                  <p className="text-sm text-base-muted">
                    Don't have an account?{' '}
                    <button type="button" onClick={() => {setStep('signup'); setError(''); setSuccessMsg('');}} className="text-base-text font-semibold hover:underline">
                      Apply for Access
                    </button>
                  </p>
                </div>
              </form>
            ) : step === 'mfa' ? (
              <form onSubmit={handleMfa} className="space-y-6">
                <div className="text-center mb-6">
                  <h3 className="text-lg font-bold mb-2">Two-Factor Authentication</h3>
                  <p className="text-sm text-base-muted">Enter the 6-digit code from your authenticator app.</p>
                  <p className="text-xs text-base-warning mt-2 font-semibold">Prototype MFA: Use code 123456</p>
                </div>

                <div>
                  <input
                    type="text"
                    maxLength={6}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="_ _ _ _ _ _"
                    className="w-full bg-base-bg border border-base-border rounded px-4 py-4 text-center tracking-[0.5em] text-xl font-bold text-base-text focus:outline-none focus:border-base-accent focus:ring-1 focus:ring-base-accent transition-colors"
                    disabled={isLoading}
                  />
                </div>

                {error && (
                  <div className="bg-base-critical/10 border border-base-critical/50 text-base-critical text-sm rounded p-3 flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="press w-full bg-base-accent text-base-on-accent hover:brightness-110 font-semibold py-3 px-4 rounded transition-colors flex justify-center items-center"
                >
                  {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'VERIFY'}
                </button>
                <button
                  type="button"
                  onClick={() => { setStep('login'); setMfaCode(''); setError(''); }}
                  className="w-full text-sm font-semibold text-base-muted hover:text-base-text transition-colors mt-2"
                  disabled={isLoading}
                >
                  Return to Login
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignup} className="space-y-4">
                <div className="text-center mb-6">
                  <h3 className="text-lg font-bold mb-2">Request Platform Access</h3>
                  <p className="text-sm text-base-muted">Complete this form to apply for a personnel profile.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-base-muted mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={signupData.fullName}
                    onChange={(e) => setSignupData({...signupData, fullName: e.target.value})}
                    placeholder="Inspector John Doe"
                    className="w-full bg-base-bg border border-base-border rounded px-3 py-2 text-sm text-base-text focus:outline-none focus:border-base-accent"
                    disabled={isLoading}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-base-muted mb-1">Investigator ID / Email</label>
                  <input
                    type="text"
                    required
                    value={signupData.username}
                    onChange={(e) => setSignupData({...signupData, username: e.target.value})}
                    placeholder="INV-XXXX or email"
                    className="w-full bg-base-bg border border-base-border rounded px-3 py-2 text-sm text-base-text focus:outline-none focus:border-base-accent"
                    disabled={isLoading}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-base-muted mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={signupData.password}
                      onChange={(e) => setSignupData({...signupData, password: e.target.value})}
                      placeholder="••••••••"
                      className="w-full bg-base-bg border border-base-border rounded px-3 py-2 text-sm text-base-text focus:outline-none focus:border-base-accent pr-10"
                      disabled={isLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-base-muted hover:text-base-text focus:outline-none"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-base-muted mb-1">Rank</label>
                    <select
                      value={signupData.rank}
                      onChange={(e) => setSignupData({...signupData, rank: e.target.value})}
                      className="w-full bg-base-bg border border-base-border rounded px-3 py-2 text-sm text-base-text focus:outline-none focus:border-base-accent"
                      disabled={isLoading}
                    >
                      <option>Constable</option>
                      <option>Sub-Inspector</option>
                      <option>Inspector</option>
                      <option>Investigator</option>
                      <option>Analyst</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-base-muted mb-1">Department</label>
                    <input
                      type="text"
                      value={signupData.department}
                      onChange={(e) => setSignupData({...signupData, department: e.target.value})}
                      className="w-full bg-base-bg border border-base-border rounded px-3 py-2 text-sm text-base-text focus:outline-none focus:border-base-accent"
                      disabled={isLoading}
                    />
                  </div>
                </div>

                {error && (
                  <div className="bg-base-critical/10 border border-base-critical/50 text-base-critical text-sm rounded p-3 flex items-start space-x-2 mt-4">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="press w-full bg-base-accent text-base-on-accent hover:brightness-110 font-semibold py-3 px-4 rounded transition-colors flex justify-center items-center mt-6"
                >
                  {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'SUBMIT APPLICATION'}
                </button>
                <button
                  type="button"
                  onClick={() => { setStep('login'); setError(''); setSuccessMsg(''); }}
                  className="w-full text-sm font-semibold text-base-muted hover:text-base-text transition-colors mt-2"
                  disabled={isLoading}
                >
                  Return to Login
                </button>
              </form>
            )}
          </div>

          <div className="mt-8 text-center space-y-4">
            <div className="flex items-center justify-center space-x-2 text-base-muted">
              <Shield className="w-4 h-4" />
              <span className="text-sm font-semibold">Authorized Personnel Only</span>
            </div>
            <p className="text-xs text-base-muted/60">
              All access to investigation data, evidence, graph analysis, and reports is strictly logged and audited.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
