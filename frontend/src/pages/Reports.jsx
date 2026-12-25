import { useState, useEffect } from 'react'
import { BarChart3, Download, FileText, FileSpreadsheet, Filter, Edit3, Check, X, UserCheck, UserX } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { getReport, downloadPDF, downloadExcel, getLectures, getLectureAttendance } from '../api'
import axios from 'axios'

const BRANCHES  = ['Computer Engineering', 'Information Technology', 'Electronics', 'Mechanical', 'Civil', 'Electrical']
const SEMESTERS = ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8']
const API       = 'http://localhost:8000'

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div style={{ background: 'var(--bg-card-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 14px' }}>
      <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 13 }}>{d.name}</div>
      <div style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color: d.percentage >= 75 ? '#34d399' : d.percentage >= 60 ? '#fbbf24' : '#fb7185', marginTop: 4 }}>
        {d.percentage}% attendance
      </div>
    </div>
  )
}

// ── Manual Override Tab ────────────────────────────────────────────────────────
function ManualOverride() {
  const [lectures,        setLectures]        = useState([])
  const [selectedLecture, setSelectedLecture] = useState(null)
  const [attendance,      setAttendance]      = useState([])
  const [loading,         setLoading]         = useState(false)
  const [saving,          setSaving]          = useState({})   // { student_id: true/false }
  const [message,         setMessage]         = useState('')

  useEffect(() => { fetchLectures() }, [])

  async function fetchLectures() {
    try {
      const res = await getLectures({ status: 'completed' })
      setLectures(res.data)
    } catch (e) {}
  }

  async function fetchAttendance(lecture) {
    setSelectedLecture(lecture)
    setLoading(true)
    setMessage('')
    try {
      const res = await getLectureAttendance(lecture.id)
      setAttendance(res.data.records || [])
    } catch (e) {}
    finally { setLoading(false) }
  }

  async function toggleAttendance(student_id, student_name, current_status) {
    const new_status = !current_status
    setSaving(prev => ({ ...prev, [student_id]: true }))
    try {
      await axios.put(`${API}/lectures/${selectedLecture.id}/attendance/${student_id}?is_present=${new_status}`)

      // Update local state immediately
      setAttendance(prev => prev.map(r =>
        r.student_id === student_id
          ? { ...r, is_present: new_status, percentage: new_status ? 100.0 : 0.0 }
          : r
      ))
      setMessage(`✅ ${student_name} marked as ${new_status ? 'Present' : 'Absent'}`)
      setTimeout(() => setMessage(''), 3000)
    } catch (e) {
      setMessage(`❌ Failed to update: ${e.response?.data?.detail || e.message}`)
    } finally {
      setSaving(prev => ({ ...prev, [student_id]: false }))
    }
  }

  const presentCount = attendance.filter(r => r.is_present).length
  const absentCount  = attendance.filter(r => !r.is_present).length

  return (
    <div>
      {/* Lecture selector */}
      <div className="card" style={{ padding: 24, marginBottom: 20 }}>
        <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 14 }}>
          Select Lecture to Edit
        </div>
        {lectures.length === 0 ? (
          <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>No completed lectures found.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
            {lectures.map(l => (
              <div
                key={l.id}
                onClick={() => fetchAttendance(l)}
                style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '12px 16px', borderRadius: 8, cursor: 'pointer',
                  border: `1px solid ${selectedLecture?.id === l.id ? 'rgba(34,211,238,0.4)' : 'var(--border)'}`,
                  background: selectedLecture?.id === l.id ? 'rgba(34,211,238,0.06)' : 'transparent',
                  transition: 'all 0.15s'
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{l.subject}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    {l.teacher} · {l.branch} · {l.year}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontFamily: 'JetBrains Mono', fontSize: 11, color: 'var(--cyan)' }}>
                    {new Date(l.start_time).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </div>
                  <div style={{ fontFamily: 'JetBrains Mono', fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>
                    {l.duration_minutes?.toFixed(0)} mins
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Attendance editor */}
      {selectedLecture && (
        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 15 }}>{selectedLecture.subject}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                Click Present / Absent to toggle — changes save instantly
              </div>
            </div>
            <div style={{ display: 'flex', gap: 16 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 800, fontSize: 20, color: '#34d399' }}>{presentCount}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Present</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 800, fontSize: 20, color: '#fb7185' }}>{absentCount}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Absent</div>
              </div>
            </div>
          </div>

          {message && (
            <div style={{ padding: '10px 24px', background: message.startsWith('✅') ? 'rgba(52,211,153,0.08)' : 'rgba(251,113,133,0.08)', borderBottom: '1px solid var(--border)', fontFamily: 'JetBrains Mono', fontSize: 12, color: message.startsWith('✅') ? '#34d399' : '#fb7185' }}>
              {message}
            </div>
          )}

          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontFamily: 'JetBrains Mono', fontSize: 13 }}>Loading attendance...</div>
          ) : attendance.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>No attendance records for this lecture.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr><th>#</th><th>Name</th><th>Roll No</th><th>Time Detected</th><th>Percentage</th><th>Status</th><th>Override</th></tr>
              </thead>
              <tbody>
                {attendance.map((r, i) => (
                  <tr key={r.student_id || i}>
                    <td style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color: 'var(--text-dim)' }}>{i + 1}</td>
                    <td style={{ fontWeight: 600 }}>{r.student_name}</td>
                    <td><span style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color: 'var(--cyan)' }}>{r.roll_no}</span></td>
                    <td style={{ fontFamily: 'JetBrains Mono', fontSize: 12 }}>{Math.round(r.total_seen_seconds)}s</td>
                    <td>
                      <span style={{ fontFamily: 'JetBrains Mono', fontSize: 12, fontWeight: 700, color: r.percentage >= 70 ? '#34d399' : '#fb7185' }}>
                        {r.percentage?.toFixed(1)}%
                      </span>
                    </td>
                    <td>
                      <span className={r.is_present ? 'badge-present' : 'badge-absent'}>
                        {r.is_present ? 'Present' : 'Absent'}
                      </span>
                    </td>
                    <td>
                      <button
                        disabled={saving[r.student_id]}
                        onClick={() => toggleAttendance(r.student_id, r.student_name, r.is_present)}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 5,
                          padding: '5px 12px', borderRadius: 6, cursor: saving[r.student_id] ? 'not-allowed' : 'pointer',
                          border: `1px solid ${r.is_present ? 'rgba(251,113,133,0.3)' : 'rgba(52,211,153,0.3)'}`,
                          background: r.is_present ? 'rgba(251,113,133,0.08)' : 'rgba(52,211,153,0.08)',
                          color: r.is_present ? '#fb7185' : '#34d399',
                          fontFamily: 'Syne', fontWeight: 600, fontSize: 11,
                          opacity: saving[r.student_id] ? 0.5 : 1
                        }}
                      >
                        {saving[r.student_id]
                          ? '...'
                          : r.is_present
                            ? <><UserX size={12} /> Mark Absent</>
                            : <><UserCheck size={12} /> Mark Present</>
                        }
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}

