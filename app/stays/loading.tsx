import { SiteFooter, SiteHeader } from '@/components/site/SiteShell';

const block = (width: string, height: number, extra?: React.CSSProperties): React.CSSProperties => ({
  width,
  height,
  borderRadius: 10,
  background: 'var(--hm-sand)',
  ...extra,
});

export default function StaysLoading() {
  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main" aria-busy="true" aria-label="Loading Lagos shortlets" style={{ flex: 1 }}>
        <section className="hm-stays-head">
          <div className="hm-shell">
            <div className="animate-pulse" style={block('min(520px, 100%)', 40, { background: 'var(--hm-line)' })} />
          </div>
        </section>

        <div className="hm-shell hm-section-tight" style={{ display: 'grid', gap: 24 }}>
          <div className="animate-pulse" style={block('100%', 64, { borderRadius: 999 })} />
          <div className="hm-stay-grid">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} style={{ display: 'grid', gap: 12 }}>
                <div className="animate-pulse" style={block('100%', 0, { aspectRatio: '5 / 4', height: 'auto' })} />
                <div className="animate-pulse" style={block('70%', 20)} />
                <div className="animate-pulse" style={block('45%', 14)} />
              </div>
            ))}
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
