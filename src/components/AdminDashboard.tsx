import React, { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  AcademicDocument,
  PaymentOrder,
  PlanTier,
  PricingPlan,
  UserProfile,
} from '../types';
import {
  adminUpdateUserAccess,
  fetchAllDocumentsAdmin,
  fetchAllOrdersAdmin,
  fetchAllUsersAdmin,
  upsertPricingPlan,
} from '../lib/storage';

interface Props {
  plans: PricingPlan[];
  onPlansUpdated: (plans: PricingPlan[]) => void;
}

export const AdminDashboard: React.FC<Props> = ({ plans, onPlansUpdated }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [docs, setDocs] = useState<AcademicDocument[]>([]);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [editablePlans, setEditablePlans] = useState<PricingPlan[]>(plans);
  const [userSearch, setUserSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setEditablePlans(plans);
  }, [plans]);

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [u, d, o] = await Promise.all([
        fetchAllUsersAdmin(),
        fetchAllDocumentsAdmin(),
        fetchAllOrdersAdmin(),
      ]);
      setUsers(u);
      setDocs(d);
      setOrders(o);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const totalRevenue = orders
    .filter((o) => o.status === 'completed')
    .reduce((acc, o) => acc + Number(o.amountUsd || 0), 0);

  const totalTokens = users.reduce((acc, u) => acc + Number(u.tokensUsed || 0), 0);
  const activeUsers = users.filter((u) => u.status === 'active').length;

  const handleSavePlan = async (plan: PricingPlan) => {
    setSavingPlanId(plan.id);
    setNotice(null);
    try {
      await upsertPricingPlan(plan);
      onPlansUpdated(
        editablePlans.map((p) => (p.id === plan.id ? plan : p))
      );
      setNotice(`Updated pricing tier "${plan.name}".`);
    } finally {
      setSavingPlanId(null);
    }
  };

  const handleGrantUpgrade = async (user: UserProfile, tier: PlanTier) => {
    setUpdatingUserId(user.uid);
    try {
      const credits = tier === 'student_pro' ? 40 : tier === 'single_pass' ? 1 : 0;
      await adminUpdateUserAccess(user.uid, { planTier: tier, creditsRemaining: credits });
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === user.uid ? { ...u, planTier: tier, creditsRemaining: credits } : u
        )
      );
      setNotice(`Updated ${user.displayName} to ${tier.replace('_', ' ')}.`);
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleToggleRevoke = async (user: UserProfile) => {
    setUpdatingUserId(user.uid);
    const nextStatus = user.status === 'revoked' ? 'active' : 'revoked';
    try {
      await adminUpdateUserAccess(user.uid, { status: nextStatus });
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, status: nextStatus } : u))
      );
      setNotice(
        `${user.displayName} access ${nextStatus === 'revoked' ? 'revoked' : 'restored'}.`
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      u.uid.toLowerCase().includes(q)
    );
  });

  // Group reports by category for simple bar comparison
  const labCount = docs.filter((d) => d.category === 'lab_report').length;
  const assignCount = docs.filter((d) => d.category === 'assignment').length;
  const maxBar = Math.max(1, labCount, assignCount);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Admin Control Panel
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live revenue analytics, dynamic subscription tier configuration, and user quota governance.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAdminData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Telemetry
        </button>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-lg flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline font-medium">
            Dismiss
          </button>
        </div>
      )}

      {/* FR-7.3 Revenue & Usage Analytics KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Active Users (DAU Pool)</p>
          <p className="font-academic-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {activeUsers}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {users.length} total registered
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Generated Reports</p>
          <p className="font-academic-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {docs.length}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {labCount} Lab · {assignCount} Assignment
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">API Token Spend</p>
          <p className="font-academic-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {totalTokens.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Est. ${(totalTokens * 0.0000006).toFixed(4)} compute
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Subscription Revenue</p>
          <p className="font-academic-mono text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            ${totalRevenue.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {orders.length} completed orders
          </p>
        </div>
      </div>

      {/* Category Distribution Bar Visualization */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Document Generation Mix
        </h3>
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center gap-3">
            <span className="w-28 text-slate-600 shrink-0">Lab Reports</span>
            <div className="flex-1 bg-slate-100 h-2.5 rounded overflow-hidden">
              <div
                className="bg-blue-700 h-full transition-all"
                style={{ width: `${(labCount / maxBar) * 100}%` }}
              />
            </div>
            <span className="font-academic-mono tabular-nums w-8 text-right text-slate-800">
              {labCount}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-28 text-slate-600 shrink-0">Assignments</span>
            <div className="flex-1 bg-slate-100 h-2.5 rounded overflow-hidden">
              <div
                className="bg-slate-800 h-full transition-all"
                style={{ width: `${(assignCount / maxBar) * 100}%` }}
              />
            </div>
            <span className="font-academic-mono tabular-nums w-8 text-right text-slate-800">
              {assignCount}
            </span>
          </div>
        </div>
      </div>

      {/* FR-7.1 Pricing & Subscription Manager */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Pricing & Subscription Manager
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Modify plan names, pricing, and monthly quotas dynamically in Firestore.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {editablePlans.map((plan) => (
            <div
              key={plan.id}
              className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/40"
            >
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Plan Name ({plan.id})
                </label>
                <input
                  type="text"
                  value={plan.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditablePlans((prev) =>
                      prev.map((p) => (p.id === plan.id ? { ...p, name: val } : p))
                    );
                  }}
                  className="w-full px-2.5 py-1.5 text-sm font-semibold bg-white border border-slate-200 rounded-md"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Price (USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={plan.priceUsd}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setEditablePlans((prev) =>
                        prev.map((p) => (p.id === plan.id ? { ...p, priceUsd: val } : p))
                      );
                    }}
                    className="w-full px-2.5 py-1.5 text-sm font-academic-mono bg-white border border-slate-200 rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Quota / Docs
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={plan.monthlyQuota}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setEditablePlans((prev) =>
                        prev.map((p) =>
                          p.id === plan.id ? { ...p, monthlyQuota: val } : p
                        )
                      );
                    }}
                    className="w-full px-2.5 py-1.5 text-sm font-academic-mono bg-white border border-slate-200 rounded-md tabular-nums"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleSavePlan(plan)}
                disabled={savingPlanId === plan.id}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors disabled:opacity-50"
              >
                {savingPlanId === plan.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save Plan
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* FR-7.2 User & Access Management */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              User & Access Management
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Search user profiles, grant manual tier upgrades, inspect token usage, or revoke access.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search email or name..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-4 font-medium">User</th>
                <th className="py-2.5 px-4 font-medium">Plan Tier</th>
                <th className="py-2.5 px-4 font-medium text-right">Tokens Used</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredUsers.map((u) => (
                <tr key={u.uid} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{u.displayName}</p>
                    <p className="text-slate-500">{u.email || u.phoneNumber || u.uid}</p>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={u.planTier}
                      disabled={updatingUserId === u.uid}
                      onChange={(e) =>
                        handleGrantUpgrade(u, e.target.value as PlanTier)
                      }
                      className="bg-white border border-slate-200 rounded px-2 py-1 text-xs font-medium text-slate-800"
                    >
                      <option value="free">Free Preview</option>
                      <option value="single_pass">Single Pass</option>
                      <option value="student_pro">Student Pro</option>
                    </select>
                  </td>
                  <td className="py-3 px-4 text-right font-academic-mono tabular-nums text-slate-800">
                    {Number(u.tokensUsed || 0).toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        u.status === 'revoked' ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {u.status === 'revoked' ? (
                        <Ban className="w-3 h-3" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3" />
                      )}
                      {u.status === 'revoked' ? 'Revoked' : 'Active'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleRevoke(u)}
                      disabled={updatingUserId === u.uid}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                        u.status === 'revoked'
                          ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                          : 'text-red-700 bg-red-50 hover:bg-red-100'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      {u.status === 'revoked' ? 'Restore' : 'Revoke'}
                    </button>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No users matched your search filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
