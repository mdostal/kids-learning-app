import type { HUD as Hud, MAP_PINS as Pins, MapPinId } from '../src/core/layout';

export const HUD: typeof Hud;
export const MAP_PINS: typeof Pins;

/** What a tool already has: a press at a design-pixel spot, a read of data-<name> on #game, a wait. */
export interface MapRouteIo {
  press(spot: { x: number; y: number }): Promise<unknown>;
  attr(name: string): Promise<string | null>;
  pause(ms: number): Promise<unknown>;
}

export function openMap(io: MapRouteIo, ms?: number): Promise<void>;
export function goFromMap(io: MapRouteIo, place: MapPinId | 'sounds' | 'mail', ms?: number): Promise<void>;
