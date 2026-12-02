import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Calendar,
  Coins,
  CreditCard,
  Eye,
  FileText,
  History,
  Landmark,
  Loader2,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

const API_URL = 'https://ns-jewellery.onrender.com';

interface DeletedAccountSummary {
  archiveId: string;
  customerId: string;
  customerName: string;
  mobileNumber: string;
  email: string;
  registrationDate: string | null;
  deletionDate: string | null;
  numberOfSchemes: number;
  totalGoldPurchasedGrams: number;
  totalGoldPurchasedAmount: number;
  totalSilverPurchasedGrams: number;
  totalSilverPurchasedAmount: number;
  totalRedemptions: number;
  totalGoldRedeemedGrams: number;
  totalSilverRedeemedGrams: number;
  archiveVerified: boolean;
}

interface DeletedAccountDetails {
  summary: any;
  profile: any;
  walletSnapshot: {
    goldBalance: number;
    silverBalance: number;
    capturedAt?: string;
  };
  schemes: any[];
  goldSchemes: any[];
  silverSchemes: any[];
  digiGold: any[];
  digiSilver: any[];
  redemptions: any[];
  goldRedemptions: any[];
  silverRedemptions: any[];
  payments: any[];
  transactions: any[];
}

const formatDate = (value?: string | null) => {
  if (!value) return 'N/A';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatDateTime = (value?: string | null) => {
  if (!value) return 'N/A';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatCurrency = (val?: number | null) => {
  const num = Number(val || 0);
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const DeletedAccounts: React.FC = () => {
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);

  const [accounts, setAccounts] = useState<DeletedAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const [selectedDetails, setSelectedDetails] = useState<DeletedAccountDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState('');

  const fetchDeletedAccounts = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_URL}/api/admin/deleted-accounts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (data.success) {
        setAccounts(data.data || []);
      } else {
        setError(data.message || 'Failed to load deleted accounts');
      }
    } catch (err) {
      setError('Failed to connect to server while loading deleted accounts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeletedAccounts();
  }, [token]);

  const handleViewDetails = async (archiveId: string) => {
    setDetailsLoading(true);
    setDetailsError('');
    try {
      const response = await fetch(`${API_URL}/api/admin/deleted-accounts/${encodeURIComponent(archiveId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (data.success) {
        setSelectedDetails(data.data);
      } else {
        setDetailsError(data.message || 'Failed to load account archive details');
      }
    } catch (err) {
      setDetailsError('Failed to fetch account archive details');
    } finally {
      setDetailsLoading(false);
    }
  };

  const filteredAccounts = accounts.filter((acc) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    return (
      (acc.customerName || '').toLowerCase().includes(q) ||
      (acc.mobileNumber || '').toLowerCase().includes(q) ||
      (acc.customerId || '').toLowerCase().includes(q) ||
      (acc.archiveId || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <button
            onClick={() => navigate('/admin/settings')}
            className="flex items-center text-gray-500 hover:text-primary transition-colors text-sm font-medium bg-white px-4 py-2 rounded-lg border border-gray-100 shadow-sm"
          >
            <ArrowLeft size={16} className="mr-2" /> Back to Settings
          </button>
          <div>
            <h1 className="text-2xl font-serif font-bold text-secondary">Deleted Accounts</h1>
            <p className="text-sm text-gray-500">Permanent historical archives of deleted customer accounts and transactions.</p>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-xl p-4 shadow-sm border border-primary/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-3 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="Search by Customer Name, Mobile Number, or Customer ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-sm"
          />
        </div>
        <div className="text-sm text-gray-500 font-medium">
          Showing <span className="font-bold text-secondary">{filteredAccounts.length}</span> archived account(s)
        </div>
      </div>

      {detailsError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {detailsError}
        </div>
      )}

      {/* Main List Table */}
      <div className="bg-white rounded-xl shadow-sm border border-primary/10 overflow-hidden">
        {loading ? (
          <div className="p-12 flex items-center justify-center space-x-3 text-gray-500">
            <Loader2 className="animate-spin text-primary" size={22} />
            <span>Loading deleted accounts archive...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-red-600 text-sm">{error}</div>
        ) : filteredAccounts.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <Archive className="mx-auto mb-3 text-gray-300" size={36} />
            <p className="font-medium text-gray-700">No deleted accounts found</p>
            <p className="text-xs text-gray-400 mt-1">
              {searchTerm ? 'Try adjusting your search query.' : 'Archived customer records will appear here once accounts are deleted.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-4 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">Customer ID</th>
                  <th className="px-4 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">Customer Name</th>
                  <th className="px-4 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">Mobile Number</th>
                  <th className="px-4 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">Registration Date</th>
                  <th className="px-4 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">Deletion Date</th>
                  <th className="px-4 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">Number of Schemes</th>
                  <th className="px-4 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">Total Gold Purchased</th>
                  <th className="px-4 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">Total Silver Purchased</th>
                  <th className="px-4 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">Total Redemptions</th>
                  <th className="px-4 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">View Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredAccounts.map((acc) => (
                  <tr key={acc.archiveId} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-4 py-3.5 font-mono text-xs font-bold text-secondary">#{acc.customerId}</td>
                    <td className="px-4 py-3.5 font-semibold text-gray-800">{acc.customerName || 'N/A'}</td>
                    <td className="px-4 py-3.5 text-gray-600">{acc.mobileNumber || 'N/A'}</td>
                    <td className="px-4 py-3.5 text-gray-600">{formatDate(acc.registrationDate)}</td>
                    <td className="px-4 py-3.5 text-gray-600">{formatDate(acc.deletionDate)}</td>
                    <td className="px-4 py-3.5 text-center font-semibold text-gray-800">{acc.numberOfSchemes}</td>
                    <td className="px-4 py-3.5 text-right font-semibold text-amber-700">
                      {Number(acc.totalGoldPurchasedGrams || 0).toFixed(3)} g
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-700">
                      {Number(acc.totalSilverPurchasedGrams || 0).toFixed(3)} g
                    </td>
                    <td className="px-4 py-3.5 text-center font-semibold text-gray-800">{acc.totalRedemptions}</td>
                    <td className="px-4 py-3.5 text-center">
                      <button
                        onClick={() => handleViewDetails(acc.archiveId)}
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary hover:text-white text-primary font-semibold text-xs rounded-lg transition-colors"
                      >
                        <Eye size={14} />
                        <span>View Details</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Loading overlay when fetching single account details */}
      {detailsLoading && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center">
          <div className="bg-white rounded-xl p-6 shadow-xl flex items-center space-x-3">
            <Loader2 className="animate-spin text-primary" size={22} />
            <span className="font-medium text-gray-700">Loading archived customer history...</span>
          </div>
        </div>
      )}

      {/* View Details Modal */}
      {selectedDetails && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-gray-50 rounded-2xl w-full max-w-6xl max-h-[92vh] overflow-hidden shadow-2xl flex flex-col border border-primary/20">
            {/* Modal Header */}
            <div className="bg-white px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-mono font-bold px-2.5 py-0.5 bg-primary/10 text-primary rounded-full">
                    #{selectedDetails.summary.customerId}
                  </span>
                  <span className="text-xs font-bold px-2.5 py-0.5 bg-red-100 text-red-700 rounded-full uppercase">
                    Archived Account
                  </span>
                </div>
                <h2 className="text-xl font-serif font-bold text-secondary mt-1">
                  {selectedDetails.profile?.fullName || selectedDetails.summary.customerName || 'Deleted Customer'}
                </h2>
              </div>
              <button
                onClick={() => setSelectedDetails(null)}
                className="p-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* Top Grid: 1. Customer Profile, 2. Personal Information, 3. Address, 12. Account Deletion Information */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* 1. Customer Profile */}
                <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs">
                  <h3 className="text-sm font-bold text-secondary uppercase tracking-wider mb-4 flex items-center space-x-2 border-b pb-2">
                    <UserIcon size={16} className="text-primary" />
                    <span>1. Customer Profile</span>
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Customer ID</p>
                      <p className="font-mono font-bold text-gray-800">#{selectedDetails.profile?.customerId || selectedDetails.summary.customerId}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Full Name</p>
                      <p className="font-semibold text-gray-800">{selectedDetails.profile?.fullName || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Mobile Number</p>
                      <p className="font-semibold text-gray-800 flex items-center space-x-1">
                        <Phone size={12} className="text-gray-400" />
                        <span>{selectedDetails.profile?.mobileNumber || 'N/A'}</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Email</p>
                      <p className="font-semibold text-gray-800 break-all">{selectedDetails.profile?.email || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Wallet Gold (at Deletion)</p>
                      <p className="font-bold text-amber-700">{Number(selectedDetails.walletSnapshot?.goldBalance || 0).toFixed(3)} g</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Wallet Silver (at Deletion)</p>
                      <p className="font-bold text-slate-700">{Number(selectedDetails.walletSnapshot?.silverBalance || 0).toFixed(3)} g</p>
                    </div>
                  </div>
                </div>

                {/* 2. Personal Information */}
                <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs">
                  <h3 className="text-sm font-bold text-secondary uppercase tracking-wider mb-4 flex items-center space-x-2 border-b pb-2">
                    <ShieldCheck size={16} className="text-primary" />
                    <span>2. Personal Information</span>
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Gender</p>
                      <p className="font-semibold text-gray-800">{selectedDetails.profile?.gender || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Date of Birth</p>
                      <p className="font-semibold text-gray-800">{selectedDetails.profile?.dob || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">KYC Status</p>
                      <p className="font-semibold text-gray-800">{selectedDetails.profile?.kycStatus || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">PAN Status</p>
                      <p className="font-semibold text-gray-800">{selectedDetails.profile?.panStatus || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Registration Date</p>
                      <p className="font-semibold text-gray-800">{formatDateTime(selectedDetails.profile?.registrationDate)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Original User Ref</p>
                      <p className="font-mono text-xs text-gray-600 break-all">{selectedDetails.profile?.originalUserId || 'N/A'}</p>
                    </div>
                  </div>
                </div>

                {/* 3. Address */}
                <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs">
                  <h3 className="text-sm font-bold text-secondary uppercase tracking-wider mb-4 flex items-center space-x-2 border-b pb-2">
                    <MapPin size={16} className="text-primary" />
                    <span>3. Address</span>
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="col-span-2">
                      <p className="text-xs text-gray-400 uppercase font-semibold">Street Address</p>
                      <p className="font-semibold text-gray-800">{selectedDetails.profile?.address || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">City</p>
                      <p className="font-semibold text-gray-800">{selectedDetails.profile?.city || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">State</p>
                      <p className="font-semibold text-gray-800">{selectedDetails.profile?.state || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">PIN Code</p>
                      <p className="font-semibold text-gray-800">{selectedDetails.profile?.pincode || 'N/A'}</p>
                    </div>
                  </div>
                </div>

                {/* 12. Account Deletion Information */}
                <div className="bg-white rounded-xl p-5 border border-red-200 shadow-xs">
                  <h3 className="text-sm font-bold text-red-700 uppercase tracking-wider mb-4 flex items-center space-x-2 border-b border-red-100 pb-2">
                    <Calendar size={16} className="text-red-500" />
                    <span>12. Account Deletion Information</span>
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Deletion Date</p>
                      <p className="font-semibold text-gray-800">{formatDateTime(selectedDetails.summary.deletionDate)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Archive ID</p>
                      <p className="font-mono font-semibold text-gray-800">{selectedDetails.summary.archiveId}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Archive Verification</p>
                      <span className={`inline-block text-xs font-bold px-2 py-0.5 rounded ${selectedDetails.summary.archiveVerified ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                        {selectedDetails.summary.archiveVerified ? 'VERIFIED' : 'PENDING'}
                      </span>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-semibold">Deletion Reason</p>
                      <p className="font-semibold text-gray-800">{selectedDetails.profile?.deletionReason || 'CUSTOMER_SELF_DELETE'}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Gold Scheme History */}
              <SchemeSection title="4. Gold Scheme History" schemes={selectedDetails.goldSchemes} />

              {/* 5. Silver Scheme History */}
              <SchemeSection title="5. Silver Scheme History" schemes={selectedDetails.silverSchemes} />

              {/* 6. Digi Gold Purchase History */}
              <DigitalPurchaseSection
                title="6. Digi Gold Purchase History"
                metalLabel="Gold"
                items={selectedDetails.digiGold}
                totalGrams={selectedDetails.summary.totalGoldPurchasedGrams}
                totalAmount={selectedDetails.summary.totalGoldPurchasedAmount}
              />

              {/* 7. Digi Silver Purchase History */}
              <DigitalPurchaseSection
                title="7. Digi Silver Purchase History"
                metalLabel="Silver"
                items={selectedDetails.digiSilver}
                totalGrams={selectedDetails.summary.totalSilverPurchasedGrams}
                totalAmount={selectedDetails.summary.totalSilverPurchasedAmount}
              />

              {/* 8. Gold Redemption History */}
              <RedemptionSection
                title="8. Gold Redemption History"
                items={selectedDetails.goldRedemptions}
              />

              {/* 9. Silver Redemption History */}
              <RedemptionSection
                title="9. Silver Redemption History"
                items={selectedDetails.silverRedemptions}
              />

              {/* 10. Payment History */}
              <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs">
                <h3 className="text-sm font-bold text-secondary uppercase tracking-wider mb-4 flex items-center space-x-2 border-b pb-2">
                  <CreditCard size={16} className="text-primary" />
                  <span>10. Payment History ({selectedDetails.payments.length})</span>
                </h3>
                {selectedDetails.payments.length === 0 ? (
                  <p className="text-sm text-gray-400 italic">No payment records archived.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-3 py-2 text-gray-500 font-semibold">Date</th>
                          <th className="px-3 py-2 text-gray-500 font-semibold">Source</th>
                          <th className="px-3 py-2 text-gray-500 font-semibold">Reference / Receipt</th>
                          <th className="px-3 py-2 text-gray-500 font-semibold text-right">Amount</th>
                          <th className="px-3 py-2 text-gray-500 font-semibold text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {selectedDetails.payments.map((p: any) => (
                          <tr key={p.id}>
                            <td className="px-3 py-2 text-gray-700">{formatDateTime(p.paidAt || p.createdAt)}</td>
                            <td className="px-3 py-2 font-semibold text-gray-800">{p.source}</td>
                            <td className="px-3 py-2 font-mono text-gray-600">{p.receiptId || p.orderId || p.id}</td>
                            <td className="px-3 py-2 text-right font-bold text-gray-800">{formatCurrency(p.amount)}</td>
                            <td className="px-3 py-2 text-center">
                              <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-bold">{p.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* 11. Transaction History */}
              <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs">
                <h3 className="text-sm font-bold text-secondary uppercase tracking-wider mb-4 flex items-center space-x-2 border-b pb-2">
                  <History size={16} className="text-primary" />
                  <span>11. Transaction History ({selectedDetails.transactions.length})</span>
                </h3>
                {selectedDetails.transactions.length === 0 ? (
                  <p className="text-sm text-gray-400 italic">No transaction records archived.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-3 py-2 text-gray-500 font-semibold">Date</th>
                          <th className="px-3 py-2 text-gray-500 font-semibold">Category</th>
                          <th className="px-3 py-2 text-gray-500 font-semibold">Metal</th>
                          <th className="px-3 py-2 text-gray-500 font-semibold text-right">Weight (g)</th>
                          <th className="px-3 py-2 text-gray-500 font-semibold text-right">Amount</th>
                          <th className="px-3 py-2 text-gray-500 font-semibold">Receipt / Ref</th>
                          <th className="px-3 py-2 text-gray-500 font-semibold text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {selectedDetails.transactions.map((t: any) => (
                          <tr key={t.id}>
                            <td className="px-3 py-2 text-gray-700">{formatDateTime(t.date)}</td>
                            <td className="px-3 py-2 font-semibold text-primary">{(t.category || '').replace(/_/g, ' ')}</td>
                            <td className="px-3 py-2 text-gray-700">{t.metalType || '-'}</td>
                            <td className="px-3 py-2 text-right text-gray-700">
                              {t.weight !== null && t.weight !== undefined ? `${Number(t.weight).toFixed(3)} g` : '-'}
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-gray-800">{formatCurrency(t.amount)}</td>
                            <td className="px-3 py-2 font-mono text-gray-600">{t.receiptId || t.orderId || t.originalId || t.id}</td>
                            <td className="px-3 py-2 text-center">
                              <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-bold">{t.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const SchemeSection: React.FC<{ title: string; schemes: any[] }> = ({ title, schemes }) => (
  <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs">
    <h3 className="text-sm font-bold text-secondary uppercase tracking-wider mb-4 flex items-center space-x-2 border-b pb-2">
      <Landmark size={16} className="text-primary" />
      <span>{title} ({schemes.length})</span>
    </h3>
    {schemes.length === 0 ? (
      <p className="text-sm text-gray-400 italic">No schemes found in this category.</p>
    ) : (
      <div className="space-y-4">
        {schemes.map((s: any) => (
          <div key={s.schemeId} className="border border-gray-200 rounded-lg p-4 bg-gray-50/50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-gray-800">{s.schemeName}</p>
                <p className="text-xs font-mono text-gray-500">Scheme ID: {s.schemeId} | Type: {s.schemeType || 'N/A'}</p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded bg-primary/10 text-primary uppercase">
                {s.schemeStatus}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 text-xs">
              <div>
                <p className="text-gray-400">Monthly Installment</p>
                <p className="font-bold text-gray-800">{formatCurrency(s.monthlyInstallment)}</p>
              </div>
              <div>
                <p className="text-gray-400">Total Paid</p>
                <p className="font-bold text-green-700">{formatCurrency(s.totalPaidAmount)}</p>
              </div>
              <div>
                <p className="text-gray-400">Installments Paid</p>
                <p className="font-bold text-gray-800">{s.numberOfInstallments}</p>
              </div>
              <div>
                <p className="text-gray-400">Pending Amount</p>
                <p className="font-bold text-amber-700">{formatCurrency(s.pendingAmount)}</p>
              </div>
              <div>
                <p className="text-gray-400">Start Date</p>
                <p className="font-semibold text-gray-700">{formatDate(s.schemeStartDate)}</p>
              </div>
              <div>
                <p className="text-gray-400">End Date</p>
                <p className="font-semibold text-gray-700">{formatDate(s.schemeEndDate)}</p>
              </div>
            </div>
            {Array.isArray(s.paymentHistory) && s.paymentHistory.length > 0 && (
              <div className="mt-2 bg-white border border-gray-200 rounded-md overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-1.5 text-gray-500">#</th>
                      <th className="px-3 py-1.5 text-gray-500">Date</th>
                      <th className="px-3 py-1.5 text-gray-500 text-right">Amount</th>
                      <th className="px-3 py-1.5 text-gray-500 text-right">Weight (g)</th>
                      <th className="px-3 py-1.5 text-gray-500 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {s.paymentHistory.map((ph: any) => (
                      <tr key={ph.installmentId}>
                        <td className="px-3 py-1.5 font-semibold">{ph.installmentNumber}</td>
                        <td className="px-3 py-1.5 text-gray-700">{formatDateTime(ph.paidAt || ph.createdAt)}</td>
                        <td className="px-3 py-1.5 text-right font-bold">{formatCurrency(ph.amount)}</td>
                        <td className="px-3 py-1.5 text-right">{ph.calculatedWeight ? `${ph.calculatedWeight} g` : '-'}</td>
                        <td className="px-3 py-1.5 text-center font-bold">{ph.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    )}
  </div>
);

const DigitalPurchaseSection: React.FC<{
  title: string;
  metalLabel: string;
  items: any[];
  totalGrams?: number;
  totalAmount?: number;
}> = ({ title, metalLabel, items, totalGrams = 0, totalAmount = 0 }) => (
  <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs">
    <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b pb-2">
      <h3 className="text-sm font-bold text-secondary uppercase tracking-wider flex items-center space-x-2">
        <Coins size={16} className="text-primary" />
        <span>{title} ({items.length})</span>
      </h3>
      <div className="text-xs font-bold text-gray-700">
        Total {metalLabel} Purchased: <span className="text-primary">{Number(totalGrams).toFixed(3)} g</span> ({formatCurrency(totalAmount)})
      </div>
    </div>
    {items.length === 0 ? (
      <p className="text-sm text-gray-400 italic">No Digi {metalLabel} purchase records archived.</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-gray-500 font-semibold">Purchase Date</th>
              <th className="px-3 py-2 text-gray-500 font-semibold">Transaction ID</th>
              <th className="px-3 py-2 text-gray-500 font-semibold text-right">{metalLabel} Quantity</th>
              <th className="px-3 py-2 text-gray-500 font-semibold text-right">{metalLabel} Rate</th>
              <th className="px-3 py-2 text-gray-500 font-semibold text-right">Purchase Amount</th>
              <th className="px-3 py-2 text-gray-500 font-semibold text-center">Payment Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((d: any) => (
              <tr key={d.id}>
                <td className="px-3 py-2 text-gray-700">{formatDateTime(d.purchaseDate)}</td>
                <td className="px-3 py-2 font-mono text-gray-600">{d.transactionId || d.id}</td>
                <td className="px-3 py-2 text-right font-bold text-gray-800">{Number(d.quantity || 0).toFixed(3)} g</td>
                <td className="px-3 py-2 text-right text-gray-700">{d.rate ? `${formatCurrency(d.rate)}/g` : '-'}</td>
                <td className="px-3 py-2 text-right font-bold text-gray-800">{formatCurrency(d.amount)}</td>
                <td className="px-3 py-2 text-center">
                  <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-bold">{d.paymentStatus}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
);

const RedemptionSection: React.FC<{ title: string; items: any[] }> = ({ title, items }) => (
  <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs">
    <h3 className="text-sm font-bold text-secondary uppercase tracking-wider mb-4 flex items-center space-x-2 border-b pb-2">
      <FileText size={16} className="text-primary" />
      <span>{title} ({items.length})</span>
    </h3>
    {items.length === 0 ? (
      <p className="text-sm text-gray-400 italic">No redemption records archived in this category.</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-gray-500 font-semibold">Redemption Date</th>
              <th className="px-3 py-2 text-gray-500 font-semibold">Transaction ID</th>
              <th className="px-3 py-2 text-gray-500 font-semibold">Source</th>
              <th className="px-3 py-2 text-gray-500 font-semibold text-right">Quantity</th>
              <th className="px-3 py-2 text-gray-500 font-semibold text-right">Redemption Amount</th>
              <th className="px-3 py-2 text-gray-500 font-semibold text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((r: any) => (
              <tr key={r.id}>
                <td className="px-3 py-2 text-gray-700">{formatDateTime(r.redemptionDate)}</td>
                <td className="px-3 py-2 font-mono text-gray-600">{r.transactionId || r.id}</td>
                <td className="px-3 py-2 text-gray-700">{(r.redemptionSource || '').replace(/_/g, ' ')}</td>
                <td className="px-3 py-2 text-right font-bold text-gray-800">{Number(r.quantity || 0).toFixed(3)} g</td>
                <td className="px-3 py-2 text-right font-bold text-gray-800">{formatCurrency(r.redemptionAmount)}</td>
                <td className="px-3 py-2 text-center">
                  <span className="px-2 py-0.5 rounded bg-green-100 text-green-700 font-bold">{r.redemptionStatus}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
);

export default DeletedAccounts;
