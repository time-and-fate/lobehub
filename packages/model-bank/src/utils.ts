import type {
  AiModelSettings,
  AiModelType,
  LobeDefaultAiModelListItem,
  ModelAbilities,
  ModelSearchImplementType,
} from './types';

/** Legacy model rows may omit media fields. Only explicit booleans override the provider card. */
export const resolveMediaAbilities = (
  card: ModelAbilities | null | undefined,
  overrides: unknown,
): Pick<ModelAbilities, 'audio' | 'video' | 'vision'> => {
  const saved =
    overrides && typeof overrides === 'object' ? (overrides as Record<string, unknown>) : {};
  const media: ModelAbilities = {};
  for (const key of ['audio', 'video', 'vision'] as const) {
    const value = typeof saved[key] === 'boolean' ? saved[key] : card?.[key];
    if (typeof value === 'boolean') media[key] = value;
  }
  return media;
};

export interface ResolveSearchDecisionInput {
  modelSearchImpl?: ModelSearchImplementType | null;
  providerSearchMode?: ModelSearchImplementType | null;
  searchMode?: 'auto' | 'off' | 'on';
  useModelBuiltinSearch?: boolean;
}

export interface SearchDecision {
  /** The web browsing switch (`searchMode`) is on; the same fact as `useApplicationBuiltinSearchTool`. */
  enabledSearch: boolean;
  isModelHasBuiltinSearch: boolean;
  isProviderHasBuiltinSearch: boolean;
  useApplicationBuiltinSearchTool: boolean;
  useModelSearch: boolean;
}

/**
 * Resolves the two search routes shared by client and server runtimes. On this
 * branch (self-use) they are independent switches and both can be on:
 *
 * - `useApplicationBuiltinSearchTool`: the application's web browsing tool,
 *   on while the agent's `searchMode` is not `'off'`.
 * - `useModelSearch`: the provider's own search. It is on for a model or
 *   provider whose search cannot be turned off, and otherwise exactly when the
 *   agent turned `useModelBuiltinSearch` on for one that has a search to offer.
 *
 * Upstream made the routes mutually exclusive: selecting the model's search
 * removed the web browsing tool, and switching the tool off switched the
 * model's search off with it.
 */
export const resolveSearchDecision = ({
  modelSearchImpl,
  providerSearchMode,
  searchMode,
  useModelBuiltinSearch,
}: ResolveSearchDecisionInput): SearchDecision => {
  const enabledSearch = searchMode !== 'off';
  const isModelHasBuiltinSearch = !!modelSearchImpl;
  const isProviderHasBuiltinSearch = !!providerSearchMode;
  const isBuiltinSearchInternal =
    modelSearchImpl === 'internal' || providerSearchMode === 'internal';
  const useModelSearch =
    isBuiltinSearchInternal ||
    ((isModelHasBuiltinSearch || isProviderHasBuiltinSearch) && useModelBuiltinSearch === true);

  return {
    enabledSearch,
    isModelHasBuiltinSearch,
    isProviderHasBuiltinSearch,
    useApplicationBuiltinSearchTool: enabledSearch,
    useModelSearch,
  };
};

type ModelSearchSettings = Pick<AiModelSettings, 'searchImpl' | 'searchProvider'>;

const PROVIDER_SEARCH_DEFAULTS: Record<string, ModelSearchSettings> = {
  ai360: { searchImpl: 'params' },
  aihubmix: { searchImpl: 'params' },
  anthropic: { searchImpl: 'params' },
  baichuan: { searchImpl: 'params' },
  default: { searchImpl: 'params' },
  google: { searchImpl: 'params', searchProvider: 'google' },
  hunyuan: { searchImpl: 'params' },
  jina: { searchImpl: 'internal' },
  minimax: { searchImpl: 'params' },
  openai: { searchImpl: 'params' },
  perplexity: { searchImpl: 'internal' },
  qwen: { searchImpl: 'params' },
  spark: { searchImpl: 'params' },
  stepfun: { searchImpl: 'params' },
  vertexai: { searchImpl: 'params', searchProvider: 'google' },
  wenxin: { searchImpl: 'params' },
  xai: { searchImpl: 'params' },
  zhipu: { searchImpl: 'params' },
};

const MODEL_SEARCH_DEFAULTS: Record<string, Record<string, ModelSearchSettings>> = {
  openai: {
    'gpt-4o-mini-search-preview': { searchImpl: 'internal' },
    'gpt-4o-search-preview': { searchImpl: 'internal' },
  },
  spark: {
    'max-32k': { searchImpl: 'internal' },
  },
};

/**
 * Infers search settings for remotely discovered models that only expose abilities.search.
 */
export const resolveModelSearchDefaultSettings = (
  providerId: string | undefined,
  modelId: string,
): ModelSearchSettings =>
  (providerId && MODEL_SEARCH_DEFAULTS[providerId]?.[modelId]) ||
  (providerId && PROVIDER_SEARCH_DEFAULTS[providerId]) ||
  PROVIDER_SEARCH_DEFAULTS.default;

export const isProviderModelAvailable = (
  models: LobeDefaultAiModelListItem[],
  providerId: string,
  id: string,
  expectedType: AiModelType,
): boolean =>
  models.some(
    (model) =>
      model.providerId === providerId &&
      model.id === id &&
      model.enabled !== false &&
      model.type === expectedType,
  );
