import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Users, Video, CalendarDays, BarChart3, Cpu } from 'lucide-react'

const navItems = [
  { to: '/',          icon: LayoutDashboard, label: 'Dashboard'    },
  { to: '/students',  icon: Users,           label: 'Students'     },
  { to: '/monitor',   icon: Video,           label: 'Live Monitor' },
  { to: '/timetable', icon: CalendarDays,    label: 'Timetable'    },
  { to: '/reports',   icon: BarChart3,       label: 'Reports'      },
]

export default function Sidebar() {
  return (
    <aside style={{
      width: '220px', minHeight: '100vh', flexShrink: 0,
      background: 'var(--bg-card)',
      borderRight: '1px solid var(--border)',
      display: 'flex', flexDirection: 'column',
      position: 'sticky', top: 0, height: '100vh'
    }}>
      {/* Logo */}
      <div style={{ padding: '28px 20px 24px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: 36, height: 36, borderRadius: 8,
            background: 'rgba(34,211,238,0.15)',
            border: '1px solid rgba(34,211,238,0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <Cpu size={18} color="var(--cyan)" />
          </div>
          <div>
            <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.2 }}>SMART</div>
            <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 13, color: 'var(--cyan)', lineHeight: 1.2 }}>ATTENDANCE</div>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} end={to === '/'} style={({ isActive }) => ({
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 12px', borderRadius: 8,
            textDecoration: 'none',
            fontFamily: 'Syne', fontWeight: 600, fontSize: 13,
            letterSpacing: '0.3px',
            color: isActive ? 'var(--cyan)' : 'var(--text-muted)',
            background: isActive ? 'rgba(34,211,238,0.08)' : 'transparent',
            border: `1px solid ${isActive ? 'rgba(34,211,238,0.2)' : 'transparent'}`,
            transition: 'all 0.15s',
          })}>
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Version tag */}
      <div style={{ padding: '16px 20px', borderTop: '1px solid var(--border)' }}>
        <div style={{ fontFamily: 'JetBrains Mono', fontSize: 10, color: 'var(--text-dim)', letterSpacing: '0.5px' }}>
          v1.0.0 · ArcFace + DeepSORT
        </div>
      </div>
    </aside>
  )
}
