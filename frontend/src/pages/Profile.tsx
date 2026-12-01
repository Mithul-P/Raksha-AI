import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE } from '../lib/api';
import { 
  User, Shield, ShieldCheck, Mail, Phone, MapPin, Briefcase, 
  Clock, Key, Activity, Edit, Check, X, Camera, Lock, Eye, EyeOff
} from 'lucide-react';

export default function Profile() {
  const { user, getToken } = useAuth();
  const [profileData, setProfileData] = useState<any>(null);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });
  
  // Change Password State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwords, setPasswords] = useState({ current: '', new: '', confirm: '' });
  const [showPass, setShowPass] = useState({ current: false, new: false, confirm: false });

  // MFA State
  const [showMfaModal, setShowMfaModal] = useState(false);
  const [mfaPassword, setMfaPassword] = useState('');
  const [mfaAction, setMfaAction] = useState<'enable' | 'disable'>('enable');

  useEffect(() => {
    fetchProfile();
    fetchActivity();
  }, []);

  const fetchProfile = async () => {
    try {
      const res = await fetch(API_BASE + '/api/profile', {
        headers: { 'Authorization': `Bearer ${getToken()}` }
      });
      if (res.ok) {
        const data = await res.json();
        setProfileData(data);
        setEditForm(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchActivity = async () => {
    try {
      const res = await fetch(API_BASE + '/api/profile/activity', {
        headers: { 'Authorization': `Bearer ${getToken()}` }
      });
      if (res.ok) {
        const data = await res.json();
        setActivityLogs(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    
    const file = e.target.files[0];
    const formData = new FormData();
    formData.append('photo', file);

    try {
      const res = await fetch(API_BASE + '/api/profile/photo', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${getToken()}` },
        body: formData
      });
      if (res.ok) {
        const updatedData = await res.json();
        setProfileData(updatedData);
        setMessage({ type: 'success', text: 'Profile photo updated successfully.' });
        fetchActivity();
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to upload photo.' });
    }
  };

  const handleEditChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setEditForm(prev => ({ ...prev, [name]: value }));
  };

  const handleSaveClick = () => {
    setShowConfirmModal(true);
  };

  const confirmUpdate = async () => {
    setShowConfirmModal(false);
    setMessage({ type: '', text: '' });
    
    try {
      const res = await fetch(API_BASE + '/api/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${getToken()}`
        },
        body: JSON.stringify(editForm)
      });
      
      if (res.ok) {
        const updatedData = await res.json();
        setProfileData(updatedData);
        setIsEditing(false);
        setMessage({ type: 'success', text: 'Profile updated successfully. Your changes have been recorded in the audit log.' });
        fetchActivity();
      } else {
        setMessage({ type: 'error', text: 'Unable to update profile. Please try again.' });
      }
    } catch (e) {
      setMessage({ type: 'error', text: 'Unable to update profile. Please try again.' });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    
    if (passwords.new !== passwords.confirm) {
      setMessage({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    
    if (passwords.new.length < 8) {
      setMessage({ type: 'error', text: 'Password must be at least 8 characters.' });
      return;
    }

    try {
      const res = await fetch(API_BASE + '/api/profile/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${getToken()}`
        },
        body: JSON.stringify({
          currentPassword: passwords.current,
          newPassword: passwords.new
        })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        setShowPasswordModal(false);
        setPasswords({ current: '', new: '', confirm: '' });
        setMessage({ type: 'success', text: 'Password changed successfully.' });
        fetchActivity();
      } else {
        setMessage({ type: 'error', text: data.detail || data.error || 'Failed to change password.' });
      }
    } catch (e) {
      setMessage({ type: 'error', text: 'An error occurred. Please try again.' });
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    
    try {
      const res = await fetch(API_BASE + '/api/profile/mfa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${getToken()}`
        },
        body: JSON.stringify({
          action: mfaAction,
          password: mfaPassword
        })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        setShowMfaModal(false);
        setMfaPassword('');
        setProfileData(data.profile);
        setMessage({ type: 'success', text: `MFA has been successfully ${mfaAction}d.` });
        fetchActivity();
      } else {
        setMessage({ type: 'error', text: data.detail || data.error || `Failed to ${mfaAction} MFA.` });
      }
    } catch (e) {
      setMessage({ type: 'error', text: 'An error occurred. Please try again.' });
    }
  };

  if (isLoading) {
    return <div className="h-full flex items-center justify-center text-base-muted">Loading profile data...</div>;
  }

  if (!profileData) {
    return <div className="h-full flex items-center justify-center text-base-critical">Failed to load profile.</div>;
  }

  // Determine what changed for the confirmation modal
  const changedFields = Object.keys(editForm).filter(k => editForm[k] !== profileData[k]);

  return (
    <div className="h-full overflow-y-auto pb-12">
      <div className="flex items-center justify-between border-b border-base-border pb-4 mb-6">
        <div>
          <h2 className="text-xl font-semibold text-base-text">MY PROFILE</h2>
          <p className="text-sm font-semibold text-base-muted uppercase mt-1">Investigator Personnel Profile</p>
        </div>
      </div>

      {message.text && (
        <div className={`p-4 mb-6 rounded-md border ${message.type === 'success' ? 'bg-base-success/10 border-base-success/50 text-base-success' : 'bg-base-critical/10 border-base-critical/50 text-base-critical'}`}>
          <p className="text-sm font-medium">{message.text}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT COLUMN: Identity Card & Status */}
        <div className="space-y-6">
          
          {/* Identity Card */}
          <div className="bg-base-card border border-base-border rounded overflow-hidden flex flex-col items-center p-6 text-center shadow-lg relative">
            <div className="absolute top-0 left-0 w-full h-1 bg-base-accent opacity-50"></div>
            <div className="absolute top-4 left-4">
              <Shield className="w-6 h-6 text-base-accent" />
            </div>
            
            <div className="w-24 h-24 bg-base-elevated border-2 border-base-border rounded-full flex items-center justify-center mb-4 relative overflow-hidden group">
              {profileData.profile_photo ? (
                <img src={profileData.profile_photo} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <User className="w-10 h-10 text-base-muted" />
              )}
              {isEditing && (
                <div 
                  className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera className="w-6 h-6 text-white" />
                  <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handlePhotoUpload} />
                </div>
              )}
            </div>
            
            <h3 className="text-lg font-bold text-base-text mb-1">{profileData.full_name}</h3>
            <p className="text-sm text-base-accent font-semibold mb-4">{profileData.rank}</p>
            
            <div className="w-full text-left space-y-3 pt-4 border-t border-base-border text-sm">
              <div>
                <p className="text-xs text-base-muted font-semibold uppercase">Investigator ID</p>
                <p className="font-mono text-base-text">{profileData.investigator_id}</p>
              </div>
              <div>
                <p className="text-xs text-base-muted font-semibold uppercase">Unit</p>
                <p className="text-base-text">{profileData.unit}</p>
              </div>
              <div>
                <p className="text-xs text-base-muted font-semibold uppercase">Posting</p>
                <p className="text-base-text">{profileData.city}</p>
              </div>
              <div>
                <p className="text-xs text-base-muted font-semibold uppercase">Status</p>
                <div className="flex items-center space-x-2 mt-1">
                  <span className={`w-2 h-2 rounded-full ${profileData.is_active ? 'bg-base-success' : 'bg-base-critical'}`}></span>
                  <span className="text-base-text font-medium">{profileData.is_active ? 'Active' : 'Inactive'}</span>
                </div>
              </div>
            </div>
            
            <div className="mt-6 w-full text-center">
              <span className="text-xs text-base-muted font-mono uppercase border border-base-border px-2 py-1 rounded bg-base-bg">Prototype Personnel Profile</span>
            </div>
          </div>

          {/* Account Security Summary */}
          <div className="bg-base-card border border-base-border rounded p-5">
            <h3 className="text-sm font-bold text-base-text mb-4 uppercase tracking-wider flex items-center">
              <Lock className="w-4 h-4 mr-2 text-base-muted" /> Account Security
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-base-muted">Password</span>
                <span className="text-base-success font-semibold flex items-center"><Check className="w-3 h-3 mr-1" /> Protected</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-base-muted">MFA</span>
                <span className={`font-semibold flex items-center ${profileData.mfa_enabled ? 'text-base-success' : 'text-base-warning'}`}>
                  {profileData.mfa_enabled ? <><Check className="w-3 h-3 mr-1" /> Enabled</> : 'Disabled'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-base-muted">Last Login</span>
                <span className="text-base-text font-mono text-xs">{new Date(profileData.last_login || Date.now()).toLocaleString()}</span>
              </div>
            </div>
            
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button 
                onClick={() => setShowPasswordModal(true)}
                className="px-3 py-2 bg-base-elevated hover:bg-base-border text-base-text text-xs font-semibold rounded transition-colors"
              >
                Change Password
              </button>
              <button 
                onClick={() => { setMfaAction(profileData.mfa_enabled ? 'disable' : 'enable'); setShowMfaModal(true); }}
                className="px-3 py-2 bg-base-elevated hover:bg-base-border text-base-text text-xs font-semibold rounded transition-colors"
              >
                MFA Settings
              </button>
            </div>
          </div>

          {/* System Access & Permissions */}
          <div className="bg-base-card border border-base-border rounded p-5">
            <h3 className="text-sm font-bold text-base-text mb-4 uppercase tracking-wider flex items-center">
              <ShieldCheck className="w-4 h-4 mr-2 text-base-muted" /> System Access
            </h3>
            
            <div className="mb-4 pb-4 border-b border-base-border">
              <div className="flex justify-between items-center text-sm">
                <span className="text-base-muted">Role</span>
                <span className="text-base-accent font-semibold">{profileData.role}</span>
              </div>
            </div>

            <p className="text-xs font-semibold text-base-muted mb-3 uppercase">Permissions</p>
            <ul className="space-y-2 text-sm text-base-text">
              <li className="flex items-center"><Check className="w-4 h-4 text-base-success mr-2" /> View Assigned Cases</li>
              <li className="flex items-center"><Check className="w-4 h-4 text-base-success mr-2" /> Upload Evidence</li>
              <li className="flex items-center"><Check className="w-4 h-4 text-base-success mr-2" /> Analyze Networks</li>
              <li className="flex items-center"><Check className="w-4 h-4 text-base-success mr-2" /> View Entities</li>
              <li className="flex items-center"><Check className="w-4 h-4 text-base-success mr-2" /> Run Graph Analysis</li>
              <li className="flex items-center"><Check className="w-4 h-4 text-base-success mr-2" /> Use Investigation Copilot</li>
              <li className="flex items-center"><Check className="w-4 h-4 text-base-success mr-2" /> Generate Reports</li>
            </ul>
          </div>
          
        </div>

        {/* RIGHT COLUMN: Details & Editing */}
        <div className="lg:col-span-2 space-y-6">
          
          <div className="bg-base-card border border-base-border rounded overflow-hidden">
            <div className="p-4 border-b border-base-border bg-base-elevated flex justify-between items-center">
              <h3 className="text-sm font-bold text-base-text uppercase tracking-wider">Personnel Details</h3>
              {!isEditing ? (
                <button 
                  onClick={() => setIsEditing(true)}
                  className="flex items-center space-x-1 px-3 py-1.5 bg-base-bg hover:bg-base-border border border-base-border rounded text-xs font-semibold text-base-text transition-colors"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Edit Profile</span>
                </button>
              ) : (
                <div className="flex space-x-2">
                  <button 
                    onClick={() => { setIsEditing(false); setEditForm(profileData); }}
                    className="px-3 py-1.5 hover:bg-base-border rounded text-xs font-semibold text-base-muted transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleSaveClick}
                    className="flex items-center space-x-1 px-3 py-1.5 press bg-base-accent hover:brightness-110 text-base-on-accent rounded text-xs font-bold transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Changes</span>
                  </button>
                </div>
              )}
            </div>

            <div className="p-6 space-y-8">
              {/* Personal Information */}
              <div>
                <h4 className="text-xs font-semibold text-base-muted uppercase mb-4 border-b border-base-border pb-2">Personal Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-base-muted mb-1">Full Name</label>
                    {isEditing ? (
                      <input name="full_name" value={editForm.full_name || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.full_name}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-base-muted mb-1">Display Name</label>
                    {isEditing ? (
                      <input name="display_name" value={editForm.display_name || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.display_name}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Police Service Details */}
              <div>
                <h4 className="text-xs font-semibold text-base-muted uppercase mb-4 border-b border-base-border pb-2">Police Service Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-base-muted mb-1">Investigator ID (Read-only)</label>
                    <p className="text-sm text-base-muted font-mono bg-base-bg p-2 rounded border border-base-border/50">{profileData.investigator_id}</p>
                  </div>
                  <div>
                    <label className="block text-xs text-base-muted mb-1">Service Number (Read-only)</label>
                    <p className="text-sm text-base-muted font-mono bg-base-bg p-2 rounded border border-base-border/50">{profileData.service_number}</p>
                  </div>
                  <div>
                    <label className="block text-xs text-base-muted mb-1">Rank</label>
                    {isEditing ? (
                      <select name="rank" value={editForm.rank || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent">
                        <option>Constable</option>
                        <option>Sub-Inspector</option>
                        <option>Inspector</option>
                        <option>Deputy Superintendent</option>
                        <option>Superintendent</option>
                      </select>
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.rank}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-base-muted mb-1">Department</label>
                    {isEditing ? (
                      <input name="department" value={editForm.department || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.department}</p>
                    )}
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs text-base-muted mb-1">Date of Joining (Read-only)</label>
                    <p className="text-sm text-base-muted bg-base-bg p-2 rounded border border-base-border/50">{profileData.date_of_joining}</p>
                  </div>
                </div>
              </div>

              {/* Current Posting */}
              <div>
                <h4 className="text-xs font-semibold text-base-muted uppercase mb-4 border-b border-base-border pb-2">Current Posting</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs text-base-muted mb-1">Unit / Branch</label>
                    {isEditing ? (
                      <input name="unit" value={editForm.unit || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.unit}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-base-muted mb-1">State</label>
                    {isEditing ? (
                      <input name="state" value={editForm.state || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.state}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-base-muted mb-1">City</label>
                    {isEditing ? (
                      <input name="city" value={editForm.city || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.city}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-base-muted mb-1">Police Station</label>
                    {isEditing ? (
                      <input name="police_station" value={editForm.police_station || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.police_station}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Official Contact */}
              <div>
                <h4 className="text-xs font-semibold text-base-muted uppercase mb-4 border-b border-base-border pb-2">Official Contact</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-base-muted mb-1 flex items-center"><Mail className="w-3 h-3 mr-1" /> Official Email</label>
                    {isEditing ? (
                      <input name="official_email" type="email" value={editForm.official_email || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.official_email}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-base-muted mb-1 flex items-center"><Phone className="w-3 h-3 mr-1" /> Official Phone</label>
                    {isEditing ? (
                      <input name="official_phone" value={editForm.official_phone || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.official_phone}</p>
                    )}
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs text-base-muted mb-1 flex items-center"><MapPin className="w-3 h-3 mr-1" /> Office Address</label>
                    {isEditing ? (
                      <input name="office_address" value={editForm.office_address || ''} onChange={handleEditChange} className="w-full bg-base-bg border border-base-border rounded p-2 text-sm text-base-text focus:outline-none focus:border-base-accent" />
                    ) : (
                      <p className="text-sm text-base-text font-medium">{profileData.office_address}</p>
                    )}
                  </div>
                </div>
              </div>
              
            </div>
          </div>

          {/* Assigned Cases */}
          <div className="bg-base-card border border-base-border rounded p-5">
            <h3 className="text-sm font-bold text-base-text mb-4 uppercase tracking-wider flex items-center">
              <Briefcase className="w-4 h-4 mr-2 text-base-muted" /> Assigned Cases
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {['CASE-2026-001', 'CASE-2026-042', 'CASE-2026-108'].map((caseId, i) => (
                <div key={i} className="bg-base-bg border border-base-border rounded p-3 flex justify-between items-center">
                  <span className="text-sm font-mono text-base-text">{caseId}</span>
                  <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-sm bg-base-success/10 text-base-success border border-base-success/20">Open</span>
                </div>
              ))}
            </div>
          </div>

          {/* Profile Activity */}
          <div className="bg-base-card border border-base-border rounded p-5">
            <h3 className="text-sm font-bold text-base-text mb-4 uppercase tracking-wider flex items-center">
              <Activity className="w-4 h-4 mr-2 text-base-muted" /> Profile Activity
            </h3>
            <div className="space-y-4 max-h-64 overflow-y-auto pr-2">
              {activityLogs.length > 0 ? activityLogs.map((log, i) => (
                <div key={i} className="flex flex-col border-b border-base-border/50 pb-3 last:border-0 last:pb-0">
                  <div className="flex justify-between items-start">
                    <span className="text-sm font-semibold text-base-text">{log.event_type.replace(/_/g, ' ')}</span>
                    <span className="text-xs text-base-muted font-mono">{new Date(log.timestamp).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-base-muted mt-1">{log.details}</p>
                </div>
              )) : (
                <p className="text-sm text-base-muted">No recent activity found.</p>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-base-card border border-base-border rounded max-w-md w-full shadow-2xl">
            <div className="p-4 border-b border-base-border bg-base-elevated flex justify-between items-center">
              <h3 className="text-sm font-bold text-base-text uppercase">Confirm Profile Update</h3>
              <button onClick={() => setShowConfirmModal(false)} className="text-base-muted hover:text-base-text">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6">
              <p className="text-sm text-base-muted mb-4">You are about to update your investigator profile. The following fields will be modified:</p>
              <ul className="list-disc pl-5 text-sm text-base-text space-y-1 mb-6 font-mono">
                {changedFields.map(field => (
                  <li key={field}>{field.replace(/_/g, ' ')}</li>
                ))}
              </ul>
              <div className="flex space-x-3 justify-end">
                <button onClick={() => setShowConfirmModal(false)} className="px-4 py-2 bg-base-bg hover:bg-base-border border border-base-border rounded text-sm font-semibold text-base-text transition-colors">
                  Cancel
                </button>
                <button onClick={confirmUpdate} className="px-4 py-2 press bg-base-accent hover:brightness-110 text-base-on-accent rounded text-sm font-bold transition-colors">
                  Confirm Update
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-base-card border border-base-border rounded max-w-sm w-full shadow-2xl">
            <div className="p-4 border-b border-base-border bg-base-elevated flex justify-between items-center">
              <h3 className="text-sm font-bold text-base-text uppercase">Change Password</h3>
              <button onClick={() => { setShowPasswordModal(false); setMessage({type:'', text:''}); }} className="text-base-muted hover:text-base-text">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-6 space-y-4">
              <div>
                <label className="block text-xs text-base-muted mb-1">Current Password</label>
                <div className="relative">
                  <input 
                    type={showPass.current ? "text" : "password"} 
                    value={passwords.current} 
                    onChange={e => setPasswords({...passwords, current: e.target.value})}
                    className="w-full bg-base-bg border border-base-border rounded p-2 pr-10 text-sm text-base-text focus:outline-none focus:border-base-accent" 
                    required 
                  />
                  <button type="button" onClick={() => setShowPass({...showPass, current: !showPass.current})} className="absolute right-2 top-1/2 -translate-y-1/2 text-base-muted">
                    {showPass.current ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs text-base-muted mb-1">New Password</label>
                <div className="relative">
                  <input 
                    type={showPass.new ? "text" : "password"} 
                    value={passwords.new} 
                    onChange={e => setPasswords({...passwords, new: e.target.value})}
                    className="w-full bg-base-bg border border-base-border rounded p-2 pr-10 text-sm text-base-text focus:outline-none focus:border-base-accent" 
                    required 
                  />
                  <button type="button" onClick={() => setShowPass({...showPass, new: !showPass.new})} className="absolute right-2 top-1/2 -translate-y-1/2 text-base-muted">
                    {showPass.new ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs text-base-muted mb-1">Confirm New Password</label>
                <div className="relative">
                  <input 
                    type={showPass.confirm ? "text" : "password"} 
                    value={passwords.confirm} 
                    onChange={e => setPasswords({...passwords, confirm: e.target.value})}
                    className="w-full bg-base-bg border border-base-border rounded p-2 pr-10 text-sm text-base-text focus:outline-none focus:border-base-accent" 
                    required 
                  />
                  <button type="button" onClick={() => setShowPass({...showPass, confirm: !showPass.confirm})} className="absolute right-2 top-1/2 -translate-y-1/2 text-base-muted">
                    {showPass.confirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              
              <div className="pt-4 flex justify-end space-x-3">
                <button type="button" onClick={() => { setShowPasswordModal(false); setMessage({type:'', text:''}); }} className="px-4 py-2 bg-base-bg hover:bg-base-border border border-base-border rounded text-sm font-semibold text-base-text transition-colors">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 press bg-base-accent hover:brightness-110 text-base-on-accent rounded text-sm font-bold transition-colors">
                  Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MFA Modal */}
      {showMfaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-base-card border border-base-border rounded max-w-sm w-full shadow-2xl">
            <div className="p-4 border-b border-base-border bg-base-elevated flex justify-between items-center">
              <h3 className="text-sm font-bold text-base-text uppercase">
                {mfaAction === 'enable' ? 'Configure MFA' : 'Disable MFA'}
              </h3>
              <button onClick={() => { setShowMfaModal(false); setMessage({type:'', text:''}); }} className="text-base-muted hover:text-base-text">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleMfaSubmit} className="p-6 space-y-4">
              <p className="text-sm text-base-muted mb-4">
                {mfaAction === 'enable' 
                  ? 'Enable Multi-Factor Authentication to secure your account. Please enter your password to confirm.' 
                  : 'Are you sure you want to disable Multi-Factor Authentication? This is not recommended. Please enter your password to confirm.'}
              </p>
              
              <div>
                <label className="block text-xs text-base-muted mb-1">Current Password</label>
                <div className="relative">
                  <input 
                    type={showPass.current ? "text" : "password"} 
                    value={mfaPassword} 
                    onChange={e => setMfaPassword(e.target.value)}
                    className="w-full bg-base-bg border border-base-border rounded p-2 pr-10 text-sm text-base-text focus:outline-none focus:border-base-accent" 
                    required 
                  />
                  <button type="button" onClick={() => setShowPass({...showPass, current: !showPass.current})} className="absolute right-2 top-1/2 -translate-y-1/2 text-base-muted">
                    {showPass.current ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              
              <div className="pt-4 flex justify-end space-x-3">
                <button type="button" onClick={() => { setShowMfaModal(false); setMessage({type:'', text:''}); }} className="px-4 py-2 bg-base-bg hover:bg-base-border border border-base-border rounded text-sm font-semibold text-base-text transition-colors">
                  Cancel
                </button>
                <button type="submit" className={`px-4 py-2 rounded text-sm font-bold transition-colors ${mfaAction === 'enable' ? 'bg-base-success hover:bg-base-success/80 text-white' : 'bg-base-accent hover:brightness-110 text-base-on-accent'}`}>
                  {mfaAction === 'enable' ? 'Enable MFA' : 'Disable MFA'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
