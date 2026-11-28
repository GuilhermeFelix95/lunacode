import { useEffect } from 'react';
import { luna } from '../../ipc/luna';
import { usePluginContributions } from '../plugins/use-plugin-contributions';

/** Turns a key event into the `Ctrl+Alt+R` form plugins declare, or null. */
export function keybindingOf(e: KeyboardEvent): string | null {
  if (!e.ctrlKey || !e.altKey || e.metaKey || e.getModifierState('AltGraph')) return null;
  const key = /^F([1-9]|1[0-2])$/.test(e.key) ? e.key : e.code.replace(/^(Key|Digit)/, '');
  if (!/^([A-Z0-9]|F([1-9]|1[0-2]))$/.test(key)) return null;
  return `Ctrl+Alt${e.shiftKey ? '+Shift' : ''}+${key}`;
}

/** Runs the plugin command bound to a pressed shortcut. The first plugin to claim a key wins. */
export function useCommandShortcuts(): void {
  const { data } = usePluginContributions();
  useEffect(() => {
    const bound = new Map<string, { pluginId: string; id: string }>();
    for (const c of data?.commands ?? []) {
      if (c.keybinding && !bound.has(c.keybinding)) bound.set(c.keybinding, c);
    }
    if (bound.size === 0) return;
    const onKey = (e: KeyboardEvent): void => {
      const key = keybindingOf(e);
      const command = key ? bound.get(key) : undefined;
      if (!command) return;
      e.preventDefault();
      void luna.plugins.runCommand(command.pluginId, command.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [data]);
}
