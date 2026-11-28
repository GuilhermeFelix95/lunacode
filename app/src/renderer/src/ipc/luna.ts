import type { LunaApi } from '@luna/shared';

/** Typed gateway to the main process; the only place that touches `window.luna`. */
export const luna: LunaApi = window.luna;