// ── Main Reports Page ──────────────────────────────────────────────────────────
export default function Reports() {
  const [tab,     setTab]     = useState('reports')   // 'reports' | 'manual'
  const [filters, setFilters] = useState({ report_type: 'daily', subject: '', branch: '', year: '', min_percentage: '', max_percentage: '' })
  const [report,  setReport]  = useState(null)
  const [loading, setLoading] = useState(false)
  const [err,     setErr]     = useState('')

  function setF(key, val) { setFilters(prev => ({ ...prev, [key]: val })) }

  async function fetchReport() {
    setLoading(true); setErr('')
    try {
      const params = {}
      Object.entries(filters).forEach(([k, v]) => { if (v !== '') params[k] = v })
      const res = await getReport(params)
      setReport(res.data)
    } catch (e) { setErr(e.response?.data?.detail || 'Failed to generate report') }
    finally { setLoading(false) }
  }

  function buildParams() {
    const p = {}
    Object.entries(filters).forEach(([k, v]) => { if (v !== '') p[k] = v })
    return p
  }

  const pctColor    = (pct) => pct >= 75 ? '#34d399' : pct >= 60 ? '#fbbf24' : '#fb7185'
  const statusColor = (s)   => s?.includes('Good') ? '#34d399' : s?.includes('Low') ? '#fbbf24' : '#fb7185'

  return (
    <div className="page-enter" style={{ padding: '36px 32px' }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28 }}>
        <div>
          <div style={{ fontFamily: 'Syne', fontSize: 26, fontWeight: 800 }}>Attendance Reports</div>
          <div style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>Generate reports and manually override attendance</div>
        </div>
        {tab === 'reports' && report && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn-ghost" onClick={() => downloadPDF(buildParams())}><FileText size={14} /> Export PDF</button>
            <button className="btn-primary" onClick={() => downloadExcel(buildParams())}><FileSpreadsheet size={14} /> Export Excel</button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 10, padding: 4, width: 'fit-content' }}>
        {[
          { key: 'reports', label: '📊 Reports',         },
          { key: 'manual',  label: '✏️ Manual Override'  },
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key)} style={{
            padding: '8px 20px', borderRadius: 7, border: 'none', cursor: 'pointer',
            fontFamily: 'Syne', fontWeight: 700, fontSize: 12,
            background: tab === t.key ? 'rgba(34,211,238,0.12)' : 'transparent',
            color: tab === t.key ? 'var(--cyan)' : 'var(--text-muted)',
            transition: 'all 0.15s'
          }}>{t.label}</button>
        ))}
      </div>

      {/* ── Reports Tab ─────────────────────────────────────────────────────── */}
      {tab === 'reports' && (
        <>
          <div className="card" style={{ padding: '20px 24px', marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Filter size={14} color="var(--cyan)" />
              <span style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 12, letterSpacing: '0.5px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Report Filters</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr) repeat(2, 120px)', gap: 14, marginBottom: 16 }}>
              <div>
                <label className="form-label">Report Period</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  {['daily', 'weekly', 'monthly'].map(t => (
                    <button key={t} onClick={() => setF('report_type', t)} style={{
                      flex: 1, padding: '10px 0', borderRadius: 6, border: '1px solid',
                      fontFamily: 'Syne', fontWeight: 600, fontSize: 11, cursor: 'pointer', textTransform: 'uppercase',
                      background: filters.report_type === t ? 'rgba(34,211,238,0.12)' : 'transparent',
                      borderColor: filters.report_type === t ? 'rgba(34,211,238,0.4)' : 'var(--border)',
                      color: filters.report_type === t ? 'var(--cyan)' : 'var(--text-muted)',
                    }}>{t}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="form-label">Branch</label>
                <select className="input" value={filters.branch} onChange={e => setF('branch', e.target.value)}>
                  <option value="">All Branches</option>
                  {BRANCHES.map(b => <option key={b}>{b}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Semester</label>
                <select className="input" value={filters.year} onChange={e => setF('year', e.target.value)}>
                  <option value="">All Semesters</option>
                  {SEMESTERS.map(y => <option key={y}>{y}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Min %</label>
                <input className="input" type="number" placeholder="0" min="0" max="100" value={filters.min_percentage} onChange={e => setF('min_percentage', e.target.value)} />
              </div>
              <div>
                <label className="form-label">Max %</label>
                <input className="input" type="number" placeholder="100" min="0" max="100" value={filters.max_percentage} onChange={e => setF('max_percentage', e.target.value)} />
              </div>
            </div>
            <button className="btn-primary" onClick={fetchReport} disabled={loading}>
              <BarChart3 size={14} /> {loading ? 'Generating...' : 'Generate Report'}
            </button>
            {err && <div style={{ color: '#fb7185', fontSize: 12, marginTop: 8 }}>{err}</div>}
          </div>

          {report && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
                {[
                  { label: 'Period',         value: report.report_type?.toUpperCase(), color: '#22d3ee' },
                  { label: 'Total Lectures', value: report.total_lectures,             color: '#a78bfa' },
                  { label: 'Students',       value: report.total_students,             color: '#34d399' },
                  { label: 'Date Range',     value: `${report.date_range?.from} → ${report.date_range?.to}`, color: '#fbbf24' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="card" style={{ padding: '16px 20px' }}>
                    <div style={{ fontFamily: 'Syne', fontSize: 10, fontWeight: 600, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>{label}</div>
                    <div style={{ fontFamily: label === 'Date Range' ? 'JetBrains Mono' : 'Syne', fontSize: label === 'Date Range' ? 11 : 22, fontWeight: 800, color }}>{value}</div>
                  </div>
                ))}
              </div>

              {report.records?.length === 0 ? (
                <div className="card" style={{ padding: 40, textAlign: 'center' }}>
                  <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>No data found for selected filters.</div>
                </div>
              ) : (
                <>
                  <div className="card" style={{ padding: 24, marginBottom: 20 }}>
                    <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 13, color: 'var(--text-muted)', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 20 }}>Attendance Distribution</div>
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={report.records} margin={{ top: 0, right: 0, bottom: 20, left: 0 }}>
                        <XAxis dataKey="roll_no" tick={{ fontFamily: 'JetBrains Mono', fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={false} angle={-30} textAnchor="end" />
                        <YAxis domain={[0, 100]} tick={{ fontFamily: 'JetBrains Mono', fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={false} tickFormatter={v => `${v}%`} width={40} />
                        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(34,211,238,0.05)' }} />
                        <Bar dataKey="percentage" radius={[4, 4, 0, 0]}>
                          {report.records.map((r, i) => <Cell key={i} fill={pctColor(r.percentage)} fillOpacity={0.8} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="card" style={{ overflow: 'hidden' }}>
                    <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 13, color: 'var(--text-muted)', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                        Detailed Records — {report.records?.length} students
                      </span>
                      <div style={{ display: 'flex', gap: 16, fontSize: 12 }}>
                        <span style={{ color: '#34d399' }}>● ≥75% Good</span>
                        <span style={{ color: '#fbbf24' }}>● 60–74% Low</span>
                        <span style={{ color: '#fb7185' }}>● &lt;60% Critical</span>
                      </div>
                    </div>
                    <table className="data-table">
                      <thead>
                        <tr><th>#</th><th>Name</th><th>Roll No</th><th>Branch</th><th>Year</th><th>Lectures</th><th>Present</th><th>Absent</th><th>Attendance</th><th>Status</th></tr>
                      </thead>
                      <tbody>
                        {report.records.map((r, i) => (
                          <tr key={r.student_id}>
                            <td style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color: 'var(--text-dim)' }}>{i + 1}</td>
                            <td style={{ fontWeight: 600 }}>{r.name}</td>
                            <td><span style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color: 'var(--cyan)' }}>{r.roll_no}</span></td>
                            <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>{r.branch}</td>
                            <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>{r.year}</td>
                            <td style={{ fontFamily: 'JetBrains Mono', fontSize: 13, textAlign: 'center' }}>{r.total_lectures}</td>
                            <td style={{ fontFamily: 'JetBrains Mono', fontSize: 13, color: '#34d399', textAlign: 'center' }}>{r.present}</td>
                            <td style={{ fontFamily: 'JetBrains Mono', fontSize: 13, color: '#fb7185', textAlign: 'center' }}>{r.absent}</td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div className="progress-bar" style={{ width: 70 }}>
                                  <div className="progress-fill" style={{ width: `${r.percentage}%`, background: pctColor(r.percentage) }} />
                                </div>
                                <span style={{ fontFamily: 'JetBrains Mono', fontSize: 12, fontWeight: 700, color: pctColor(r.percentage) }}>{r.percentage}%</span>
                              </div>
                            </td>
                            <td><span style={{ fontFamily: 'JetBrains Mono', fontSize: 11, color: statusColor(r.status) }}>{r.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}

          {!report && !loading && (
            <div className="card" style={{ padding: 60, textAlign: 'center' }}>
              <BarChart3 size={40} color="var(--text-dim)" style={{ margin: '0 auto 16px' }} />
              <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 16, color: 'var(--text-muted)', marginBottom: 8 }}>No Report Generated Yet</div>
              <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>Select your filters above and click "Generate Report"</div>
            </div>
          )}
        </>
      )}

      {/* ── Manual Override Tab ──────────────────────────────────────────────── */}
      {tab === 'manual' && <ManualOverride />}
    </div>
  )
}
