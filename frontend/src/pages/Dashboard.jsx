import { useState, useEffect } from 'react'
import { Users, BookOpen, TrendingUp, AlertTriangle, Activity, Clock, Trash2 } from 'lucide-react'
import { getDashboardStats, getLectures, getOngoingLecture } from '../api'
import axios from 'axios'

function StatCard({ icon: Icon, label, value, color, sub }) {
  const colors = {
    cyan:    { bg: 'rgba(34,211,238,0.08)',  border: 'rgba(34,211,238,0.2)',  text: '#22d3ee' },
    emerald: { bg: 'rgba(52,211,153,0.08)',  border: 'rgba(52,211,153,0.2)',  text: '#34d399' },
    rose:    { bg: 'rgba(251,113,133,0.08)', border: 'rgba(251,113,133,0.2)', text: '#fb7185' },
    amber:   { bg: 'rgba(251,191,36,0.08)',  border: 'rgba(251,191,36,0.2)',  text: '#fbbf24' },
  }
  const c = colors[color] || colors.cyan
  return (
    <div className="card" style={{ padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontFamily: 'Syne', fontSize: 11, fontWeight: 600, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>{label}</div>
          <div style={{ fontFamily: 'JetBrains Mono', fontSize: 36, fontWeight: 800, color: c.text, lineHeight: 1.2 }}>{value}</div>
          {sub && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>{sub}</div>}
        </div>
        <div style={{ padding: 12, borderRadius: 10, background: c.bg, border: `1px solid ${c.border}` }}>
          <Icon size={20} color={c.text} />
        </div>
      </div>
    </div>
  )
}

function LectureRow({ lecture }) {
  const isOngoing = lecture.status === 'ongoing'
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 0', borderBottom: '1px solid rgba(34,211,238,0.05)' }}>
      <div>
        <div style={{ fontWeight: 600, fontSize: 14 }}>{lecture.subject}</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
          {lecture.teacher} · {lecture.branch}
        </div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <span className={isOngoing ? 'badge-present' : 'badge-absent'} style={{ background: isOngoing ? 'rgba(52,211,153,0.15)' : 'rgba(100,116,139,0.15)', color: isOngoing ? '#34d399' : '#94a3b8', border: `1px solid ${isOngoing ? 'rgba(52,211,153,0.3)' : 'rgba(100,116,139,0.3)'}` }}>
          {lecture.status}
        </span>
        <div style={{ fontFamily: 'JetBrains Mono', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
          {new Date(lecture.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>
    </div>
  )
}

// ── Confirmation Modal ─────────────────────────────────────────────────────────
function ConfirmModal({ onConfirm, onCancel, loading }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
    }}>
      <div className="card" style={{ padding: 32, maxWidth: 420, width: '90%', textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(251,113,133,0.12)', border: '1px solid rgba(251,113,133,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <Trash2 size={24} color="#fb7185" />
        </div>
        <div style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: 18, marginBottom: 10 }}>Clear All Lecture Data?</div>
        <div style={{ color: 'var(--text-muted)', fontSize: 13, lineHeight: 1.6, marginBottom: 24 }}>
          This will permanently delete <strong style={{ color: 'var(--text-primary)' }}>all lectures and attendance records</strong>.
          <br />Student registrations will NOT be affected.
          <br /><br />
          <span style={{ color: '#fb7185', fontWeight: 600 }}>This action cannot be undone.</span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={onCancel} disabled={loading}>
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              padding: '10px 20px', borderRadius: 8, border: '1px solid rgba(251,113,133,0.4)',
              background: 'rgba(251,113,133,0.12)', color: '#fb7185',
              fontFamily: 'Syne', fontWeight: 700, fontSize: 13, cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.6 : 1
            }}
          >
            <Trash2 size={14} />
            {loading ? 'Deleting...' : 'Yes, Delete All'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [stats,        setStats]        = useState(null)
  const [lectures,     setLectures]     = useState([])
  const [time,         setTime]         = useState(new Date())
  const [showConfirm,  setShowConfirm]  = useState(false)
  const [clearing,     setClearing]     = useState(false)
  const [clearResult,  setClearResult]  = useState(null)

  useEffect(() => {
    fetchData()
    const tick = setInterval(() => setTime(new Date()), 1000)
    const poll = setInterval(fetchData, 30000)
    return () => { clearInterval(tick); clearInterval(poll) }
  }, [])

  async function fetchData() {
    try {
      const [s, l] = await Promise.all([getDashboardStats(), getLectures({ status: 'completed' })])
      setStats(s.data)
      setLectures(l.data.slice(0, 6))
    } catch (e) {}
  }

  async function handleClearAll() {
    setClearing(true)
    try {
      const res = await axios.delete('http://localhost:8000/lectures/clear-all')
      setClearResult(res.data)
      setShowConfirm(false)
      fetchData()  // refresh dashboard stats
    } catch (e) {
      alert(e.response?.data?.detail || 'Failed to clear data')
    } finally {
      setClearing(false)
    }
  }

  const dateStr = time.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const timeStr = time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  return (
    <div className="page-enter" style={{ padding: '36px 32px' }}>

      {showConfirm && (
        <ConfirmModal
          onConfirm={handleClearAll}
          onCancel={() => setShowConfirm(false)}
          loading={clearing}
        />
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 }}>
        <div>
          <h1 style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: 28, margin: 0 }}>System Dashboard</h1>
          <div style={{ color: 'var(--text-muted)', marginTop: 4, fontSize: 14 }}>{dateStr}</div>
        </div>
        <div style={{ fontFamily: 'JetBrains Mono', fontSize: 22, color: 'var(--cyan)', background: 'var(--card-bg)', border: '1px solid var(--card-border)', padding: '10px 20px', borderRadius: 10 }}>
          {timeStr}
        </div>
      </div>

      {/* Stat Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
        <StatCard icon={Users}         label="Total Students"  value={stats?.total_students  ?? 0} color="cyan"    sub="Registered in system" />
        <StatCard icon={BookOpen}      label="Total Lectures"  value={stats?.total_lectures  ?? 0} color="emerald" sub="Completed lectures" />
        <StatCard icon={TrendingUp}    label="Avg Attendance"  value={`${stats?.overall_attendance ?? 0}%`} color="amber" sub="Across all lectures" />
        <StatCard icon={AlertTriangle} label="Below 75%"       value={stats?.low_attendance_count ?? 0} color="rose"  sub="Students need attention" />
      </div>

      {/* Recent + Alerts */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        <div className="card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
            <Activity size={16} color="var(--cyan)" />
            <span style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 12, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Recent Lectures</span>
          </div>
          {lectures.length === 0
            ? <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: '24px 0' }}>No lectures yet</div>
            : lectures.map(l => <LectureRow key={l.id} lecture={l} />)
          }
        </div>

        <div className="card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
            <AlertTriangle size={16} color="#fb7185" />
            <span style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 12, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Low Attendance Alert</span>
          </div>
          {(stats?.low_attendance_students ?? []).length === 0
            ? <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: '24px 0' }}>All students above 75% 🎉</div>
            : (stats?.low_attendance_students ?? []).map(s => (
              <div key={s.roll_no} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid rgba(34,211,238,0.05)' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{s.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'JetBrains Mono' }}>{s.roll_no}</div>
                </div>
                <div>
                  <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 18, color: '#fb7185', textAlign: 'right' }}>{s.percentage}%</div>
                  <div className="progress-bar" style={{ width: 80, marginTop: 4 }}>
                    <div className="progress-fill" style={{ width: `${s.percentage}%`, background: '#fb7185' }} />
                  </div>
                </div>
              </div>
            ))
          }
        </div>
      </div>

      {/* Danger Zone */}
      <div className="card" style={{ padding: 24, border: '1px solid rgba(251,113,133,0.2)', background: 'rgba(251,113,133,0.03)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 13, color: '#fb7185', letterSpacing: '0.5px', marginBottom: 4 }}>⚠ DANGER ZONE</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Permanently delete all lecture and attendance records. Student data is preserved.
            </div>
            {clearResult && (
              <div style={{ marginTop: 8, fontFamily: 'JetBrains Mono', fontSize: 12, color: '#34d399' }}>
                ✅ Deleted {clearResult.lectures_deleted} lectures and {clearResult.attendance_deleted} attendance records
              </div>
            )}
          </div>
          <button
            onClick={() => { setClearResult(null); setShowConfirm(true) }}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '10px 18px',
              borderRadius: 8, border: '1px solid rgba(251,113,133,0.4)',
              background: 'rgba(251,113,133,0.1)', color: '#fb7185',
              fontFamily: 'Syne', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              whiteSpace: 'nowrap', flexShrink: 0, marginLeft: 24
            }}
          >
            <Trash2 size={14} />
            Clear All Data
          </button>
        </div>
      </div>

    </div>
  )
}
