import { SiteFooter, SiteHeader } from '@/components/site/SiteShell';

export default function Loading() {
  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <main className="hm-main" aria-busy="true" aria-label="Loading" style={{ flex: 1 }}>
        <section className="hm-band">
          <div className="hm-shell hm-band-inner" style={{ paddingBottom: 48 }}>
            <div className="hm-skel hm-skel-band animate-pulse" style={{ width: 200, height: 12 }} />
            <div className="hm-skel hm-skel-band animate-pulse" style={{ width: 'min(520px,100%)', height: 56 }} />
            <div className="hm-skel hm-skel-band animate-pulse" style={{ width: 'min(380px,90%)', height: 20 }} />
          </div>
        </section>
        <div className="hm-shell hm-section-tight" style={{ display: 'grid', gap: 16 }}>
          {[100, 92, 96, 70].map((w, i) => (
            <div key={i} className="hm-skel animate-pulse" style={{ width: `${w}%`, height: i === 0 ? 180 : 18 }} />
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
