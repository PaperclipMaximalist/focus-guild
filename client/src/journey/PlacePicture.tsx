import { sceneUrl } from './scenes';
import { placeAt } from './stations';

interface Props {
  index: number;
  /** 0 is lost in fog, 1 is clear. The next station's fog lifts as the train gets closer. */
  clear?: number;
  className?: string;
}

/** A station's picture. Decorative: whatever shows it also says the name (or the hint) in words. */
export function PlacePicture({ index, clear = 1, className = '' }: Props) {
  const { scene, hue, mirrored } = placeAt(index);
  const fog = 1 - Math.max(0, Math.min(1, clear));
  const filter = [
    hue ? `hue-rotate(${hue}deg)` : '',
    fog > 0 ? `blur(${(3 + fog * 11).toFixed(1)}px) saturate(${(1 - fog * 0.55).toFixed(2)}) brightness(${(0.9 - fog * 0.4).toFixed(2)})` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <img
      src={sceneUrl(scene)}
      alt=""
      draggable={false}
      decoding="async"
      className={`h-full w-full object-cover ${className}`}
      // A blurred picture is drawn a little larger, so its soft edges stay outside the frame.
      style={{ filter: filter || undefined, transform: `scale(${mirrored ? -1 : 1}, 1)${fog > 0 ? ' scale(1.12)' : ''}` }}
    />
  );
}
