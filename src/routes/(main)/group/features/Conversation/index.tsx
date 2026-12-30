import { Flexbox } from '@lobehub/ui';
import { memo } from 'react';

import DragUploadZone, { useUploadFiles } from '@/components/DragUploadZone';
import { useEffectiveConversationModelConfig } from '@/features/Conversation/store/utils/effectiveModel';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';

import ConversationArea from './ConversationArea';
import ChatHeader from './Header';
import { useGroupContext } from './useGroupContext';

const ChatConversation = memo(() => {
  const context = useGroupContext();
  const { agentId } = context;
  const { model, provider } = useEffectiveConversationModelConfig(context);
  const composerKey = messageMapKey(context);
  const { handleUploadFiles } = useUploadFiles({
    agentId,
    contextKey: composerKey,
    model,
    provider,
  });

  return (
    <DragUploadZone style={{ height: '100%', width: '100%' }} onUploadFiles={handleUploadFiles}>
      <Flexbox height={'100%'} style={{ overflow: 'hidden', position: 'relative' }} width={'100%'}>
        <ChatHeader />
        <ConversationArea />
      </Flexbox>
    </DragUploadZone>
  );
});

ChatConversation.displayName = 'ChatConversation';

export default ChatConversation;
