import { useEffect, useMemo, useState } from 'react';
import {
  approveCampaign,
  getAllCampaignsAdmin,
  updateCampaignStatus,
} from '../api/campaign';
import LoadingSpinner from '../components/LoadingSpinner';
import styles from './AdminPanel.module.css';

const STATUS_OPTIONS = [
  ['active', 'Aktif'],
  ['extended', 'Diperpanjang'],
  ['target_reached', 'Target tercapai'],
  ['released', 'Dana dicairkan'],
  ['ended', 'Berakhir'],
];

function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

export default function AdminPanel() {
  const [campaigns, setCampaigns] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState({});
  const [notes, setNotes] = useState({});
  const [filter, setFilter] = useState('pending');
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadCampaigns() {
      try {
        const response = await getAllCampaignsAdmin();
        if (cancelled) return;
        const rows = response.data.data || [];
        setCampaigns(rows);
        setSelectedStatuses(Object.fromEntries(rows.map((campaign) => [campaign.id, campaign.status])));
        setError('');
      } catch {
        if (!cancelled) setError('Gagal memuat kampanye admin. Coba muat ulang halaman.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadCampaigns();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const visibleCampaigns = useMemo(
    () => filter === 'pending'
      ? campaigns.filter((campaign) => !campaign.is_approved)
      : campaigns,
    [campaigns, filter],
  );

  async function handleApproval(campaign) {
    setBusyId(campaign.id);
    setError('');
    setMessage('');
    try {
      await approveCampaign(campaign.id, true);
      setMessage(`Kampanye "${campaign.title}" disetujui.`);
      setRefreshKey((key) => key + 1);
    } catch {
      setError(`Gagal menyetujui kampanye "${campaign.title}".`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusSave(campaign) {
    const status = selectedStatuses[campaign.id] || campaign.status;
    const note = (notes[campaign.id] || '').trim();
    if (status !== campaign.status && !window.confirm(`Ubah status kampanye "${campaign.title}"?`)) return;

    setBusyId(campaign.id);
    setError('');
    setMessage('');
    try {
      await updateCampaignStatus(campaign.id, status, note || undefined);
      setMessage(`Status kampanye "${campaign.title}" diperbarui.`);
      setRefreshKey((key) => key + 1);
    } catch {
      setError(`Gagal memperbarui status kampanye "${campaign.title}".`);
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <LoadingSpinner text="Memuat panel admin..." />;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Area terbatas</p>
          <h1 className={styles.title}>Panel Admin</h1>
          <p className={styles.subtitle}>Tinjau kampanye dan kelola statusnya.</p>
        </div>
        <label className={styles.filter}>
          Tampilkan
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="pending">Menunggu persetujuan</option>
            <option value="all">Semua kampanye</option>
          </select>
        </label>
      </header>

      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.success} role="status">{message}</p>}

      {!error && visibleCampaigns.length === 0 && (
        <section className={styles.empty}>Tidak ada kampanye pada filter ini.</section>
      )}

      <section className={styles.list} aria-label="Daftar kampanye">
        {visibleCampaigns.map((campaign) => (
          <article className={styles.card} key={campaign.id}>
            <div className={styles.cardHeader}>
              <div>
                <h2 className={styles.cardTitle}>{campaign.title}</h2>
                <p className={styles.meta}>
                  Penggalang dana: {campaign.fundraiser_name} ({campaign.fundraiser_email})
                </p>
              </div>
              <span className={campaign.is_approved ? styles.approved : styles.pending}>
                {campaign.is_approved ? 'Disetujui' : 'Menunggu persetujuan'}
              </span>
            </div>

            <p className={styles.description}>{campaign.description}</p>

            <div className={styles.facts}>
              <span>Target: <strong>{formatRupiah(campaign.target_amount)}</strong></span>
              <span>Terkumpul: <strong>{formatRupiah(campaign.collected_amount)}</strong></span>
              <span>Tenggat: <strong>{new Date(campaign.deadline).toLocaleDateString('id-ID')}</strong></span>
            </div>

            {!campaign.is_approved ? (
              <button
                className={styles.primary}
                type="button"
                disabled={busyId === campaign.id}
                onClick={() => handleApproval(campaign)}
              >
                {busyId === campaign.id ? 'Memproses...' : 'Setujui kampanye'}
              </button>
            ) : (
              <div className={styles.statusForm}>
                <label>
                  Status
                  <select
                    value={selectedStatuses[campaign.id] || campaign.status}
                    onChange={(event) => setSelectedStatuses((current) => ({
                      ...current,
                      [campaign.id]: event.target.value,
                    }))}
                  >
                    {STATUS_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Catatan perubahan (opsional)
                  <input
                    maxLength={500}
                    value={notes[campaign.id] || ''}
                    onChange={(event) => setNotes((current) => ({
                      ...current,
                      [campaign.id]: event.target.value,
                    }))}
                    placeholder="Alasan atau konteks perubahan"
                  />
                </label>
                <button
                  className={styles.secondary}
                  type="button"
                  disabled={busyId === campaign.id || selectedStatuses[campaign.id] === campaign.status}
                  onClick={() => handleStatusSave(campaign)}
                >
                  {busyId === campaign.id ? 'Menyimpan...' : 'Simpan status'}
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}
