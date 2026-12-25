import { useState, useEffect } from 'react'
import { Plus, Trash2, Edit2, ToggleLeft, ToggleRight, X, Users } from 'lucide-react'
import { getTimetable, createSlot, updateSlot, deleteSlot, deleteDay, toggleSlot } from '../api'

const DAYS      = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const BRANCHES  = ['Computer Engineering', 'Information Technology', 'Electronics', 'Mechanical', 'Civil', 'Electrical']
const SEMESTERS = ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8']

const DAY_COLORS = {
  Monday: '#22d3ee', Tuesday: '#34d399', Wednesday: '#a78bfa',
  Thursday: '#fbbf24', Friday: '#fb7185', Saturday: '#f97316'
}

// ── Branch Multi-Select ────────────────────────────────────────────────────────
function BranchSelector({ selected, onChange }) {
  const allSelected = selected.length === BRANCHES.length

  function toggle(branch) {
    if (selected.includes(branch))
      onChange(selected.filter(b => b !== branch))
    else
      onChange([...selected, branch])
  }

  function toggleAll() {
    onChange(allSelected ? [] : [...BRANCHES])
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <label className="form-label" style={{ margin: 0 }}>Branches *</label>
        <button type="button" onClick={toggleAll} style={{ background: 'none', border: 'none', color: 'var(--cyan)', fontSize: 11, cursor: 'pointer', fontFamily: 'Syne', fontWeight: 600 }}>
          {allSelected ? 'Deselect All' : 'Select All'}
        </button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {BRANCHES.map(b => {
          const active = selected.includes(b)
          return (
            <button
              key={b} type="button"
              onClick={() => toggle(b)}
              style={{
                padding: '5px 10px', borderRadius: 6, fontSize: 11, fontFamily: 'Syne', fontWeight: 600,
                cursor: 'pointer', border: `1px solid ${active ? 'var(--cyan)' : 'var(--border)'}`,
                background: active ? 'rgba(34,211,238,0.12)' : 'transparent',
                color: active ? 'var(--cyan)' : 'var(--text-muted)',
                transition: 'all 0.15s'
              }}
            >
              {b}
            </button>
          )
        })}
      </div>
      {selected.length > 0 && (
        <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-muted)' }}>
          {selected.length === 1 ? '1 branch' : `${selected.length} branches combined`}
          {selected.length > 1 && <span style={{ color: '#fbbf24', marginLeft: 6 }}>⚡ Combined lecture</span>}
        </div>
      )}
    </div>
  )
}

