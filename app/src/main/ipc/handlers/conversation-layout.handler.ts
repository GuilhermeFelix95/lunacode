import { IpcChannel } from '@luna/shared';
import type { ConversationLayoutService } from '../../services/conversation-layout.service';
import type { TrustedOrigins } from '../../security/trusted-origins';
import { handle } from '../registry';

export function registerConversationLayoutHandlers(
  services: { conversationLayout: ConversationLayoutService },
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.ConversationLayoutLoad, trusted, () => services.conversationLayout.load());
  handle(IpcChannel.ConversationLayoutSave, trusted, (layout) =>
    services.conversationLayout.save(layout),
  );
}
