import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  Search,
  CheckCircle2,
  Ban,
  UserCog,
  UserCheck,
  ShieldCheck,
  User,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../context/ToastContext.jsx';
import styles from './AdminUsers.module.css';

export default function AdminUsers() {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState(null);

  const fetchUsers = useCallback(async () => {
    try {
      const token = localStorage.getItem('adminAuthToken');
      const res = await axios.get('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
        params: { search },
      });
      setUsers(res.data.users || []);
    } catch (err) {
      console.error('Error fetching admin users:', err.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const executePendingAction = async () => {
    if (!pendingAction) return;
    const token = localStorage.getItem('adminAuthToken');

    try {
      if (pendingAction.kind === 'role') {
        const newRole = pendingAction.user.role === 'admin' ? 'user' : 'admin';
        await axios.patch(
          `/api/admin/users/${pendingAction.user._id}/role`,
          { role: newRole },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        toast.success('Role updated', `${pendingAction.user.name} is now ${newRole}.`);
      } else {
        const newStatus = !pendingAction.user.isActive;
        await axios.patch(
          `/api/admin/users/${pendingAction.user._id}/status`,
          { isActive: newStatus },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        toast.success(
          newStatus ? 'Account activated' : 'Account banned',
          `${pendingAction.user.email} has been ${newStatus ? 'restored' : 'suspended'}.`
        );
      }
      fetchUsers();
    } catch (err) {
      toast.error('Action failed', err.response?.data?.message || err.message);
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.searchBar}>
        <div className={styles.searchBox}>
          <span className={styles.searchIcon}>
            <Search size={15} />
          </span>
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search users by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search users"
          />
        </div>
        <div className={styles.countPill}>Total Accounts: {users.length}</div>
      </div>

      <div className={styles.tableCard}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '48px', color: 'var(--color-text-secondary)' }}>
            Loading user accounts...
          </div>
        ) : users.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px', color: 'var(--color-text-secondary)' }}>
            No matching user accounts found.
          </div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>User Profile</th>
                <th>Role</th>
                <th>Monitors Owned</th>
                <th>Status</th>
                <th>Joined</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>
                    <div className={styles.userCell}>
                      <div className={styles.avatar}>
                        {u.name ? u.name[0].toUpperCase() : 'U'}
                      </div>
                      <div>
                        <div style={{ fontWeight: 600 }}>{u.name}</div>
                        <div
                          style={{
                            fontSize: '0.75rem',
                            color: 'var(--color-text-secondary)',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {u.email}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span
                      className={`${styles.roleBadge} ${
                        u.role === 'admin' ? styles.roleAdmin : styles.roleUser
                      }`}
                    >
                      {u.role === 'admin' ? <ShieldCheck size={11} /> : <User size={11} />}
                      <span>{u.role}</span>
                    </span>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                    {u.monitorCount || 0} / {u.maxMonitors || 20}
                  </td>
                  <td>
                    {u.isActive ? (
                      <span className={styles.statusActive}>
                        <CheckCircle2 size={14} />
                        <span>Active</span>
                      </span>
                    ) : (
                      <span className={styles.statusBanned}>
                        <Ban size={14} />
                        <span>Banned</span>
                      </span>
                    )}
                  </td>
                  <td style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td>
                    <div className={styles.actionsRow}>
                      <button
                        type="button"
                        className={styles.btnAction}
                        onClick={() => setPendingAction({ kind: 'role', user: u })}
                      >
                        <UserCog size={13} />
                        <span>{u.role === 'admin' ? 'Demote' : 'Make Admin'}</span>
                      </button>
                      <button
                        type="button"
                        className={`${styles.btnAction} ${u.isActive ? styles.btnDanger : ''}`}
                        onClick={() => setPendingAction({ kind: 'status', user: u })}
                      >
                        {u.isActive ? <Ban size={13} /> : <UserCheck size={13} />}
                        <span>{u.isActive ? 'Ban' : 'Activate'}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={
          pendingAction?.kind === 'role'
            ? 'Update Account Role'
            : pendingAction?.user?.isActive
            ? 'Suspend User Account'
            : 'Activate User Account'
        }
        message={
          pendingAction?.kind === 'role'
            ? `Change ${pendingAction?.user?.name}'s role to ${
                pendingAction?.user?.role === 'admin' ? 'standard user' : 'administrator'
              }?`
            : pendingAction?.user?.isActive
            ? `Ban "${pendingAction?.user?.email}"? All monitors owned by this account will be paused.`
            : `Restore active access for "${pendingAction?.user?.email}"?`
        }
        confirmLabel="Confirm"
        variant={
          pendingAction?.kind === 'status' && pendingAction?.user?.isActive ? 'danger' : 'primary'
        }
        onConfirm={executePendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
