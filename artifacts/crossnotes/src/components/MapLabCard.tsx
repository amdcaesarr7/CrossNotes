import { Link } from 'wouter';
import { Map, ChevronRight } from 'lucide-react';

export default function MapLabCard({ isNew = false }: { isNew?: boolean }) {
  return (
    <Link href="/map-game" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px', marginBottom: 16, borderRadius: 20, textDecoration: 'none', color: '#fff', background: 'linear-gradient(135deg, #7a1111, #c2334d)', borderBottom: '5px solid #4d0b0b', flexShrink: 0 }}>
      <Map size={32} aria-hidden="true" />
      <span style={{ flex: 1 }}>
        <b style={{ display: 'block', fontSize: '1.15rem' }}>Play Map Lab{isNew && <span style={{ marginLeft: 8, padding: '2px 8px', borderRadius: 99, background: '#ffc800', color: '#3d0808', fontSize: '.7rem', fontWeight: 800, verticalAlign: 'middle' }}>NEW</span>}</b>
        <span style={{ fontSize: '.85rem', opacity: .9 }}>Geography map marking game: India and Brazil</span>
      </span>
      <ChevronRight aria-hidden="true" />
    </Link>
  );
}
