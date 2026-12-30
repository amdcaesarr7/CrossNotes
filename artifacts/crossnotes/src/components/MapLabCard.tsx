import { Link } from 'wouter';
import { Map, ChevronRight } from 'lucide-react';

export default function MapLabCard() {
  return (
    <Link href="/map-game" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px', marginBottom: 16, borderRadius: 20, textDecoration: 'none', color: '#fff', background: 'linear-gradient(135deg, #7a1111, #c2334d)', borderBottom: '5px solid #4d0b0b', flexShrink: 0 }}>
      <Map size={32} aria-hidden="true" />
      <span style={{ flex: 1 }}>
        <b style={{ display: 'block', fontSize: '1.15rem' }}>Play Map Lab</b>
        <span style={{ fontSize: '.85rem', opacity: .9 }}>Geography map marking game: India and Brazil</span>
      </span>
      <ChevronRight aria-hidden="true" />
    </Link>
  );
}
