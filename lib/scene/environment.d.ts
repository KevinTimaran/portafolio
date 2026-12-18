import type { Camera, FogExp2, Group, Light, Object3D, Vector3, WebGLRenderer } from 'three';

export interface Props {
  group: Group;
  radio: Object3D;
  phone: Object3D;
  setRadioOn(on: boolean): void;
  radioPoint(): Vector3;
  phonePoint(): Vector3;
  /** Camera position to read the phone's screen. */
  phoneView(): Vector3;
  /** The four corners of the phone's screen, in world space. */
  phoneScreenCorners(): Vector3[];
}

/** The launch pad: counting down to the next ignition, or flying since it. */
export type LaunchStatus =
  | { phase: 'countdown'; seconds: number; period: number }
  | { phase: 'flight'; seconds: number };

export interface Environment {
  group: Group;
  fireLight: Light;
  props: Props;
  /** Fog of the scene; its color is also the color of the horizon haze. */
  fog: FogExp2;
  update(time: number, delta: number): void;
  /** Where a rocket launch draws the eye, and how strongly (weight 0 when nothing is happening). */
  launchFocus(): { point: Vector3; weight: number };
  /** The launch (null without launches, e.g. with reduced motion) and the aurora's brightness (about 0.3 to 1.3). */
  status(): { launch: LaunchStatus | null; aurora: number };
  /** Lowers the cost of the scene when the device struggles. */
  setDetail(level: 'low'): void;
  dispose(): void;
}

export function createEnvironment(options: {
  renderer: WebGLRenderer;
  camera: Camera;
  /** Called at each rocket ignition (for the sound). */
  onLaunch?: () => void;
  quality?: 'high' | 'medium' | 'low';
  reducedMotion?: boolean;
}): Environment;
