import { describe, expect, it } from 'vitest';
import { courier, ringDot, setRingValues } from './courier';
import { tockMark } from './tockMark';
import { TOCK_FACES, TOCK_POSES } from './tockShapes';

/**
 * Checks markup is well-formed XML of the kind an SVG needs: every tag
 * closed in order, attributes quoted and not repeated, nothing outside the
 * root. Returns the problems found (none for good markup).
 */
function xmlProblems(svg: string): string[] {
  const problems: string[] = [];
  const stack: string[] = [];
  const tag = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/y;
  const attr = /([\w:-]+)="[^"<]*"/g;
  let i = 0;
  let roots = 0;
  while (i < svg.length) {
    const lt = svg.indexOf('<', i);
    if (lt < 0) {
      if (svg.slice(i).trim()) problems.push(`text after the root: ${svg.slice(i, i + 40)}`);
      break;
    }
    const text = svg.slice(i, lt);
    if (text.includes('>')) problems.push(`stray ">" near ${text.slice(0, 40)}`);
    if (!stack.length && text.trim()) problems.push(`text outside the root: ${text.slice(0, 40)}`);
    tag.lastIndex = lt;
    const m = tag.exec(svg);
    if (!m) {
      problems.push(`bad tag at ${lt}: ${svg.slice(lt, lt + 60)}`);
      break;
    }
    const [, close, name, attrs, selfClose] = m;
    const seen = new Set<string>();
    for (const a of attrs!.matchAll(attr)) {
      if (seen.has(a[1]!)) problems.push(`<${name}> repeats ${a[1]}`);
      seen.add(a[1]!);
    }
    if (close) {
      const open = stack.pop();
      if (open !== name) problems.push(`</${name}> closes <${open}>`);
    } else if (!selfClose) {
      if (!stack.length) roots++;
      stack.push(name!);
    } else if (!stack.length) roots++;
    i = tag.lastIndex;
  }
  if (stack.length) problems.push(`unclosed: ${stack.join(' > ')}`);
  if (roots !== 1) problems.push(`${roots} roots`);
  return problems;
}

/** Ids defined twice, and url(#...) or href references to ids that are not there. */
function idProblems(svg: string): string[] {
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
  const problems = ids.filter((id, k) => ids.indexOf(id) !== k).map((id) => `id ${id} twice`);
  const defined = new Set(ids);
  for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) if (!defined.has(m[1]!)) problems.push(`url(#${m[1]}) has no target`);
  return problems;
}

const noScript = (svg: string) => {
  expect(svg).not.toMatch(/<script/i);
  expect(svg).not.toMatch(/\son[a-z]+=/i);
  expect(svg).not.toMatch(/javascript:/i);
  expect(svg).not.toMatch(/<foreignObject/i);
};

