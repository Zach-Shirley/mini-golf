// One line for each new thing on the course, shown on the first hole that has it.
import { HOLES, type Hole } from './engine';

type Thing = 'bumper' | 'sand' | 'slope' | 'water' | 'spinner' | 'mound' | 'ice' | 'pipe';
const LINES: Record<Thing, string> = {
  bumper: 'Red bumpers bounce the ball away hard',
  sand: 'Sand slows the ball: go round it or hit harder',
  slope: 'The arrows show which way the ground pushes the ball',
  water: 'Water costs a stroke and puts the ball back',
  spinner: 'Wait for the blue bar to swing out of the way',
  mound: 'The cup is on a hill: too soft and the ball rolls back',
  ice: 'The ball hardly slows down on ice, so go gently',
  pipe: 'Roll into the dark hole and pop out by the arrow',
};
function things(h: Hole): Thing[] {
  const out: Thing[] = (h.zones || []).map(z => z.kind);
  if (h.bumpers) out.push('bumper');
  if (h.spinner) out.push('spinner');
  if (h.pipes) out.push('pipe');
  return out;
}
/** The line for a hole that brings in something new, or null. */
export function noteFor(i: number): string | null {
  const met = new Set(HOLES.slice(0, i).flatMap(things));
  const fresh = things(HOLES[i]).find(t => !met.has(t));
  return fresh ? LINES[fresh] : null;
}
