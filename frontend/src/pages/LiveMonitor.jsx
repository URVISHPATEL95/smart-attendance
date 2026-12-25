import { useState, useEffect, useRef } from 'react'
import { Play, Square, Users, Wifi, WifiOff, CheckCircle, VideoOff } from 'lucide-react'
import { getOngoingLecture, startLecture, stopLecture } from '../api'

const BRANCHES = ['Computer Engineering', 'Information Technology', 'Electronics', 'Mechanical', 'Civil', 'Electrical']
const SEMESTERS = ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8']

export default function LiveMonitor() {
  const wsRef             = useRef(null)
  const timerRef          = useRef(null)
  const [frame,           setFrame]          = useState(null)
  const [wsStatus,        setWsStatus]       = useState('disconnected')
  const [lectureStatus,   setLectureStatus]  = useState('idle')
  const [ongoingLecture,  setOngoingLecture] = useState(null)
  const [detections,      setDetections]     = useState([])
  const [activeStudents,  setActiveStudents] = useState({})
  const [elapsed,         setElapsed]        = useState(0)
  const [form,            setForm]           = useState({ subject: '', teacher: '', branch: BRANCHES[0], year: SEMESTERS[0], classroom: '' })
  const [formErr,         setFormErr]        = useState('')
  const [lastReport,      setLastReport]     = useState(null)
  const [cameraType,      setCameraType]     = useState('')

  useEffect(() => {
    checkOngoing()
    // Pick up lectures the timetable starts or stops while this page is open
    const poll = setInterval(syncWithSchedule, 15000)
    return () => { clearInterval(poll); disconnectWS(); clearInterval(timerRef.current) }
  }, [])

  async function syncWithSchedule() {
    try {
      const res = await getOngoingLecture()
      if (res.data.ongoing && !wsRef.current) {
        checkOngoing()
      } else if (!res.data.ongoing && wsRef.current) {
        disconnectWS()
        clearInterval(timerRef.current)
        setOngoingLecture(null)
        setLectureStatus('idle')
      }
    } catch (e) {}
  }

  async function checkOngoing() {
    try {
      const res = await getOngoingLecture()
      if (res.data.ongoing) {
        setOngoingLecture(res.data.lecture)
        setLectureStatus('ongoing')
        connectWebSocket(res.data.lecture.id, true)
        startTimer(new Date(res.data.lecture.start_time))
      }
    } catch (e) {}
  }

  function connectWebSocket(lectureId = null, autoStart = false) {
    if (wsRef.current) wsRef.current.close()
    setWsStatus('connecting')
    setFrame(null)

    const ws = new WebSocket('ws://localhost:8000/camera/ws')
    wsRef.current = ws

    ws.onopen = () => {
      setWsStatus('connected')
      if (autoStart && lectureId) {
        ws.send(JSON.stringify({ action: 'start_lecture', lecture_id: lectureId }))
      }
    }

    ws.onmessage = (e) => {
      const data = JSON.parse(e.data)
      if (data.type === 'camera_info') setCameraType(data.camera_type)
      if (data.frame)           setFrame(`data:image/jpeg;base64,${data.frame}`)
      if (data.detections)      setDetections(data.detections)
      if (data.active_students) setActiveStudents(data.active_students)
    }

    ws.onclose = () => { setWsStatus('disconnected'); setFrame(null) }
    ws.onerror = () => { setWsStatus('disconnected'); setFrame(null) }
  }

  function disconnectWS() {
    if (wsRef.current) {
      // Tell backend to stop everything cleanly
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ action: 'stop' }))
      }
      wsRef.current.close()
      wsRef.current = null
    }
    setFrame(null)
    setWsStatus('disconnected')
    setCameraType('')
  }

  function startTimer(fromTime = new Date()) {
    clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - fromTime.getTime()) / 1000))
    }, 1000)
  }

  async function handleStart() {
    if (!form.subject.trim() || !form.teacher.trim()) { setFormErr('Subject and Teacher are required'); return }
    setFormErr('')
    try {
      const res     = await startLecture(form)
      const lecture = res.data.lecture
      setOngoingLecture(lecture)
      setLectureStatus('ongoing')
      setActiveStudents({})
      setDetections([])
      setElapsed(0)
      setLastReport(null)

      const ws = wsRef.current
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ action: 'start_lecture', lecture_id: lecture.id }))
      } else {
        connectWebSocket(lecture.id, true)
      }
      startTimer()
    } catch (e) {
      setFormErr(e.response?.data?.detail || 'Failed to start lecture')
    }
  }

  async function handleStop() {
    if (!ongoingLecture) return
    setLectureStatus('ending')
    try {
      // 1. Tell WebSocket to stop face engine (stops detection thread)
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ action: 'stop_lecture' }))
      }

      // 2. Small delay to let final detections flush to DB
      await new Promise(r => setTimeout(r, 800))

      // 3. Stop the lecture — response already contains full attendance_summary
      const res = await stopLecture(ongoingLecture.id)
      setLastReport(res.data)

      // 4. Disconnect camera — close WebSocket completely
      disconnectWS()

      setLectureStatus('idle')
      setOngoingLecture(null)
      setDetections([])
      clearInterval(timerRef.current)
    } catch (e) {
      alert('Failed to stop lecture: ' + (e.response?.data?.detail || e.message))
      setLectureStatus('ongoing')
    }
  }

  function formatTime(secs) {
    const h = Math.floor(secs / 3600)
    const m = Math.floor((secs % 3600) / 60)
    const s = secs % 60
    if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
    return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
  }

  const pctColor = (pct) => pct >= 70 ? '#34d399' : pct >= 50 ? '#fbbf24' : '#fb7185'
  const isOngoing = lectureStatus === 'ongoing'

  return (
    <div className="page-enter" style={{ padding: '36px 32px' }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28 }}>
        <div>
          <div style={{ fontFamily: 'Syne', fontSize: 26, fontWeight: 800 }}>Live Monitor</div>
          <div style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>
            Real-time face detection and attendance tracking
            {cameraType && <span style={{ color: 'var(--cyan)', marginLeft: 8 }}>· {cameraType}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: wsStatus === 'connected' ? '#34d399' : wsStatus === 'connecting' ? '#fbbf24' : '#64748b' }} />
          <span style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color: 'var(--text-muted)' }}>
            {wsStatus === 'connected' ? 'Camera Connected' : wsStatus === 'connecting' ? 'Connecting...' : 'Camera Offline'}
          </span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20 }}>

        {/* Left — Camera + Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* Camera Feed */}
          <div className="card" style={{ padding: 0, overflow: 'hidden', aspectRatio: '4/3', position: 'relative', background: '#030508' }}>
            {frame
              ? <img src={frame} alt="Live feed" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 12 }}>
                  <VideoOff size={32} color="var(--text-dim)" />
                  <div style={{ fontFamily: 'JetBrains Mono', color: 'var(--text-dim)', fontSize: 13 }}>
                    {wsStatus === 'connecting' ? 'Connecting to camera...' : 'Camera feed will appear here'}
                  </div>
                </div>
              )
            }

            {/* LIVE badge */}
            {isOngoing && (
              <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(5,8,15,0.8)', padding: '4px 10px', borderRadius: 20, border: '1px solid rgba(251,113,133,0.4)' }}>
                <div className="live-dot" />
                <span style={{ fontFamily: 'Syne', fontSize: 11, fontWeight: 700, color: '#fb7185', letterSpacing: '1px' }}>LIVE</span>
              </div>
            )}

            {/* Timer */}
            {isOngoing && (
              <div style={{ position: 'absolute', top: 12, right: 12, fontFamily: 'JetBrains Mono', fontSize: 18, color: 'var(--cyan)', background: 'rgba(5,8,15,0.8)', padding: '4px 12px', borderRadius: 8 }}>
                {formatTime(elapsed)}
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="card" style={{ padding: 20 }}>
            {!isOngoing ? (
              <div>
                <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 13, letterSpacing: '0.5px', marginBottom: 16, color: 'var(--text-muted)' }}>START NEW LECTURE</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                  <div>
                    <label className="form-label">Subject *</label>
                    <input className="input" placeholder="e.g. Machine Learning" value={form.subject} onChange={e => setForm({...form, subject: e.target.value})} />
                  </div>
                  <div>
                    <label className="form-label">Teacher *</label>
                    <input className="input" placeholder="e.g. Prof. Sharma" value={form.teacher} onChange={e => setForm({...form, teacher: e.target.value})} />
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
                </div>
                {formErr && <div style={{ color: '#fb7185', fontSize: 12, marginBottom: 10 }}>{formErr}</div>}
                <div style={{ display: 'flex', gap: 10 }}>
                  {wsStatus === 'disconnected'
                    ? <button className="btn-ghost" onClick={() => connectWebSocket()}><Wifi size={14} /> Connect Camera</button>
                    : <button className="btn-ghost" onClick={disconnectWS}><WifiOff size={14} /> Disconnect</button>
                  }
                  <button className="btn-primary" style={{ background: '#34d399', flex: 1, justifyContent: 'center' }} onClick={handleStart}>
                    <Play size={14} /> Start Lecture
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 15 }}>{ongoingLecture?.subject}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                    {ongoingLecture?.teacher} · {ongoingLecture?.branch} · {ongoingLecture?.year}{ongoingLecture?.classroom ? ` · ${ongoingLecture.classroom}` : ''}
                  </div>
                </div>
                <button className="btn-danger" onClick={handleStop} disabled={lectureStatus === 'ending'}>
                  <Square size={14} /> {lectureStatus === 'ending' ? 'Stopping...' : 'Stop Lecture'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* In frame now */}
          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Users size={14} color="var(--cyan)" />
              <span style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 12, letterSpacing: '0.5px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>In Frame Now</span>
              <span style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color: 'var(--cyan)', marginLeft: 'auto' }}>{detections.length}</span>
            </div>
            {detections.length === 0
              ? <div style={{ fontSize: 12, color: 'var(--text-dim)', textAlign: 'center', padding: '12px 0' }}>No faces detected</div>
              : detections.map((d, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13, color: d.student_id ? 'var(--text-primary)' : '#fb7185' }}>{d.name}</div>
                    {d.roll_no && <div style={{ fontFamily: 'JetBrains Mono', fontSize: 11, color: 'var(--text-muted)' }}>{d.roll_no}</div>}
                  </div>
                  <div style={{ fontFamily: 'JetBrains Mono', fontSize: 11, color: 'var(--text-muted)' }}>{(d.score * 100).toFixed(0)}%</div>
                </div>
              ))
            }
          </div>

          {/* Detected this lecture */}
          <div className="card" style={{ padding: 20, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <CheckCircle size={14} color="#34d399" />
              <span style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 12, letterSpacing: '0.5px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Detected This Lecture</span>
              <span style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color: '#34d399', marginLeft: 'auto' }}>{Object.keys(activeStudents).length}</span>
            </div>
            {Object.keys(activeStudents).length === 0
              ? <div style={{ fontSize: 12, color: 'var(--text-dim)', textAlign: 'center', padding: '12px 0' }}>
                  {isOngoing ? 'Waiting for detections...' : 'No lecture running'}
                </div>
              : Object.entries(activeStudents).map(([id, name]) => (
                <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#34d399', flexShrink: 0 }} />
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{name}</span>
                </div>
              ))
            }
          </div>
        </div>
      </div>

      {/* Attendance Report after stop */}
      {lastReport && (
        <div className="card" style={{ marginTop: 24, padding: 28 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 16 }}>📋 Attendance Report</div>
            <div style={{ display: 'flex', gap: 20 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: 24, color: '#34d399' }}>{lastReport.attendance_summary?.present ?? 0}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Present</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: 24, color: '#fb7185' }}>{lastReport.attendance_summary?.absent ?? 0}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Absent</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: 24, color: 'var(--cyan)' }}>{lastReport.duration_minutes?.toFixed(1)}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Minutes</div>
              </div>
            </div>
          </div>
          <table className="data-table">
            <thead>
              <tr><th>Name</th><th>Roll No</th><th>Time Seen</th><th>Attendance</th><th>Status</th></tr>
            </thead>
            <tbody>
              {(lastReport.attendance_summary?.details ?? []).map((r, i) => (
                <tr key={i}>
                  <td style={{ fontWeight: 600 }}>{r.student_name}</td>
                  <td><span style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color: 'var(--cyan)' }}>{r.roll_no}</span></td>
                  <td style={{ fontFamily: 'JetBrains Mono', fontSize: 12 }}>{r.total_seen_seconds}s</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div className="progress-bar" style={{ width: 60 }}>
                        <div className="progress-fill" style={{ width: `${r.percentage}%`, background: pctColor(r.percentage) }} />
                      </div>
                      <span style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color: pctColor(r.percentage), fontWeight: 600 }}>{r.percentage}%</span>
                    </div>
                  </td>
                  <td><span className={r.is_present ? 'badge-present' : 'badge-absent'}>{r.is_present ? 'Present' : 'Absent'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
