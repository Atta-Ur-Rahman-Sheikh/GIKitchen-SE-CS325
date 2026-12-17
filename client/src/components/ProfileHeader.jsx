import Sprite from '../pixel/Sprite.jsx';
import { LevelBar, StatRow } from './Badges.jsx';
import { daysAgo } from '../lib/recipeMath.js';

export default function ProfileHeader({ user, stats, cover, actions, joined, fallback, showNext = true }) {
  const role = { admin: 'Admin', moderator: 'Moderator' }[user.role];
  return (
    <section className="pixel profile-head me-card" style={{ '--accent': user.colour }}>
      <div className="me-cover">{cover}</div>
      <div className="me-body">
        <div className="me-id">
          <span className="avatar" style={{ background: user.colour }}>
            <Sprite name={user.sprite} size={64} />
          </span>
          <div className="me-name">
            <h1>{user.name}</h1>
            <div className="muted small">
              @{user.handle}{user.hostel && <> <span className="profile-hostel">· {user.hostel}</span></>}{joined && ` · joined ${daysAgo(joined)}`}
              {role && <span className="tag mint">{role}</span>}
            </div>
          </div>
          {actions}
        </div>
        {user.bio && <p className="me-bio">{user.bio}</p>}
        {stats ? (
          <div className="me-progress">
            <LevelBar stats={stats} showNext={showNext} />
            <StatRow stats={stats} />
          </div>
        ) : fallback}
      </div>
    </section>
  );
}
