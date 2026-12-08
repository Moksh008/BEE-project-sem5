import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Pencil,
  Trash2,
  Users,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { useAuth, UserRole } from '../context/AuthContext';
import { apiUrl } from '../lib/api';
import { GlobalStyles, ChartPatterns, PopCard, SketchButton } from '../components/ui/PaperPop';

interface ManagedUser {
  _id: string;
  firebaseUid: string;
  email: string;
  displayName: string;
  role: UserRole;
  authProvider?: string;
  quizzesTaken: number;
  totalScore: number;
  averagePercentage: number;
  createdAt?: string;
}

export default function AdminPage(): React.ReactElement {
  const navigate = useNavigate();
  const { user, getAuthHeaders, logout } = useAuth();

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [summary, setSummary] = useState({ total: 0, admins: 0, students: 0 });
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Add User state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('student');
  const [isSaving, setIsSaving] = useState(false);

  // Edit User state
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('student');
  const [editPassword, setEditPassword] = useState('');

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/admin/users'), { headers });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load users.');
      }
      setUsers(Array.isArray(data.users) ? data.users : []);
      if (data.summary) setSummary(data.summary);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to fetch user list.');
    } finally {
      setIsLoading(false);
    }
  }, [getAuthHeaders, logout]);

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadUsers();
    } else {
      setIsLoading(false);
    }
  }, [user?.role, loadUsers]);

  async function handleAddUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setErrorMsg('');
    setStatusMsg('');
    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/admin/users'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          displayName: newName.trim(),
          email: newEmail.trim().toLowerCase(),
          password: newPassword,
          role: newRole,
        }),
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to create user.');

      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('student');
      setShowAddForm(false);
      setStatusMsg('User created successfully.');
      await loadUsers();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to add user.');
    } finally {
      setIsSaving(false);
    }
  }

  function startEdit(target: ManagedUser) {
    setEditingUser(target);
    setEditName(target.displayName);
    setEditEmail(target.email);
    setEditRole(target.role || 'student');
    setEditPassword('');
    setErrorMsg('');
    setStatusMsg('');
  }

  async function handleUpdateUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingUser || isSaving) return;
    setErrorMsg('');
    setStatusMsg('');
    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const payload: Record<string, unknown> = {
        displayName: editName.trim(),
        email: editEmail.trim().toLowerCase(),
        role: editRole,
      };
      if (editPassword.trim().length > 0) {
        payload.password = editPassword;
      }

      const res = await fetch(apiUrl(`/api/admin/users/${editingUser._id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update user.');

      setEditingUser(null);
      setStatusMsg('User updated successfully.');
      await loadUsers();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update user.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteUser(target: ManagedUser) {
    if (!window.confirm(`Delete user "${target.displayName}" (${target.email})?`)) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl(`/api/admin/users/${target._id}`), {
        method: 'DELETE',
        headers,
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete user.');

      setStatusMsg('User deleted successfully.');
      await loadUsers();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete user.');
    }
  }

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.role || 'student').toLowerCase().includes(q)
    );
  });

  if (user?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-[#fdfbf7] flex flex-col items-center justify-center p-6">
        <GlobalStyles />
        <PopCard color="bg-red-100" className="max-w-lg w-full text-center space-y-5 p-8">
          <div className="w-16 h-16 mx-auto bg-white border-[3px] border-black rounded-full flex items-center justify-center shadow-[3px_3px_0px_#000]">
            <ShieldAlert className="w-8 h-8 text-red-600" />
          </div>
          <h1 className="text-3xl font-black">Admin Access Required</h1>
          <p className="font-sketch text-lg text-black/80">
            This Admin Panel is restricted to administrator accounts. Please sign in with an admin account to manage users.
          </p>
          <SketchButton variant="primary" icon={ArrowLeft} onClick={() => navigate('/dashboard')} className="mx-auto">
            Back to Dashboard
          </SketchButton>
        </PopCard>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdfbf7] flex flex-col">
      <GlobalStyles />
      <ChartPatterns />

      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-4 px-6 py-4 bg-[#fdfbf7]/90 backdrop-blur-sm border-b-[3px] border-black">
        <div className="flex items-center gap-4">
          <SketchButton variant="outline" icon={ArrowLeft} onClick={() => navigate('/dashboard')} className="py-2 text-sm">
            Dashboard
          </SketchButton>
          <div>
            <span className="font-sketch text-xs font-bold text-amber-700 uppercase tracking-widest flex items-center gap-1">
              <ShieldCheck size={14} /> Admin Panel • Manage Users
            </span>
            <h1 className="text-2xl font-black tracking-tight">User Directory & CRUD</h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <SketchButton
            variant="primary"
            icon={UserPlus}
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setEditingUser(null);
            }}
            className="text-sm py-2 bg-green-400 text-black hover:bg-green-50"
          >
            Add User
          </SketchButton>
          <SketchButton variant="outline" icon={LogOut} onClick={logout} className="text-sm py-2">
            Logout
          </SketchButton>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-8">
        {/* Summary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <PopCard color="bg-[#a5b4fc]" className="flex items-center justify-between">
            <div>
              <p className="font-sketch text-lg font-bold">Total Registered Users</p>
              <h2 className="text-4xl font-black">{summary.total}</h2>
            </div>
            <Users className="w-8 h-8" />
          </PopCard>
          <PopCard color="bg-[#fde047]" className="flex items-center justify-between">
            <div>
              <p className="font-sketch text-lg font-bold">Administrators</p>
              <h2 className="text-4xl font-black">{summary.admins}</h2>
            </div>
            <ShieldCheck className="w-8 h-8" />
          </PopCard>
          <PopCard color="bg-[#86efac]" className="flex items-center justify-between">
            <div>
              <p className="font-sketch text-lg font-bold">Students</p>
              <h2 className="text-4xl font-black">{summary.students}</h2>
            </div>
            <Users className="w-8 h-8" />
          </PopCard>
        </div>

        {errorMsg && (
          <div className="p-4 bg-red-100 border-[3px] border-black shape-wobble-sm flex items-center gap-3 font-bold text-red-900 shadow-[3px_3px_0px_#000]">
            <AlertCircle size={18} />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div className="p-4 bg-green-100 border-[3px] border-black shape-wobble-sm flex items-center gap-3 font-bold text-green-900 shadow-[3px_3px_0px_#000]">
            <CheckCircle2 size={18} />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Add User Form */}
        {showAddForm && (
          <PopCard color="bg-yellow-100" className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black">Add New User</h2>
              <button type="button" onClick={() => setShowAddForm(false)} aria-label="Close add form">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddUser} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full Name"
                className="px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm"
                required
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email Address"
                className="px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm"
                required
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Initial Password (min 6 chars)"
                className="px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm"
                required
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm"
              >
                <option value="student">Student</option>
                <option value="admin">Admin</option>
              </select>
              <div className="md:col-span-2 flex justify-end gap-3">
                <SketchButton variant="outline" onClick={() => setShowAddForm(false)}>
                  Cancel
                </SketchButton>
                <SketchButton type="submit" variant="primary" disabled={isSaving}>
                  {isSaving ? 'Creating...' : 'Create User'}
                </SketchButton>
              </div>
            </form>
          </PopCard>
        )}

        {/* Edit User Form */}
        {editingUser && (
          <PopCard color="bg-blue-100" className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black">Update User: {editingUser.displayName}</h2>
              <button type="button" onClick={() => setEditingUser(null)} aria-label="Close edit form">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateUser} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Full Name"
                className="px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm"
                required
              />
              <input
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="Email Address"
                className="px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm"
                required
              />
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as UserRole)}
                className="px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm"
              >
                <option value="student">Student</option>
                <option value="admin">Admin</option>
              </select>
              <input
                type="password"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="New Password (leave blank to keep current)"
                className="px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm"
              />
              <div className="md:col-span-2 flex justify-end gap-3">
                <SketchButton variant="outline" onClick={() => setEditingUser(null)}>
                  Cancel
                </SketchButton>
                <SketchButton type="submit" variant="primary" disabled={isSaving}>
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </SketchButton>
              </div>
            </form>
          </PopCard>
        )}

        {/* User List Table */}
        <PopCard color="bg-white" className="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="text-2xl font-black">Registered Users</h2>
            <div className="relative w-full sm:w-72">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/60" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email, role..."
                className="w-full pl-9 pr-4 py-2 bg-[#fdfbf7] border-[2.5px] border-black font-bold text-sm shape-wobble-sm"
              />
            </div>
          </div>

          {isLoading ? (
            <p className="font-sketch text-lg text-zinc-600 py-8 text-center">Loading users from MongoDB...</p>
          ) : filteredUsers.length === 0 ? (
            <p className="font-sketch text-lg text-zinc-600 py-8 text-center">No matching users found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b-[3px] border-black text-xs uppercase tracking-wider">
                    <th className="py-3 px-3 font-black">Name</th>
                    <th className="py-3 px-3 font-black">Email</th>
                    <th className="py-3 px-3 font-black">Role</th>
                    <th className="py-3 px-3 font-black">Quizzes</th>
                    <th className="py-3 px-3 font-black">Avg %</th>
                    <th className="py-3 px-3 font-black text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const isSelf = u.firebaseUid === user?.uid;
                    return (
                      <tr key={u._id} className="border-b-2 border-black/10 hover:bg-yellow-50/60">
                        <td className="py-3 px-3 font-black">{u.displayName}</td>
                        <td className="py-3 px-3 font-medium text-sm">{u.email}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block px-2.5 py-0.5 text-xs font-black border-[2px] border-black shape-wobble-sm uppercase ${
                              u.role === 'admin' ? 'bg-yellow-300' : 'bg-blue-200'
                            }`}
                          >
                            {u.role || 'student'}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-bold">{u.quizzesTaken ?? 0}</td>
                        <td className="py-3 px-3 font-bold">{u.averagePercentage ?? 0}%</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(u)}
                              className="p-2 bg-yellow-200 border-[2px] border-black rounded-lg hover:bg-yellow-300"
                              title="Edit user"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => void handleDeleteUser(u)}
                              className="p-2 bg-red-200 border-[2px] border-black rounded-lg hover:bg-red-300 disabled:opacity-40 disabled:cursor-not-allowed"
                              title={isSelf ? 'Cannot delete active admin' : 'Delete user'}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </PopCard>
      </main>
    </div>
  );
}
