import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Sidebar    from './components/Sidebar'
import LoginGate  from './components/LoginGate'
import Dashboard  from './pages/Dashboard'
import Students   from './pages/Students'
import LiveMonitor from './pages/LiveMonitor'
import Timetable  from './pages/Timetable'
import Reports    from './pages/Reports'

export default function App() {
  return (
    <LoginGate>
    <BrowserRouter>
      <div className="bg-grid" style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-primary)' }}>
        <Sidebar />
        <main style={{ flex: 1, overflow: 'auto', minHeight: '100vh' }}>
          <Routes>
            <Route path="/"          element={<Dashboard />}   />
            <Route path="/students"  element={<Students />}    />
            <Route path="/monitor"   element={<LiveMonitor />} />
            <Route path="/timetable" element={<Timetable />}   />
            <Route path="/reports"   element={<Reports />}     />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
    </LoginGate>
  )
}