describe('courier (the full figure)', () => {
  for (const pose of TOCK_POSES) {
    for (const face of TOCK_FACES) {
      it(`draws well-formed markup for the ${pose} pose with the ${face} face`, () => {
        const svg = courier({ pid: 'x', face, pose, rings: [0.3, 0.6, 1] });
        expect(svg.startsWith('<svg ')).toBe(true);
        expect(svg.endsWith('</svg>')).toBe(true);
        expect(xmlProblems(svg)).toEqual([]);
        expect(idProblems(svg)).toEqual([]);
        noScript(svg);
      });
    }
  }

  it('draws the head alone, the small head, the rings alone and the pale-ground build', () => {
    for (const opts of [{ headOnly: true }, { headOnly: true, simple: true }, { ringsOnly: true }, { light: true }, { sil: true }]) {
      for (const face of TOCK_FACES) {
        const svg = courier({ pid: 'y', face, ...opts });
        expect(xmlProblems(svg)).toEqual([]);
        expect(idProblems(svg)).toEqual([]);
        noScript(svg);
      }
    }
  });

  it('prefixes every id with the pid, so two figures on a page never share one', () => {
    const svg = courier({ pid: 'abc' });
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
    expect(ids.length).toBeGreaterThan(10);
    for (const id of ids) expect(id.startsWith('abc-')).toBe(true);
  });

  it('is pure: the same options give the same markup', () => {
    expect(courier({ pid: 'p', face: 'wink', pose: 'cheer', rings: [1, 1, 1] })).toBe(
      courier({ pid: 'p', face: 'wink', pose: 'cheer', rings: [1, 1, 1] }),
    );
  });

  it('keeps the drawing’s part ids for animation', () => {
    const svg = courier({ pid: 'q' });
    for (const part of ['head', 'face-core', 'torso', 'cape', 'gear', 'legs', 'halo', 'rings', 'ring-1', 'ring-2', 'ring-3', 'glow-back', 'glow-rings', 'glow-front']) {
      expect(svg).toContain(`id="q-${part}"`);
    }
  });

  it('keeps the stamp’s flash, rays and bloom in their own groups, for the seal animation (R3.4)', () => {
    const stamp = courier({ pid: 's', pose: 'stamp' });
    for (const part of ['fx-front', 'fx-back', 'fx-bloom', 'arm-near', 'arm-far']) expect(stamp).toContain(`id="s-${part}"`);
    expect(xmlProblems(stamp)).toEqual([]);
    expect(idProblems(stamp)).toEqual([]);
    const hero = courier({ pid: 'h', pose: 'hero' });
    expect(hero).not.toContain('fx-front');
  });

  it('bobs the body but not the rings, and blinks only open eyes', () => {
    const svg = courier({ pid: 'b', face: 'idle' });
    expect(svg.match(/class="tock-bob"/g)!.length).toBe(4);
    // Is the element with this id inside a bobbing group?
    const bobs = (id: string) => {
      const at = svg.indexOf(`id="${id}"`);
      const open: boolean[] = [];
      for (const m of svg.slice(0, at).matchAll(/<(\/?)g\b([^>]*?)(\/?)>/g)) {
        if (m[1]) open.pop();
        else if (!m[3]) open.push(m[2]!.includes('tock-bob'));
      }
      return open.some(Boolean);
    };
    expect(bobs('b-body')).toBe(true);
    expect(bobs('b-halo')).toBe(true);
    expect(bobs('b-face-core')).toBe(true);
    expect(bobs('b-rings')).toBe(false);
    expect(svg).toContain('class="tock-blink"');
    expect(courier({ pid: 'b', face: 'happy' })).not.toContain('tock-blink');
  });

  it('draws each ring to its fill, hiding an empty ring and the dot of a full one', () => {
    const svg = courier({ pid: 'r', rings: [0, 0.5, 1] });
    expect(svg).toMatch(/data-ring="1" data-part="arc" stroke-dasharray="0 200" opacity="0"/);
    expect(svg).toMatch(/data-ring="2" data-part="arc" stroke-dasharray="50 200" opacity="1"/);
    expect(svg).toMatch(/data-ring="3" data-part="arc" stroke-dasharray="100 200" opacity="1"/);
    const dots = [...svg.matchAll(/data-part="dot"[^>]*opacity="(\d)"/g)].map((m) => m[1]);
    expect(dots).toEqual(['0', '1', '0']);
  });

  it('puts a ring’s dot on the ellipse at its fill, starting at the back centre and running clockwise (R4.7)', () => {
    const g = { cx: 256, cy: 460, rx: 118, ry: 21 };
    expect(ringDot(g, 0)).toEqual({ cx: 256, cy: 439, shown: false });
    // a quarter is the right end, a half the front: a half ring lights the right half
    expect(ringDot(g, 0.25)).toEqual({ cx: 374, cy: 460, shown: true });
    expect(ringDot(g, 0.5)).toEqual({ cx: 256, cy: 481, shown: true });
    expect(ringDot(g, 0.75).cx).toBe(138);
    expect(ringDot(g, Number.NaN).shown).toBe(false);
  });

  it('draws each ring from its back centre, clockwise, over a faint track with a start cap (R4.7)', () => {
    const svg = courier({ pid: 'g', rings: [0.5, 0, 0] });
    // ring 1 (hero pose): centre 256, back at 460 - 21
    expect(svg).toContain('d="M256,439 A118,21 0 0 1 256,481 A118,21 0 0 1 256,439"');
    expect(svg).toMatch(/stroke-width="3\.4" opacity="0\.12"/);
    expect(svg).toContain('M256,434.5 L256,443.5');
  });

  it('moves the rings of a drawn figure in place', () => {
    // A stand-in for the page: the figure's ring elements with their attributes.
    const svg = courier({ pid: 's', rings: [0, 0, 0] });
    const els = [...svg.matchAll(/<(path|circle)\s([^>]*data-ring[^>]*?)\/?>/g)].map((m) => {
      const attrs = new Map([...m[2]!.matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1]!, a[2]!]));
      return { getAttribute: (k: string) => attrs.get(k) ?? null, setAttribute: (k: string, v: string) => void attrs.set(k, v), attrs };
    });
    const root = { querySelectorAll: () => els } as unknown as ParentNode;
    setRingValues(root, [1, 0.5, 0]);
    const of = (n: string, part: string) => els.filter((e) => e.attrs.get('data-ring') === n && e.attrs.get('data-part') === part);
    for (const e of of('1', 'arc')) expect([e.attrs.get('stroke-dasharray'), e.attrs.get('opacity')]).toEqual(['100 200', '1']);
    for (const e of of('2', 'arc')) expect(e.attrs.get('stroke-dasharray')).toBe('50 200');
    for (const e of of('3', 'arc')) expect(e.attrs.get('opacity')).toBe('0');
    expect(of('1', 'dot')[0]!.attrs.get('opacity')).toBe('0');
    expect(of('2', 'dot')[0]!.attrs.get('opacity')).toBe('1');
  });
});