// ── Slot Modal ─────────────────────────────────────────────────────────────────
function SlotModal({ slot, onClose, onSaved }) {
  const isEdit = !!slot?.id

  const [form, setForm] = useState(() => {
    if (slot?.id) {
      return {
        ...slot,
        branches: slot.branches || (slot.branch ? slot.branch.split(',').map(b => b.trim()) : [BRANCHES[0]])
      }
    }
    return {
      subject: '', teacher: '', branches: [BRANCHES[0]], year: SEMESTERS[0],
      day: slot?.day || 'Monday', start_time: '09:00', end_time: '10:00', classroom: ''
    }
  })

  const [err,     setErr]     = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSave() {
    if (!form.subject.trim())        { setErr('Subject is required'); return }
    if (!form.teacher.trim())        { setErr('Teacher is required'); return }
    if (form.branches.length === 0)  { setErr('Select at least one branch'); return }
    if (form.start_time >= form.end_time) { setErr('End time must be after start time'); return }
    setLoading(true)
    setErr('')
    try {
      const payload = { ...form, branches: form.branches }
      if (isEdit) await updateSlot(slot.id, payload)
      else        await createSlot(payload)
      onSaved()
    } catch (e) {
      setErr(e.response?.data?.detail || e.message || 'Failed to save slot')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(5,8,15,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="card" style={{ width: 520, padding: 32, position: 'relative', maxHeight: '90vh', overflowY: 'auto' }}>
        <button onClick={onClose} style={{ position: 'absolute', top: 20, right: 20, background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20} /></button>
        <div style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: 18, marginBottom: 24 }}>{isEdit ? 'Edit Slot' : 'Add New Slot'}</div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Branch multi-select */}
          <BranchSelector selected={form.branches} onChange={v => setForm({...form, branches: v})} />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label className="form-label">Subject *</label>
              <input className="input" placeholder="e.g. Mathematics" value={form.subject} onChange={e => setForm({...form, subject: e.target.value})} />
            </div>
            <div>
              <label className="form-label">Teacher *</label>
              <input className="input" placeholder="e.g. Prof. Mehta" value={form.teacher} onChange={e => setForm({...form, teacher: e.target.value})} />
            </div>
            <div>
              <label className="form-label">Semester</label>
              <select className="input" value={form.year} onChange={e => setForm({...form, year: e.target.value})}>
                {SEMESTERS.map(y => <option key={y}>{y}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Day</label>
              <select className="input" value={form.day} onChange={e => setForm({...form, day: e.target.value})}>
                {DAYS.map(d => <option key={d}>{d}</option>)}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label className="form-label">Start</label>
                <input className="input" type="time" value={form.start_time} onChange={e => setForm({...form, start_time: e.target.value})} />
              </div>
              <div>
                <label className="form-label">End</label>
                <input className="input" type="time" value={form.end_time} onChange={e => setForm({...form, end_time: e.target.value})} />
              </div>
            </div>
            <div>
              <label className="form-label">Classroom</label>
              <input className="input" placeholder="e.g. Room 301, Lab 2" value={form.classroom || ''} onChange={e => setForm({...form, classroom: e.target.value})} />
            </div>
          </div>

          {err && <div style={{ color: '#fb7185', fontSize: 12, padding: '8px 12px', background: 'rgba(251,113,133,0.08)', borderRadius: 6, border: '1px solid rgba(251,113,133,0.2)' }}>{err}</div>}

          <button className="btn-primary" style={{ justifyContent: 'center' }} onClick={handleSave} disabled={loading}>
            {loading ? 'Saving...' : isEdit ? 'Update Slot' : 'Add to Timetable'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main Page ──────────────────────────────────────────────────────────────────
export default function Timetable() {
  const [weekly,        setWeekly]        = useState({})
  const [loading,       setLoading]       = useState(true)
  const [showModal,     setShowModal]     = useState(false)
  const [editSlot,      setEditSlot]      = useState(null)
  const [filterBranch,  setFilterBranch]  = useState('')
  const [filterSemester,setFilterSemester]= useState('')

  useEffect(() => { fetchTimetable() }, [filterBranch, filterSemester])

  async function fetchTimetable() {
    setLoading(true)
    try {
      const params = {}
      if (filterBranch)   params.branch = filterBranch
      if (filterSemester) params.year   = filterSemester
      const res = await getTimetable(params)
      setWeekly(res.data.weekly_timetable)
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  async function handleDelete(id, subject) {
    if (!confirm(`Delete "${subject}"?`)) return
    try { await deleteSlot(id); fetchTimetable() }
    catch (e) { alert(e.response?.data?.detail || 'Delete failed') }
  }

  async function handleDeleteDay(day) {
    if (!confirm(`Delete ALL slots for ${day}?`)) return
    try { await deleteDay(day); fetchTimetable() }
    catch (e) { alert(e.response?.data?.detail || 'Delete failed') }
  }

  async function handleToggle(id) {
    try { await toggleSlot(id); fetchTimetable() }
    catch (e) { alert('Toggle failed') }
  }

  const totalSlots = Object.values(weekly).reduce((acc, slots) => acc + slots.length, 0)

  return (
    <div className="page-enter" style={{ padding: '36px 32px' }}>
      {(showModal || editSlot) && (
        <SlotModal
          slot={editSlot}
          onClose={() => { setShowModal(false); setEditSlot(null) }}
          onSaved={() => { setShowModal(false); setEditSlot(null); fetchTimetable() }}
        />
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28 }}>
        <div>
          <div style={{ fontFamily: 'Syne', fontSize: 26, fontWeight: 800 }}>Weekly Timetable</div>
          <div style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>{totalSlots} scheduled slots</div>
        </div>
        <button className="btn-primary" onClick={() => { setEditSlot(null); setShowModal(true) }}><Plus size={15} /> Add Slot</button>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '14px 20px', marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div style={{ flex: 1 }}>
          <label className="form-label">Filter by Branch</label>
          <select className="input" value={filterBranch} onChange={e => setFilterBranch(e.target.value)}>
            <option value="">All Branches</option>
            {BRANCHES.map(b => <option key={b}>{b}</option>)}
          </select>
        </div>
        <div style={{ flex: 1 }}>
          <label className="form-label">Filter by Semester</label>
          <select className="input" value={filterSemester} onChange={e => setFilterSemester(e.target.value)}>
            <option value="">All Semesters</option>
            {SEMESTERS.map(y => <option key={y}>{y}</option>)}
          </select>
        </div>
        {(filterBranch || filterSemester) && (
          <button className="btn-ghost" onClick={() => { setFilterBranch(''); setFilterSemester('') }}><X size={13} /> Clear</button>
        )}
      </div>

      {/* Weekly Grid */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', fontFamily: 'JetBrains Mono', fontSize: 13 }}>Loading timetable...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {DAYS.map(day => {
            const slots = weekly[day] || []
            const color = DAY_COLORS[day]
            return (
              <div key={day} className="card" style={{ overflow: 'hidden' }}>
                {/* Day Header */}
                <div style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '14px 20px', borderBottom: slots.length > 0 ? '1px solid var(--border)' : 'none',
                  background: `linear-gradient(90deg, rgba(${color === '#22d3ee' ? '34,211,238' : color === '#34d399' ? '52,211,153' : color === '#a78bfa' ? '167,139,250' : color === '#fbbf24' ? '251,191,36' : color === '#fb7185' ? '251,113,133' : '249,115,22'},0.06) 0%, transparent 100%)`
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ width: 3, height: 20, borderRadius: 2, background: color }} />
                    <span style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 14 }}>{day}</span>
                    <span style={{ fontFamily: 'JetBrains Mono', fontSize: 11, color: 'var(--text-dim)' }}>{slots.length} slot{slots.length !== 1 ? 's' : ''}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {slots.length > 0 && (
                      <button onClick={() => handleDeleteDay(day)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', fontSize: 11, fontFamily: 'Syne', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Trash2 size={12} /> Clear Day
                      </button>
                    )}
                    <button onClick={() => { setEditSlot({ day }); setShowModal(true) }} style={{ background: 'none', border: 'none', color, cursor: 'pointer', fontSize: 11, fontFamily: 'Syne', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Plus size={12} /> Add
                    </button>
                  </div>
                </div>

                {/* Slots */}
                {slots.length > 0 && (
                  <div style={{ padding: '10px 20px', display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    {slots.map(slot => (
                      <div key={slot.id} style={{
                        display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 8,
                        background: slot.is_active ? 'rgba(34,211,238,0.05)' : 'rgba(100,116,139,0.05)',
                        border: `1px solid ${slot.is_active ? (slot.is_combined ? 'rgba(251,191,36,0.3)' : 'rgba(34,211,238,0.15)') : 'var(--border)'}`,
                        opacity: slot.is_active ? 1 : 0.5, minWidth: 300
                      }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontWeight: 600, fontSize: 13 }}>{slot.subject}</span>
                            {/* Combined badge */}
                            {slot.is_combined && (
                              <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 10, fontFamily: 'Syne', fontWeight: 700, color: '#fbbf24', background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.3)', padding: '1px 6px', borderRadius: 10 }}>
                                <Users size={9} /> COMBINED
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                            {slot.teacher}
                            {slot.classroom && <span style={{ color: 'var(--cyan)', marginLeft: 6 }}>· {slot.classroom}</span>}
                          </div>
                          {/* Branch tags */}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
                            {(slot.branches || [slot.branch]).map(b => (
                              <span key={b} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 8, background: 'rgba(100,116,139,0.15)', color: 'var(--text-muted)', fontFamily: 'Syne' }}>{b}</span>
                            ))}
                          </div>
                        </div>
                        <div style={{ fontFamily: 'JetBrains Mono', fontSize: 12, color, whiteSpace: 'nowrap' }}>
                          {slot.start_time} – {slot.end_time}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => handleToggle(slot.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: slot.is_active ? '#34d399' : 'var(--text-dim)' }} title={slot.is_active ? 'Disable' : 'Enable'}>
                            {slot.is_active ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                          </button>
                          <button onClick={() => { setEditSlot(slot); setShowModal(true) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                            <Edit2 size={14} />
                          </button>
                          <button onClick={() => handleDelete(slot.id, slot.subject)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#fb7185' }}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {slots.length === 0 && (
                  <div style={{ padding: '14px 20px' }}>
                    <div style={{ fontSize: 12, color: 'var(--text-dim)', fontFamily: 'JetBrains Mono' }}>No lectures scheduled</div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
