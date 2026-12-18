export interface Ambience {
  toggle(): Promise<boolean>;
  toggleJazz(): Promise<boolean>;
  isJazz(): boolean;
  isEnabled(): boolean;
  setReading(value: boolean): void;
  grab(): void;
  open(): void;
  page(): void;
  putDown(): void;
  /** The roar of a rocket launch (only while the ambience is on). */
  launch(): void;
  /** A soft chime for a phone notification (only while the ambience is on). */
  notify(): void;
  /** Volume of the ambience and the radio, 0 to 1. */
  getVolume(): number;
  setVolume(level: number): void;
  dispose(): void;
}

export function createAmbience(): Ambience;
