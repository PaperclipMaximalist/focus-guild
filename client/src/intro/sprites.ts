/** The pictures the film shows: the real app, photographed with the list from the film in it. */

import list1 from './art/app-list1.webp';
import list2 from './art/app-list2.webp';
import list3 from './art/app-list3.webp';
import list4 from './art/app-list4.webp';
import route from './art/app-route.webp';

export type Picture = HTMLCanvasElement;

export interface Cast {
  /** Import quests: his real list going in, a line at a time. */
  list: readonly Picture[];
  /** The Route: the same list as a day. */
  route: Picture;
}

async function photo(src: string): Promise<Picture> {
  const img = await new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error('A picture for the film did not load'));
    i.src = src;
  });
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')?.drawImage(img, 0, 0);
  return c;
}

export async function loadCast(): Promise<Cast> {
  const [last, ...list] = await Promise.all([route, list1, list2, list3, list4].map(photo));
  return { list, route: last! };
}
