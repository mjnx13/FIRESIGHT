import { NavLink } from 'react-router-dom';
import ConsoleIcon from '../common/ConsoleIcon';

const menus = [
  { path: '/overview', label: 'Overview', description: '종합 관제', icon: 'overview' },
  { path: '/monitoring', label: 'Monitoring', description: '실시간 모니터링', icon: 'monitoring' },
  { path: '/events', label: 'Events', description: '이벤트 이력', icon: 'events' },
  { path: '/devices', label: 'Devices', description: '장치 상태', icon: 'devices' },
  { path: '/analytics', label: 'Analytics', description: '성능 분석 · P1', icon: 'analytics' },
];

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-icon"><ConsoleIcon name="brand" /></span>
        <div><h2>FIRESIGHT</h2><p>EDGE AI · ADMIN CONSOLE</p></div>
      </div>
      <nav className="sidebar-nav" aria-label="관리자 메뉴">
        {menus.map(menu => (
          <NavLink key={menu.path} to={menu.path}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <ConsoleIcon name={menu.icon} />
            <div><strong>{menu.label}</strong><small>{menu.description}</small></div>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-footer">
        <strong>FIRESIGHT</strong>
        <p>연구·교육용 관제 보조 시스템</p>
        <small>FIRESIGHT · Admin Console</small>
      </div>
    </aside>
  );
}
