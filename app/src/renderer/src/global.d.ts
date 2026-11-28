import type { LunaApi } from '@luna/shared';

declare global {
  interface Window {
    luna: LunaApi;
  }
}
