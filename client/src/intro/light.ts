/** The one lamp that throws shadows in a set, and the colours of its light and shade. */

import * as THREE from 'three';
import { day, lamps, mirror } from './toon';
import type { V3 } from './parts';

export interface Mood { sun: V3; sunCol: string; shade: string; sky: string; haze: string; hazeK: number; /** The sun only comes in by the guild's windows. */ indoors?: boolean }

const c = new THREE.Color();

export function setMood(m: Mood, dark = 0, room: THREE.Texture | null = null) {
  mirror.uEnv.value = room;
  mirror.uEnvPow.value = room ? 1 : 0;
  day.uSun.value.set(m.sun[0], m.sun[1], m.sun[2]).normalize();
  day.uSunCol.value.set(m.sunCol);
  day.uShade.value.set(m.shade);
  day.uSky.value.set(m.sky);
  day.uHaze.value.set(m.haze);
  day.uHazeK.value = m.hazeK;
  day.uDark.value = dark;
  day.uGobo.value = m.indoors ? 1 : 0;
  lamps.uLampPow.value = [0, 0, 0, 0, 0, 0, 0, 0];
}

export function setLamp(i: number, at: V3, color: string, power: number) {
  lamps.uLampPos.value[i]!.set(at[0], at[1], at[2]);
  lamps.uLampCol.value[i]!.copy(c.set(color));
  lamps.uLampPow.value[i] = power;
}

export function shadowLight(scene: THREE.Scene, m: Mood, target: V3, reach: number, size: number): THREE.DirectionalLight {
  const l = new THREE.DirectionalLight('#ffffff', 1);
  l.castShadow = true;
  l.target.position.set(target[0], target[1], target[2]);
  l.position.set(m.sun[0], m.sun[1], m.sun[2]).normalize().multiplyScalar(reach * 2).add(l.target.position);
  const cam = l.shadow.camera;
  cam.left = -reach; cam.right = reach; cam.top = reach; cam.bottom = -reach; cam.near = 1; cam.far = reach * 4.4;
  l.shadow.mapSize.set(size, size);
  l.shadow.bias = -0.0007;
  l.shadow.normalBias = reach / 900;
  scene.add(l, l.target);
  return l;
}