describe('the ears switch (off on the main page)', () => {
  const EAR_START = 'M-86,-56 Q-98,-100'; // how the left ear's outline begins

  it('draws the ears by default and leaves them out when asked, in every pose', () => {
    for (const pose of TOCK_POSES) {
      const on = courier({ pid: 'e', pose });
      const off = courier({ pid: 'e', pose, ears: false });
      expect(on).toContain(EAR_START);
      expect(off).not.toContain(EAR_START);
      expect(off).toContain('data-ears="off"');
      expect(xmlProblems(off)).toEqual([]);
      expect(off.length).toBeLessThan(on.length);
    }
  });

  it('keeps the part ids and the face without the ears', () => {
    const off = courier({ pid: 'e', face: 'happy', ears: false });
    for (const part of ['e-head', 'e-ears', 'e-face', 'e-rings', 'e-body']) expect(off).toContain(`id="${part}"`);
  });

  it('leaves the fins off the small mark too', () => {
    const on = tockMark({ pid: 'm' });
    const off = tockMark({ pid: 'm', ears: false });
    expect(on).toContain(EAR_START);
    expect(off).not.toContain(EAR_START);
    expect(xmlProblems(off)).toEqual([]);
    expect(tockMark({ pid: 'm', ears: false })).toBe(off);
  });
});

describe('tockMark (the small head)', () => {
  for (const face of TOCK_FACES) {
    it(`draws well-formed markup with no filters for the ${face} face`, () => {
      const svg = tockMark({ pid: 'm1', face });
      expect(xmlProblems(svg)).toEqual([]);
      expect(idProblems(svg)).toEqual([]);
      expect(svg).not.toMatch(/filter/);
      noScript(svg);
    });
  }

  it('stays small: a few kB, a fraction of the full figure', () => {
    const mark = tockMark({ face: 'idle' }).length;
    expect(mark).toBeLessThan(8000);
    expect(mark * 6).toBeLessThan(courier({ face: 'idle' }).length);
  });
});

describe('every face in one drawing (R4.3)', () => {
  it('draws every face once per place, each in its own group, well-formed', () => {
    for (const pose of TOCK_POSES) {
      const svg = courier({ pid: 'f', pose, allFaces: true, ears: false });
      expect(xmlProblems(svg)).toEqual([]);
      expect(idProblems(svg)).toEqual([]);
      noScript(svg);
      for (const face of TOCK_FACES) {
        // the crisp face, the glow passes (two), the face on top and its scan lines
        expect(svg.split(`data-face-mark="${face}"`).length - 1).toBe(5);
      }
      // the cheeks belong to the faces that blush
      expect(svg).toContain('data-face-mark="idle happy delighted proud wink"');
    }
  });

  it('blinks only the faces with open eyes', () => {
    const svg = courier({ pid: 'f', allFaces: true });
    expect(svg).toContain('data-face-mark="idle" class="tock-blink"');
    expect(svg).toContain('data-face-mark="focused" class="tock-blink"');
    expect(svg).not.toContain('data-face-mark="happy" class="tock-blink"');
    expect(svg).not.toContain('data-face-mark="sleepy" class="tock-blink"');
  });

  it('is the same drawing whatever face is asked for, so a face change never redraws it', () => {
    expect(courier({ pid: 'f', face: 'happy', allFaces: true })).toBe(courier({ pid: 'f', face: 'sleepy', allFaces: true }));
  });

  it('leaves the one-face drawing as it was', () => {
    expect(courier({ pid: 'f', face: 'happy' })).not.toContain('data-face-mark');
  });
});
