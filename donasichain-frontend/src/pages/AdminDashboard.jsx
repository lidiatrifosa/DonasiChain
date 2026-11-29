import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getAdminStats, getVoluntaryAdminStats, getAllTransactionsAdmin } from '../api/transaction';
import { getAllCampaignsAdmin, approveCampaign, updateCampaignStatus } from '../api/campaign';
import TransactionStatusBadge from '../components/TransactionStatusBadge';
import BlockchainBadge from '../components/BlockchainBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import styles from './Dashboard.module.css';

function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
  }).format(amount || 0);
}

function formatTanggal(dateStr) {
  return new Date(dateStr).toLocaleDateString('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

const TABS = ['Statistik', 'Kelola Kampanye', 'Semua Transaksi', 'Donasi Sukarela'];

const STATUS_LABEL = {
  active: { label: 'Aktif', warna: '#16a34a', bg: '#dcfce7' },
  extended: { label: 'Diperpanjang', warna: '#d97706', bg: '#fef3c7' },
  target_reached: { label: 'Target Tercapai', warna: '#2563eb', bg: '#dbeafe' },
  released: { label: 'Dana Dicairkan', warna: '#7c3aed', bg: '#ede9fe' },
  ended: { label: 'Berakhir', warna: '#6b7280', bg: '#f3f4f6' },
};

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('Statistik');

  // Stats
  const [stats, setStats] = useState(null);
  const [voluntaryStats, setVoluntaryStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);

  // Kelola Kampanye
  const [campaigns, setCampaigns] = useState([]);
  const [campLoading, setCampLoading] = useState(false);
  const [campFetched, setCampFetched] = useState(false);
  const [approvingId, setApprovingId] = useState(null);

  // Semua transaksi
  const [transactions, setTransactions] = useState([]);
  const [txLoading, setTxLoading] = useState(false);
  const [txPage, setTxPage] = useState(1);
  const [txPagination, setTxPagination] = useState({ total: 0 });
  const [txFetched, setTxFetched] = useState(false);

  // Voluntary
  const [voluntaryList, setVoluntaryList] = useState([]);
  const [voluntaryLoading, setVoluntaryLoading] = useState(false);
  const [voluntaryFetched, setVoluntaryFetched] = useState(false);

  // Fetch stats
  useEffect(() => {
    Promise.all([getAdminStats(), getVoluntaryAdminStats()])
      .then(([s, v]) => {
        setStats(s.data.data);
        setVoluntaryStats(v.data.data);
      })
      .catch(() => {})
      .finally(() => setStatsLoading(false));
  }, []);

  // Fetch kelola kampanye
  useEffect(() => {
    if (activeTab === 'Kelola Kampanye' && !campFetched) {
      setCampLoading(true);
      getAllCampaignsAdmin({ page: 1, limit: 50 })
        .then((res) => {
          setCampaigns(res.data.data || []);
          setCampFetched(true);
        })
        .catch(() => {})
        .finally(() => setCampLoading(false));
    }
  }, [activeTab, campFetched]);

  const handleApprove = async (id, approved) => {
    setApprovingId(id);
    try {
      await approveCampaign(id, { approved });
      setCampaigns(prev => prev.map(c =>
        c.id === id ? { ...c, is_approved: approved } : c
      ));
    } catch (e) {
      alert('Gagal update: ' + (e.response?.data?.message || e.message));
    } finally {
      setApprovingId(null);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await updateCampaignStatus(id, { status });
      setCampaigns(prev => prev.map(c =>
        c.id === id ? { ...c, status } : c
      ));
    } catch (e) {
      alert('Gagal update status: ' + (e.response?.data?.message || e.message));
    }
  };

  // Fetch semua transaksi
  useEffect(() => {
    if (activeTab === 'Semua Transaksi') {
      setTxLoading(true);
      getAllTransactionsAdmin({ page: txPage, limit: 20 })
        .then((res) => {
          setTransactions(res.data.data || []);
          setTxPagination(res.data.pagination || { total: 0 });
          setTxFetched(true);
        })
        .catch(() => {})
        .finally(() => setTxLoading(false));
    }
  }, [activeTab, txPage]);

  // Fetch voluntary
  useEffect(() => {
    if (activeTab === 'Donasi Sukarela' && !voluntaryFetched) {
      setVoluntaryLoading(true);
      getVoluntaryAdminStats()
        .then((res) => {
          setVoluntaryList(res.data.data?.transactions || []);
          setVoluntaryFetched(true);
        })
        .catch(() => {})
        .finally(() => setVoluntaryLoading(false));
    }
  }, [activeTab, voluntaryFetched]);

  const txTotalPages = Math.ceil((txPagination.total || 0) / 20);

  if (statsLoading) return <LoadingSpinner text="Memuat dashboard admin..." />;

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.profileHeader}>
        <div className={styles.avatar}>A</div>
        <div className={styles.profileInfo}>
          <h1 className={styles.profileName}>Dashboard Admin</h1>
          <p className={styles.profileEmail}>Pantau seluruh aktivitas platform DonasiChain</p>
          <span className={styles.roleBadge}>Admin</span>
        </div>
      </div>

      {/* Statistik ringkasan */}
      {stats && (
        <>
          {/* Baris 1: Kampanye & User */}
          <div className={styles.statsRow}>
            <div className={styles.statCard}>
              <span className={styles.statNum}>{stats.campaigns?.total_campaigns ?? 0}</span>
              <span className={styles.statLbl}>Total Kampanye</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statNum}>{stats.campaigns?.active_campaigns ?? 0}</span>
              <span className={styles.statLbl}>Kampanye Aktif</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statNum}>{stats.donations?.successful_donations ?? 0}</span>
              <span className={styles.statLbl}>Donasi Berhasil</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statNum}>{stats.users?.total_users ?? 0}</span>
              <span className={styles.statLbl}>Total User</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statNum}>{stats.blockchain?.recorded_on_chain ?? 0}</span>
              <span className={styles.statLbl}>Tercatat Blockchain</span>
            </div>
          </div>

          {/* Baris 2: Keuangan terpisah */}
          <div style={{
            background: '#fff', borderRadius: '12px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.07)', padding: '1.25rem 1.5rem',
          }}>
            <p style={{ margin: '0 0 1rem', fontWeight: 700, fontSize: '0.9rem', color: '#374151' }}>
              💰 Ringkasan Keuangan — Donasi Kampanye
            </p>
            <div className={styles.statsRow} style={{ marginBottom: 0 }}>
              <div className={styles.statCard} style={{ border: '1px solid #e5e7eb' }}>
                <span className={styles.statNum} style={{ fontSize: '0.95rem' }}>
                  {formatRupiah(stats.donations?.total_bruto ?? 0)}
                </span>
                <span className={styles.statLbl}>Total Bruto</span>
              </div>
              <div className={styles.statCard} style={{ border: '1px solid #fde68a', background: '#fffbeb' }}>
                <span className={styles.statNum} style={{ fontSize: '0.95rem', color: '#d97706' }}>
                  {formatRupiah(stats.donations?.total_platform_fee ?? 0)}
                </span>
                <span className={styles.statLbl}>Platform Fee 5% *</span>
              </div>
              <div className={styles.statCard} style={{ border: '1px solid #bbf7d0', background: '#f0fdf4' }}>
                <span className={styles.statNum} style={{ fontSize: '0.95rem', color: '#16a34a' }}>
                  {formatRupiah(stats.donations?.total_net_kampanye ?? 0)}
                </span>
                <span className={styles.statLbl}>Net ke Kampanye</span>
              </div>
            </div>
            <p style={{ margin: '0.75rem 0 0', fontSize: '0.75rem', color: '#9ca3af' }}>
              * Platform fee adalah pencatatan akuntansi. Belum ada mekanisme pemisahan dana otomatis.
            </p>
          </div>
        </>
      )}
      {/* Statistik donasi sukarela */}
      {voluntaryStats?.summary && (
        <div style={{
          background: '#f0fdf4', border: '1px solid #bbf7d0',
          borderRadius: '12px', padding: '1.25rem 1.5rem',
        }}>
          <p style={{ margin: '0 0 0.75rem', fontWeight: 700, color: '#15803d' }}>
            💚 Donasi Sukarela Platform
          </p>
          <div className={styles.statsRow} style={{ marginBottom: 0 }}>
            <div className={styles.statCard}>
              <span className={styles.statNum}>{voluntaryStats.summary.total_transactions}</span>
              <span className={styles.statLbl}>Total Transaksi</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statNum}>{voluntaryStats.summary.successful}</span>
              <span className={styles.statLbl}>Berhasil</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statNum}>{voluntaryStats.summary.pending}</span>
              <span className={styles.statLbl}>Pending</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statNum} style={{ fontSize: '1rem' }}>
                {formatRupiah(voluntaryStats.summary.total_collected)}
              </span>
              <span className={styles.statLbl}>Total Terkumpul</span>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className={styles.tabs}>
        {TABS.map((tab) => (
          <button
            key={tab}
            className={`${styles.tab} ${activeTab === tab ? styles.tabActive : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tab: Statistik */}
      {activeTab === 'Statistik' && stats && (
        <div className={styles.tabContent}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            {[
              { label: 'Kampanye Menunggu Approval', val: stats.campaigns?.pending_approval },
              { label: 'Kampanye Diperpanjang', val: stats.campaigns?.extended_campaigns },
              { label: 'Target Tercapai', val: stats.campaigns?.target_reached_campaigns },
              { label: 'Dana Dicairkan', val: stats.campaigns?.released_campaigns },
              { label: 'Kampanye Berakhir', val: stats.campaigns?.ended_campaigns },
              { label: 'Total Donor', val: stats.users?.total_donors },
              { label: 'Total Fundraiser', val: stats.users?.total_fundraisers },
              { label: 'Donasi Pending', val: stats.donations?.pending_donations },
              { label: 'Donasi Gagal/Expired', val: (stats.donations?.failed_donations || 0) + (stats.donations?.expired_donations || 0) },
              { label: 'Blockchain Gagal', val: stats.blockchain?.failed_on_chain },
            ].map((item) => (
              <div key={item.label} style={{
                background: '#fff', borderRadius: '10px', padding: '1rem',
                boxShadow: '0 1px 4px rgba(0,0,0,0.07)',
              }}>
                <p style={{ margin: '0 0 0.3rem', fontSize: '0.8rem', color: '#6b7280' }}>{item.label}</p>
                <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800, color: '#111827' }}>{item.val ?? 0}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: Kelola Kampanye */}
      {activeTab === 'Kelola Kampanye' && (
        <div className={styles.tabContent}>
          {campLoading && <LoadingSpinner text="Memuat kampanye..." />}
          {!campLoading && campaigns.length === 0 && (
            <p style={{ color: '#6b7280', textAlign: 'center' }}>Belum ada kampanye.</p>
          )}
          {!campLoading && campaigns.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {campaigns.map((c) => {
                const st = STATUS_LABEL[c.status] || { label: c.status, warna: '#6b7280', bg: '#f3f4f6' };
                const progress = Math.min((c.collected_amount / c.target_amount) * 100, 100);
                return (
                  <div key={c.id} style={{
                    background: '#fff', borderRadius: '12px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.07)', padding: '1.25rem',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.3rem' }}>
                          <Link to={`/kampanye/${c.id}`} style={{ fontWeight: 700, color: '#111827', fontSize: '0.95rem' }}>
                            {c.title}
                          </Link>
                          <span style={{ background: st.bg, color: st.warna, fontSize: '0.75rem', fontWeight: 600, padding: '0.2rem 0.6rem', borderRadius: '99px' }}>
                            {st.label}
                          </span>
                          {!c.is_approved && (
                            <span style={{ background: '#fef3c7', color: '#d97706', fontSize: '0.75rem', fontWeight: 600, padding: '0.2rem 0.6rem', borderRadius: '99px' }}>
                              ⏳ Menunggu Approval
                            </span>
                          )}
                        </div>
                        <p style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', color: '#6b7280' }}>
                          oleh {c.fundraiser_name} · Target: {new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(c.target_amount)}
                        </p>
                        <div style={{ height: '6px', background: '#e5e7eb', borderRadius: '99px', overflow: 'hidden', marginBottom: '0.3rem' }}>
                          <div style={{ height: '100%', width: `${progress}%`, background: '#16a34a', borderRadius: '99px' }} />
                        </div>
                        <p style={{ margin: 0, fontSize: '0.8rem', color: '#6b7280' }}>
                          {new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(c.collected_amount)} terkumpul ({Math.round(progress)}%)
                        </p>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'flex-end' }}>
                        {/* Tombol approve / tolak */}
                        {!c.is_approved ? (
                          <button
                            onClick={() => handleApprove(c.id, true)}
                            disabled={approvingId === c.id}
                            style={{ background: '#16a34a', color: '#fff', border: 'none', padding: '0.4rem 0.9rem', borderRadius: '7px', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}
                          >
                            {approvingId === c.id ? '...' : '✅ Approve'}
                          </button>
                        ) : (
                          <button
                            onClick={() => handleApprove(c.id, false)}
                            disabled={approvingId === c.id}
                            style={{ background: '#fff', color: '#dc2626', border: '1.5px solid #fecaca', padding: '0.4rem 0.9rem', borderRadius: '7px', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}
                          >
                            {approvingId === c.id ? '...' : '❌ Cabut Approval'}
                          </button>
                        )}
                        {/* Update status */}
                        <select
                          value={c.status}
                          onChange={(e) => handleStatusChange(c.id, e.target.value)}
                          style={{ fontSize: '0.8rem', padding: '0.35rem 0.6rem', borderRadius: '7px', border: '1.5px solid #e5e7eb', background: '#fff', cursor: 'pointer' }}
                        >
                          <option value="active">Aktif</option>
                          <option value="extended">Diperpanjang</option>
                          <option value="target_reached">Target Tercapai</option>
                          <option value="released">Dana Dicairkan</option>
                          <option value="ended">Berakhir</option>
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Semua Transaksi */}
      {activeTab === 'Semua Transaksi' && (
        <div className={styles.tabContent}>
          {txLoading && <LoadingSpinner text="Memuat transaksi..." />}
          {!txLoading && transactions.length === 0 && (
            <p style={{ color: '#6b7280', textAlign: 'center' }}>Belum ada transaksi.</p>
          )}
          {!txLoading && transactions.length > 0 && (
            <>
              <div className={styles.txList}>
                {transactions.map((tx) => (
                  <div key={tx.id} className={styles.txCard}>
                    <div className={styles.txTop}>
                      <div className={styles.txLeft}>
                        <span className={styles.txCampaign}>{tx.campaign_title}</span>
                        <span className={styles.txDate}>
                          {tx.donor_name} · {formatTanggal(tx.created_at)}
                        </span>
                        <code style={{ fontSize: '0.75rem', color: '#6b7280' }}>{tx.order_id}</code>
                      </div>
                      <div className={styles.txRight}>
                        <span className={styles.txAmount}>{formatRupiah(tx.amount)}</span>
                        <TransactionStatusBadge status={tx.payment_status} />
                      </div>
                    </div>
                    {tx.blockchain_status && (
                      <div className={styles.txBlockchain}>
                        <BlockchainBadge
                          txHash={tx.blockchain_tx_hash}
                          blockchainStatus={tx.blockchain_status}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {txTotalPages > 1 && (
                <div className={styles.pagination}>
                  <button className={styles.pageBtn} onClick={() => setTxPage(p => p - 1)} disabled={txPage === 1}>← Sebelumnya</button>
                  <span className={styles.pageInfo}>{txPage} / {txTotalPages}</span>
                  <button className={styles.pageBtn} onClick={() => setTxPage(p => p + 1)} disabled={txPage === txTotalPages}>Berikutnya →</button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab: Donasi Sukarela */}
      {activeTab === 'Donasi Sukarela' && (
        <div className={styles.tabContent}>
          {voluntaryLoading && <LoadingSpinner text="Memuat donasi sukarela..." />}
          {!voluntaryLoading && voluntaryList.length === 0 && (
            <p style={{ color: '#6b7280', textAlign: 'center' }}>Belum ada donasi sukarela.</p>
          )}
          {!voluntaryLoading && voluntaryList.length > 0 && (
            <div className={styles.txList}>
              {voluntaryList.map((vd) => (
                <div key={vd.id} className={styles.txCard}>
                  <div className={styles.txTop}>
                    <div className={styles.txLeft}>
                      <span className={styles.txCampaign}>💚 Donasi Sukarela Platform</span>
                      <span className={styles.txDate}>
                        {vd.donor_name} · {formatTanggal(vd.created_at)}
                      </span>
                      <code style={{ fontSize: '0.75rem', color: '#6b7280' }}>{vd.order_id}</code>
                    </div>
                    <div className={styles.txRight}>
                      <span className={styles.txAmount}>{formatRupiah(vd.amount)}</span>
                      <TransactionStatusBadge status={vd.payment_status} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
