'use client';

import { createContext, useContext } from 'react';

/** Lo que muestra la barra de estado en todas las pantallas: la hora, la batería y «No molestar». */
export interface PhoneState {
  now: Date;
  battery: number;
  dnd: boolean;
}

export const PhoneContext = createContext<PhoneState>({ now: new Date(0), battery: 0.8, dnd: false });

export const usePhone = () => useContext(PhoneContext);
