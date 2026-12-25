import { LetterHost } from './WeekLetter';
import { NoteSheet } from './PickUpNote';
import { StuckSheet } from './StuckSheet';

/** The coach's sheets, on whatever page is showing. Mounted once in App.tsx. */
export function CoachHosts() {
  return (
    <>
      <StuckSheet />
      <NoteSheet />
      <LetterHost />
    </>
  );
}
