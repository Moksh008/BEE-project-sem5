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
  BarChart3,
  Mail,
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
        <PopCard color="bg-red-100" className="max-w-lg w-[100%] text-center space-y-5 p-8">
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

  // Calculate shown vs total for subtext
  const shownCount = filteredUsers.length;
  const totalCount = users.length;

  // NOTE: this page uses `w-[100%]` instead of `w-full` on purpose. styles.css defines a
  // legacy `.w-full { display: flex }` rule that overrides Tailwind and turns <main>/<table>
  // into horizontal flex rows (the "landscape" layout bug).
  return (
    <div className="min-h-screen bg-[#fdfbf7] flex flex-col">
      <GlobalStyles />
      <ChartPatterns />

      {/* Left Sidebar Panel */}
      <aside className="fixed left-0 top-0 bottom-0 w-64 bg-[#7c8ce3] border-r-[3px] border-black hidden sm:flex sm:flex-col sm:items-center py-8 px-4 z-20">
        <div className="w-14 h-14 bg-white border-[3px] border-black rounded-full flex items-center justify-center mb-4 shadow-[3px_3px_0px_#000]">
          <Users className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-black text-center mb-2">Admin Panel</h2>
        <p className="font-sketch text-sm font-bold text-black/80 text-center mb-8">
          User &amp; Role Management
        </p>
        <nav className="w-[100%] flex flex-col gap-3">
          <SketchButton variant="outline" icon={ArrowLeft} onClick={() => navigate('/dashboard')} className="w-[100%] py-2">
            Dashboard
          </SketchButton>
        </nav>
      </aside>

      <div className="sm:ml-64 flex flex-col flex-1 min-w-0">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-4 px-6 py-4 bg-[#fdfbf7]/95 backdrop-blur-sm border-b-[3px] border-black">
          <div className="flex items-center gap-4">
            <div className="sm:hidden">
              <SketchButton variant="outline" icon={ArrowLeft} onClick={() => navigate('/dashboard')} className="py-2 text-sm">
                Dashboard
              </SketchButton>
            </div>
            <div>
              <span className="font-sketch text-xs font-bold text-amber-700 uppercase tracking-widest flex items-center gap-1">
                <ShieldCheck size={14} /> Admin Panel • Manage Users
              </span>
              <h1 className="text-2xl font-black tracking-tight">Registered Users</h1>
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

        <main className="flex-1 max-w-7xl w-[100%] mx-auto p-4 sm:p-6 space-y-8">
          {/* Summary Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <PopCard color="bg-[#a5b4fc]" className="flex items-center gap-4 p-5">
              <div className="flex-1">
                <p className="font-sketch text-lg font-bold">Total Registered Users</p>
                <h2 className="text-4xl font-black mt-1">{summary.total}</h2>
              </div>
              <div className="w-12 h-12 bg-white border-[3px] border-black rounded-full flex items-center justify-center shadow-[3px_3px_0px_#000]">
                <Users className="w-6 h-6" />
              </div>
            </PopCard>
            <PopCard color="bg-[#fde047]" className="flex items-center gap-4 p-5">
              <div className="flex-1">
                <p className="font-sketch text-lg font-bold">Administrators</p>
                <h2 className="text-4xl font-black mt-1">{summary.admins}</h2>
              </div>
              <div className="w-12 h-12 bg-white border-[3px] border-black rounded-full flex items-center justify-center shadow-[3px_3px_0px_#000]">
                <ShieldCheck className="w-6 h-6" />
              </div>
            </PopCard>
            <PopCard color="bg-[#86efac]" className="flex items-center gap-4 p-5">
              <div className="flex-1">
                <p className="font-sketch text-lg font-bold">Students</p>
                <h2 className="text-4xl font-black mt-1">{summary.students}</h2>
              </div>
              <div className="w-12 h-12 bg-white border-[3px] border-black rounded-full flex items-center justify-center shadow-[3px_3px_0px_#000]">
                <Users className="w-6 h-6" />
              </div>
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
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-xl font-black flex items-center gap-2">
                    <UserPlus size={20} /> Add New User
                  </h2>
                  <p className="font-sketch text-sm text-black/70 mt-1">Create a new account with a role and initial password.</p>
                </div>
                <button type="button" onClick={() => setShowAddForm(false)} aria-label="Close add form" className="p-1 hover:bg-black/10 rounded">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleAddUser} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-black uppercase tracking-wider text-black/70">Full Name</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Full Name"
                    className="w-[100%] px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-black uppercase tracking-wider text-black/70">Email Address</label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Email Address"
                    className="w-[100%] px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-black uppercase tracking-wider text-black/70">Initial Password</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-[100%] px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-black uppercase tracking-wider text-black/70">Role</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="w-[100%] px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="student">Student</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div className="md:col-span-2 flex justify-end gap-3 pt-2">
                  <SketchButton variant="outline" onClick={() => setShowAddForm(false)}>
                    Cancel
                  </SketchButton>
                  <SketchButton type="submit" variant="primary" disabled={isSaving} className="bg-green-400 text-black hover:bg-green-500">
                    {isSaving ? 'Creating...' : 'Create User'}
                  </SketchButton>
                </div>
              </form>
            </PopCard>
          )}

          {/* Edit User Form */}
          {editingUser && (
            <PopCard color="bg-blue-100" className="p-6">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-xl font-black flex items-center gap-2">
                    <Pencil size={20} /> Update User
                  </h2>
                  <p className="font-sketch text-sm text-black/70 mt-1">Editing {editingUser.displayName} ({editingUser.email})</p>
                </div>
                <button type="button" onClick={() => setEditingUser(null)} aria-label="Close edit form" className="p-1 hover:bg-black/10 rounded">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleUpdateUser} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-black uppercase tracking-wider text-black/70">Full Name</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Full Name"
                    className="w-[100%] px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-black uppercase tracking-wider text-black/70">Email Address</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="Email Address"
                    className="w-[100%] px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-black uppercase tracking-wider text-black/70">Role</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-[100%] px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                  >
                    <option value="student">Student</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-black uppercase tracking-wider text-black/70">New Password (optional)</label>
                  <input
                    type="password"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Leave blank to keep current"
                    className="w-[100%] px-4 py-3 bg-white border-[2.5px] border-black font-bold shape-wobble-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>
                <div className="md:col-span-2 flex justify-end gap-3 pt-2">
                  <SketchButton variant="outline" onClick={() => setEditingUser(null)}>
                    Cancel
                  </SketchButton>
                  <SketchButton type="submit" variant="primary" disabled={isSaving} className="bg-blue-400 text-black hover:bg-blue-500">
                    {isSaving ? 'Saving...' : 'Save Changes'}
                  </SketchButton>
                </div>
              </form>
            </PopCard>
          )}

          {/* User List Table */}
          <section className="bg-white border-[3px] border-black rounded-2xl shadow-[4px_4px_0px_#000] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black flex items-center gap-2 whitespace-nowrap">
                  <BarChart3 size={24} className="shrink-0" /> Registered Users
                </h2>
                <p className="font-sketch text-sm text-black/60 mt-1">
                  {shownCount} of {totalCount} users shown
                </p>
              </div>
              <div className="relative w-[100%] sm:w-80 shrink-0">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/60" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, email, role..."
                  className="w-[100%] pl-9 pr-4 py-2.5 bg-[#fdfbf7] border-[2.5px] border-black font-bold text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            </div>

            {isLoading ? (
              <div className="py-12 text-center">
                <div className="inline-block w-8 h-8 border-[3px] border-black border-t-transparent rounded-full animate-spin mb-3" />
                <p className="font-sketch text-lg text-zinc-600">Loading users from database...</p>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-12 text-center">
                <Users className="w-12 h-12 mx-auto text-zinc-400 mb-3" />
                <p className="font-sketch text-lg text-zinc-600">No matching users found.</p>
              </div>
            ) : (
              <div className="w-[100%] overflow-x-auto rounded-xl border-[3px] border-black bg-white">
                <table className="w-[100%] min-w-[720px] text-left border-collapse">
                  <thead className="bg-black text-white text-xs uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4 font-black whitespace-nowrap">Name</th>
                      <th className="py-3.5 px-4 font-black whitespace-nowrap">Email</th>
                      <th className="py-3.5 px-4 font-black whitespace-nowrap">Role</th>
                      <th className="py-3.5 px-4 font-black text-center whitespace-nowrap">Quizzes</th>
                      <th className="py-3.5 px-4 font-black text-center whitespace-nowrap">Avg %</th>
                      <th className="py-3.5 px-4 font-black text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y-2 divide-black/10">
                    {filteredUsers.map((u, index) => {
                      const isSelf = u.firebaseUid === user?.uid;
                      const roleBadgeClass =
                        u.role === 'admin'
                          ? 'inline-block px-2.5 py-0.5 text-xs font-black border-[2px] border-black rounded-md uppercase bg-yellow-300'
                          : 'inline-block px-2.5 py-0.5 text-xs font-black border-[2px] border-black rounded-md uppercase bg-blue-200';
                      const editButtonClass =
                        'p-2 bg-yellow-200 border-[2px] border-black rounded-lg hover:bg-yellow-300 transition-colors';
                      const deleteButtonClass =
                        'p-2 bg-red-200 border-[2px] border-black rounded-lg hover:bg-red-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors';

                      return (
                        <tr
                          key={u._id}
                          className={`hover:bg-yellow-50/70 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-zinc-50'}`}
                        >
                          <td className="py-3.5 px-4 font-black">
                            <div className="flex items-center gap-2.5 min-w-[160px]">
                              <div className="w-8 h-8 shrink-0 bg-amber-200 border-[2px] border-black rounded-full flex items-center justify-center text-xs font-black">
                                {u.displayName.charAt(0).toUpperCase()}
                              </div>
                              <span className="truncate max-w-[180px]">{u.displayName}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-medium text-sm">
                            <div className="flex items-center gap-1.5">
                              <Mail size={14} className="shrink-0 text-black/50" />
                              <span className="truncate max-w-[230px]" title={u.email}>{u.email}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className={roleBadgeClass}>
                              {u.role || 'student'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-bold text-center whitespace-nowrap">{u.quizzesTaken ?? 0}</td>
                          <td className="py-3.5 px-4 font-bold text-center whitespace-nowrap">{u.averagePercentage ?? 0}%</td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => startEdit(u)}
                                className={editButtonClass}
                                title="Edit user"
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => void handleDeleteUser(u)}
                                className={deleteButtonClass}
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
          </section>
        </main>
      </div>
    </div>
  );
}
