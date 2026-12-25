import { useState, useEffect, useRef } from 'react'
import Webcam from 'react-webcam'
import { UserPlus, Trash2, Camera, Search, Filter, CheckCircle, AlertCircle, ChevronDown, X } from 'lucide-react'
import { getStudents, createStudent, deleteStudent, uploadPhotos } from '../api'

const BRANCHES = ['Computer Engineering', 'Information Technology', 'Electronics', 'Mechanical', 'Civil', 'Electrical']
const SEMESTERS = ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8']

// ── Enrollment Modal ──────────────────────────────────────────────────────────
function EnrollModal({ student, onClose, onDone }) {
  const webcamRef  = useRef(null)
  const [photos, setPhotos]   = useState([])   // base64 previews
  const [files, setFiles]     = useState([])   // File objects
  const [step, setStep]       = useState('capture')  // capture | processing | done | error
  const [msg, setMsg]         = useState('')
  const REQUIRED = 8

  const instructions = [
    'Face forward, eyes on camera',
    'Tilt head slightly left',
    'Tilt head slightly right',
    'Look up slightly',
    'Look down slightly',
    'Turn face left ~20°',
    'Turn face right ~20°',
    'Natural smile, forward',
  ]

  async function capturePhoto() {
    if (!webcamRef.current) return
    const imgSrc = webcamRef.current.getScreenshot()
    if (!imgSrc) return

    // Convert base64 to File object
    const res  = await fetch(imgSrc)
    const blob = await res.blob()
    const file = new File([blob], `photo_${photos.length}.jpg`, { type: 'image/jpeg' })

    setPhotos(prev => [...prev, imgSrc])
    setFiles(prev  => [...prev, file])
  }

  async function generateEmbedding() {
    setStep('processing')
    try {
      await uploadPhotos(student.id, files)
      setStep('done')
      setTimeout(onDone, 1500)
    } catch (e) {
      setStep('error')
      setMsg(e.response?.data?.detail || 'Embedding generation failed')
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 50,
      background: 'rgba(5,8,15,0.85)', backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center'
    }}>
      <div className="card" style={{ width: 680, padding: 32, position: 'relative' }}>
        <button onClick={onClose} style={{ position: 'absolute', top: 20, right: 20, background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
          <X size={20} />
        </button>

        <div style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: 18, marginBottom: 4 }}>Face Enrollment</div>
        <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 24 }}>
          Capturing for <span style={{ color: 'var(--cyan)' }}>{student.name}</span> ({student.roll_no}) — {photos.length}/{REQUIRED} photos
        </div>

        {step === 'capture' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
            {/* Camera */}
            <div>
              <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border)' }}>
                <Webcam ref={webcamRef} screenshotFormat="image/jpeg" width="100%" style={{ display: 'block', transform: 'scaleX(-1)' }} />
              </div>
              <div style={{ marginTop: 12, padding: '10px 14px', background: 'rgba(34,211,238,0.06)', borderRadius: 8, border: '1px solid rgba(34,211,238,0.15)', fontSize: 13, color: 'var(--cyan)', textAlign: 'center' }}>
                📍 {instructions[Math.min(photos.length, REQUIRED - 1)]}
              </div>
              <button
                className="btn-primary"
                style={{ marginTop: 12, width: '100%', justifyContent: 'center' }}
                onClick={capturePhoto}
                disabled={photos.length >= REQUIRED}
              >
                <Camera size={15} /> Capture Photo {photos.length + 1}/{REQUIRED}
              </button>
            </div>

            {/* Thumbnails */}
            <div>
              <div style={{ fontFamily: 'Syne', fontSize: 11, fontWeight: 600, letterSpacing: '0.8px', color: 'var(--text-muted)', marginBottom: 10, textTransform: 'uppercase' }}>
                Captured Photos
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {Array(REQUIRED).fill(null).map((_, i) => (
                  <div key={i} style={{
                    aspectRatio: '1', borderRadius: 6, overflow: 'hidden',
                    border: `1px solid ${photos[i] ? 'rgba(52,211,153,0.4)' : 'var(--border)'}`,
                    background: 'var(--bg-card-2)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}>
                    {photos[i]
                      ? <img src={photos[i]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <span style={{ fontFamily: 'JetBrains Mono', fontSize: 11, color: 'var(--text-dim)' }}>{i + 1}</span>
                    }
                  </div>
                ))}
              </div>

              {photos.length >= REQUIRED && (
                <button className="btn-primary" style={{ marginTop: 16, width: '100%', justifyContent: 'center', background: '#34d399', color: '#05080f' }} onClick={generateEmbedding}>
                  ✓ Generate Face Embedding
                </button>
              )}
              {photos.length > 0 && photos.length < REQUIRED && (
                <button className="btn-ghost" style={{ marginTop: 12, width: '100%', justifyContent: 'center', fontSize: 12 }} onClick={() => { setPhotos([]); setFiles([]) }}>
                  Retake All
                </button>
              )}
            </div>
          </div>
        )}

        {step === 'processing' && (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <div style={{ fontFamily: 'JetBrains Mono', color: 'var(--cyan)', fontSize: 14, marginBottom: 8 }}>Processing face embeddings...</div>
            <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Running InsightFace ArcFace model on {REQUIRED} photos</div>
          </div>
        )}

        {step === 'done' && (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <CheckCircle size={40} color="#34d399" style={{ margin: '0 auto 12px' }} />
            <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 16, color: '#34d399' }}>Enrollment Successful!</div>
            <div style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>Face embedding saved for {student.name}</div>
          </div>
        )}

        {step === 'error' && (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <AlertCircle size={40} color="#fb7185" style={{ margin: '0 auto 12px' }} />
            <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 16, color: '#fb7185' }}>Enrollment Failed</div>
            <div style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>{msg}</div>
            <button className="btn-ghost" style={{ marginTop: 16 }} onClick={() => setStep('capture')}>Try Again</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Add Student Modal ─────────────────────────────────────────────────────────
