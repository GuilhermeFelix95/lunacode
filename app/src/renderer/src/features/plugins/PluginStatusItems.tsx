import { luna } from '../../ipc/luna';
import { usePluginStatusItems } from './use-plugin-status-items';
import styles from './PluginStatusItems.module.css';

/** Status bar items that running plugins added. Text only; a click is sent back to the plugin. */
export function PluginStatusItems() {
  const { data } = usePluginStatusItems();
  return (
    <>
      {data?.map((item) =>
        item.clickable ? (
          <button
            key={`${item.pluginId}:${item.id}`}
            type="button"
            className={styles.item}
            title={item.tooltip ?? undefined}
            onClick={() => void luna.plugins.statusClick(item.pluginId, item.id)}
          >
            {item.text}
          </button>
        ) : (
          <span key={`${item.pluginId}:${item.id}`} title={item.tooltip ?? undefined}>
            {item.text}
          </span>
        ),
      )}
    </>
  );
}
