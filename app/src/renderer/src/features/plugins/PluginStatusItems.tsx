import { luna } from '../../ipc/luna';
import { StatusIcon } from './StatusIcon';
import { usePluginStatusItems } from './use-plugin-status-items';
import styles from './PluginStatusItems.module.css';

/** Status bar items that running plugins added. A click is sent back to the plugin. */
export function PluginStatusItems() {
  const { data } = usePluginStatusItems();
  return (
    <>
      {data?.map((item) => {
        const content = (
          <>
            <StatusIcon name={item.icon} />
            {item.text}
          </>
        );
        const key = `${item.pluginId}:${item.id}`;
        return item.clickable ? (
          <button
            key={key}
            type="button"
            className={styles.item}
            title={item.tooltip ?? undefined}
            onClick={() => void luna.plugins.statusClick(item.pluginId, item.id)}
          >
            {content}
          </button>
        ) : (
          <span key={key} className={styles.label} title={item.tooltip ?? undefined}>
            {content}
          </span>
        );
      })}
    </>
  );
}
