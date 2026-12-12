/** Demo: the opening of "Five myths", in Motion Canvas. Timed to the filmMyths voice (lines 0-2). */
import {Circle, Layout, Line, Rect, Txt, makeScene2D} from '@motion-canvas/2d';
import {all, createRef, createRefArray, easeInOutCubic, easeOutCubic, sequence} from '@motion-canvas/core';
import {C, SANS, SERIF, beat, until, word} from '../hamlet';

const VID = 'filmMyths';
const STOP = 12.55; // demo ends before line 3

export default makeScene2D(function* (view) {
  view.fill(C.night);
  const five = createRef<Txt>();
  const intro = createRef<Txt>();
  const card = createRef<Rect>();
  const tag = createRef<Txt>();
  const claim = createRef<Txt>();
  const strike = createRefArray<Line>();
  const steps = createRefArray<Rect>();
  const dots = createRefArray<Circle>();

  view.add(
    <>
      <Txt ref={five} text="5" fontFamily={SERIF} fontSize={420} fill={C.gold} y={-430} opacity={0} />
      <Txt ref={intro} text={'things people believe\nabout Lagos shortlets'} fontFamily={SERIF} fontSize={74}
        fill={C.paper} textAlign="center" lineHeight={84} y={-120} opacity={0} />
      <Rect ref={card} width={900} height={760} radius={36} fill={C.navy} y={-180} scale={0.9} opacity={0}
        layout direction="column" padding={64} gap={36}>
        <Txt ref={tag} text="MYTH 1" fontFamily={SANS} fontWeight={800} fontSize={40} letterSpacing={6} fill={C.no} />
        <Layout>
          <Txt ref={claim} text={'You have to pay before\nanything is confirmed.'} fontFamily={SERIF} fontSize={70}
            lineHeight={82} fill={C.paper} />
        </Layout>
        <Layout direction="column" gap={22} marginTop={20}>
          {['Request', 'Host says yes', 'Pay'].map((s, i) => (
            <Rect ref={steps} height={96} radius={48} fill={'#0b1730'} stroke={C.muted} lineWidth={2}
              layout alignItems="center" gap={24} paddingLeft={32} opacity={0}>
              <Circle ref={dots} size={30} fill={C.muted} />
              <Txt text={`${i + 1}. ${s}`} fontFamily={SANS} fontWeight={700} fontSize={44} fill={C.paper} />
            </Rect>
          ))}
        </Layout>
      </Rect>
      {[[-379, 240], [-297, 215]].map(([y, x]) => (
        <Line ref={strike} points={[[-392, y], [x, y]]} stroke={C.no} lineWidth={9} lineCap="round" end={0} />
      ))}
    </>,
  );

  // 0 · "Five things people believe about booking a shortlet in Lagos."
  yield* until(word(VID, 0, 'five') - 0.1);
  yield* all(five().opacity(1, 0.5), five().y(-400, 0.7, easeOutCubic));
  yield* until(word(VID, 0, 'people'));
  yield* all(intro().opacity(1, 0.6), intro().y(-90, 0.7, easeOutCubic));

  // 1 · "Myth one. You have to pay before anything is confirmed."
  yield* until(beat(VID, 1));
  yield* all(five().opacity(0, 0.4), intro().opacity(0, 0.4), card().opacity(1, 0.5), card().scale(1, 0.6, easeOutCubic));
  yield* until(word(VID, 1, 'confirmed'));
  yield* sequence(0.15, ...strike.map(l => l.end(1, 0.4, easeInOutCubic)));

  // 2 · "Fact. On HAMLET, you send a request first, and pay only once the host says yes."
  yield* until(beat(VID, 2));
  yield* all(...strike.map(l => l.opacity(0, 0.3)), tag().fill(C.gold, 0.3), claim().opacity(0, 0.25));
  tag().text('FACT');
  claim().text('Request first.\nPay once the host says yes.');
  yield* claim().opacity(1, 0.35);
  yield* sequence(0.12, ...steps.map(s => s.opacity(1, 0.35)));
  // the steps light in order of the flow: request, the host's yes, then payment
  for (const [i, [w, d]] of ([['request', 0], ['host', 0], ['yes', 0.15]] as const).entries()) {
    yield* until(word(VID, 2, w) - 0.05 + d);
    yield* all(steps[i].stroke(C.gold, 0.25), dots[i].fill(i === 2 ? C.ok : C.gold, 0.25), steps[i].scale(1.04, 0.15).to(1, 0.2));
  }
  yield* until(STOP);
});