function AddModal({ onClose, onAdded }) {
  const [form, setForm] = useState({ name: '', roll_no: '', branch: BRANCHES[0], year: SEMESTERS[0] })
  const [err,  setErr]  = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit() {
    if (!form.name.trim() || !form.roll_no.trim()) { setErr('Name and Roll No are required'); return }
    setLoading(true)
    try {
      const res = await createStudent(form)
      onAdded(res.data.student)
    } catch (e) {
      setErr(e.response?.data?.detail || 'Failed to create student')
    } finally { setLoading(false) }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(5,8,15,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="card" style={{ width: 460, padding: 32, position: 'relative' }}>
        <button onClick={onClose} style={{ position: 'absolute', top: 20, right: 20, background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20} /></button>
        <div style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: 18, marginBottom: 24 }}>Register New Student</div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label className="form-label">Full Name *</label>
            <input className="input" placeholder="e.g. Rahul Sharma" value={form.name} onChange={e => setForm({...form, name: e.target.value})} />
          </div>
          <div>
            <label className="form-label">Roll Number *</label>
            <input className="input" placeholder="e.g. CE2301" value={form.roll_no} onChange={e => setForm({...form, roll_no: e.target.value})} />
          </div>
          <div>
            <label className="form-label">Branch</label>
            <select className="input" value={form.branch} onChange={e => setForm({...form, branch: e.target.value})}>
              {BRANCHES.map(b => <option key={b}>{b}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Semester</label>
            <select className="input" value={form.year} onChange={e => setForm({...form, year: e.target.value})}>
              {SEMESTERS.map(y => <option key={y}>{y}</option>)}
            </select>
          </div>
          {err && <div style={{ color: '#fb7185', fontSize: 13 }}>{err}</div>}
          <button className="btn-primary" style={{ marginTop: 4, justifyContent: 'center' }} onClick={handleSubmit} disabled={loading}>
            {loading ? 'Creating...' : 'Create Student'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main Students Page ────────────────────────────────────────────────────────
export default function Students() {
  const [students, setStudents]       = useState([])
  const [loading,  setLoading]        = useState(true)
  const [search,   setSearch]         = useState('')
  const [minPct,   setMinPct]         = useState('')
  const [maxPct,   setMaxPct]         = useState('')
  const [filterBranch, setFilterBranch] = useState('')
  const [showAdd,  setShowAdd]        = useState(false)
  const [enrollStudent, setEnrollStudent] = useState(null)

  useEffect(() => { fetchStudents() }, [minPct, maxPct, filterBranch])

  async function fetchStudents() {
    setLoading(true)
    try {
      const params = {}
      if (minPct)       params.min_percentage = minPct
      if (maxPct)       params.max_percentage = maxPct
      if (filterBranch) params.branch = filterBranch
      const res = await getStudents(params)
      setStudents(res.data)
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  async function handleDelete(id, name) {
    if (!confirm(`Delete ${name}? This cannot be undone.`)) return
    try { await deleteStudent(id); fetchStudents() }
    catch (e) { alert(e.response?.data?.detail || 'Delete failed') }
  }

  const filtered = students.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    s.roll_no.toLowerCase().includes(search.toLowerCase())
  )

  const pctColor = (pct) => {
    if (pct >= 75) return '#34d399'
    if (pct >= 60) return '#fbbf24'
    return '#fb7185'
  }

  return (
    <div className="page-enter" style={{ padding: '36px 32px' }}>
      {showAdd      && <AddModal onClose={() => setShowAdd(false)} onAdded={s => { setShowAdd(false); fetchStudents() }} />}
      {enrollStudent && <EnrollModal student={enrollStudent} onClose={() => setEnrollStudent(null)} onDone={() => { setEnrollStudent(null); fetchStudents() }} />}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28 }}>
        <div>
          <div style={{ fontFamily: 'Syne', fontSize: 26, fontWeight: 800 }}>Student Registry</div>
          <div style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>{students.length} students registered</div>
        </div>
        <button className="btn-primary" onClick={() => setShowAdd(true)}><UserPlus size={15} /> Register Student</button>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '16px 20px', marginBottom: 20, display: 'flex', gap: 14, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div style={{ flex: 2, minWidth: 200 }}>
          <label className="form-label">Search</label>
          <div style={{ position: 'relative' }}>
            <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
            <input className="input" style={{ paddingLeft: 34 }} placeholder="Name or roll number..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 130 }}>
          <label className="form-label">Branch</label>
          <select className="input" value={filterBranch} onChange={e => setFilterBranch(e.target.value)}>
            <option value="">All Branches</option>
            {BRANCHES.map(b => <option key={b}>{b}</option>)}
          </select>
        </div>
        <div style={{ minWidth: 110 }}>
          <label className="form-label">Min Attendance %</label>
          <input className="input" type="number" min="0" max="100" placeholder="0" value={minPct} onChange={e => setMinPct(e.target.value)} />
        </div>
        <div style={{ minWidth: 110 }}>
          <label className="form-label">Max Attendance %</label>
          <input className="input" type="number" min="0" max="100" placeholder="100" value={maxPct} onChange={e => setMaxPct(e.target.value)} />
        </div>
        {(minPct || maxPct || filterBranch || search) && (
          <button className="btn-ghost" onClick={() => { setMinPct(''); setMaxPct(''); setFilterBranch(''); setSearch('') }}>
            <X size={13} /> Clear
          </button>
        )}
      </div>

      {/* Table */}
      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontFamily: 'JetBrains Mono', fontSize: 13 }}>Loading students...</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            {search || minPct || maxPct ? 'No students match your filters' : 'No students registered yet. Click "Register Student" to add one.'}
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Roll No</th>
                <th>Branch</th>
                <th>Year</th>
                <th>Attendance</th>
                <th>Face Data</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(s => (
                <tr key={s.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{s.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>ID #{s.id}</div>
                  </td>
                  <td><span style={{ fontFamily: 'JetBrains Mono', fontSize: 13, color: 'var(--cyan)' }}>{s.roll_no}</span></td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>{s.branch}</td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>{s.year}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div className="progress-bar" style={{ width: 60 }}>
                        <div className="progress-fill" style={{ width: `${s.avg_attendance}%`, background: pctColor(s.avg_attendance) }} />
                      </div>
                      <span style={{ fontFamily: 'JetBrains Mono', fontSize: 13, fontWeight: 600, color: pctColor(s.avg_attendance) }}>
                        {s.avg_attendance}%
                      </span>
                    </div>
                  </td>
                  <td>
                    {s.has_embedding
                      ? <span className="badge-present">✓ Enrolled</span>
                      : <span className="badge-warning">⚠ Missing</span>
                    }
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        style={{ background: 'rgba(34,211,238,0.1)', border: '1px solid rgba(34,211,238,0.2)', borderRadius: 6, padding: '6px 12px', color: 'var(--cyan)', fontSize: 12, fontFamily: 'Syne', fontWeight: 600, cursor: 'pointer' }}
                        onClick={() => setEnrollStudent(s)}
                      >
                        <Camera size={12} style={{ display: 'inline', marginRight: 5 }} />
                        {s.has_embedding ? 'Re-enroll' : 'Enroll'}
                      </button>
                      <button
                        style={{ background: 'rgba(251,113,133,0.08)', border: '1px solid rgba(251,113,133,0.2)', borderRadius: 6, padding: '6px 10px', color: '#fb7185', cursor: 'pointer' }}
                        onClick={() => handleDelete(s.id, s.name)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
