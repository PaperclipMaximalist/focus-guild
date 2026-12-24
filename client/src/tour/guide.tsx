/**
 * Who leads the tour. The name and the drawing are here and nowhere else in
 * the tour, so a new mascot is a change to this file.
 */

import { Tock } from '../components/mascot/Tock';
import type { TockFace, TockPose } from '../components/mascot/tockShapes';

export const GUIDE_NAME = 'Tock';
export const GUIDE_ROLE = 'the guild’s courier';

export type GuideFace = TockFace;
export type GuidePose = TockPose;

/** The ears stay off on the main page (Alex's call), so here too. Spread, so the tour does not care whether Tock still has any. */
const NO_EARS = { ears: false };

export function Guide({ size, face, pose = 'hero', wave }: { size: number; face: GuideFace; pose?: GuidePose; wave?: boolean }) {
  return (
    <div className="tour-float">
      <Tock size={size} face={face} pose={pose} wave={wave} {...NO_EARS} />
    </div>
  );
}
