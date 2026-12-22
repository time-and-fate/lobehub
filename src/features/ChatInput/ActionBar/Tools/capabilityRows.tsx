import { MemoryManifest } from '@lobechat/builtin-tool-memory';
import { WebBrowsingManifest } from '@lobechat/builtin-tool-web-browsing';
import { Avatar, Icon } from '@lobehub/ui';
import { SkillsIcon } from '@lobehub/ui/icons';
import type { TFunction } from 'i18next';
import { type LucideIcon, Search } from 'lucide-react';
import type { ReactNode } from 'react';

import { MemoryCapabilityPanel } from '../Memory/Controls';
import { SearchAdvancedControls } from '../Search/Controls';
import { ModelBuiltinSearchNote } from '../Search/ModelBuiltinSearch';
import { ModelBuiltinSearchRowId } from './capabilityTools';
import { DETAIL_ICON_SIZE, SKILL_ICON_SIZE } from './constants';
import { officialTag } from './officialTag';
import ToolItemDetailPopover from './ToolItemDetailPopover';

/** The on/off half of a row's policy, which is all a capability row offers. */
export type CapabilityPolicyMode = 'auto' | 'disabled';

/** The two states every capability row can be put in. */
const CAPABILITY_MODES: CapabilityPolicyMode[] = ['auto', 'disabled'];

/** What a capability row hands to the picker's row builder. */
export interface CapabilityRowInput {
  extraTag: ReactNode;
  icon: ReactNode;
  id: string;
  modeOverride: CapabilityPolicyMode;
  panelExtra: ReactNode;
  popoverContent: ReactNode;
  searchText: string;
  supportedModes: CapabilityPolicyMode[];
  title: string;
}

export interface CapabilityRowsParams<T> {
  /** The picker's own row builder: a capability row is built like any other. */
  createManagedSkillItem: (item: CapabilityRowInput) => T;
  isMemoryEnabled: boolean;
  isSearchEnabled: boolean;
  /** The search a model does on its own (self-use branch). */
  modelSearch: { enabled: boolean; locked: boolean; offered: boolean };
  t: TFunction<'setting'>;
}

interface CapabilityRowSpec {
  avatar?: string;
  enabled: boolean;
  /** The icon of a row whose capability has no avatar of its own. */
  fallbackIcon?: LucideIcon;
  id: string;
  /** Left out entirely when false: there is nothing this model could switch. */
  offered?: boolean;
  panelExtra: ReactNode;
  /** None for a model that cannot stop searching: the row is on and stays on. */
  supportedModes?: CapabilityPolicyMode[];
}

/**
 * The rows whose on/off lives in chatConfig rather than in the agent's plugin
 * list: memory, web browsing, and — a row apart from the web browsing tool
 * (self-use branch) — the search a model does on its own. Each is switched
 * through the same "..." menu as every other row and carries its settings
 * under it, so the two searches can be on together or one at a time.
 */
export function buildCapabilityRows<T>({
  createManagedSkillItem,
  isMemoryEnabled,
  isSearchEnabled,
  modelSearch,
  t,
}: CapabilityRowsParams<T>): T[] {
  const rows: CapabilityRowSpec[] = [
    {
      avatar: MemoryManifest.meta?.avatar,
      enabled: isMemoryEnabled,
      id: MemoryManifest.identifier,
      panelExtra: <MemoryCapabilityPanel />,
    },
    {
      avatar: WebBrowsingManifest.meta?.avatar,
      enabled: isSearchEnabled,
      id: WebBrowsingManifest.identifier,
      panelExtra: <SearchAdvancedControls />,
    },
    {
      enabled: modelSearch.enabled,
      fallbackIcon: Search,
      id: ModelBuiltinSearchRowId,
      offered: modelSearch.offered,
      panelExtra: <ModelBuiltinSearchNote />,
      supportedModes: modelSearch.locked ? [] : CAPABILITY_MODES,
    },
  ];

  return rows.flatMap(
    ({
      avatar,
      enabled,
      fallbackIcon = SkillsIcon,
      id,
      offered = true,
      panelExtra,
      supportedModes = CAPABILITY_MODES,
    }) => {
      if (!offered) return [];

      const title = t(`tools.builtins.${id}.title`, { defaultValue: id });

      return [
        createManagedSkillItem({
          extraTag: officialTag,
          icon: avatar ? (
            <Avatar avatar={avatar} shape={'square'} size={SKILL_ICON_SIZE} />
          ) : (
            <Icon icon={fallbackIcon} size={SKILL_ICON_SIZE} />
          ),
          id,
          modeOverride: enabled ? 'auto' : 'disabled',
          panelExtra,
          popoverContent: (
            <ToolItemDetailPopover
              description={t(`tools.builtins.${id}.description`, { defaultValue: '' })}
              identifier={id}
              sourceLabel={t('skillStore.tabs.lobehub')}
              title={title}
              icon={
                avatar ? (
                  <Avatar avatar={avatar} shape={'square'} size={36} />
                ) : (
                  <Icon icon={fallbackIcon} size={DETAIL_ICON_SIZE} />
                )
              }
            />
          ),
          searchText: `${title} ${id}`,
          supportedModes,
          title,
        }),
      ];
    },
  );
}
