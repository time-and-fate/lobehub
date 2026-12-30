import { type LobeDefaultAiModelListItem, resolveMediaAbilities } from 'model-bank';

interface ResolveModelMediaCapabilitiesParams {
  builtinModels: LobeDefaultAiModelListItem[];
  model: string;
  provider: string;
  /** The database stores abilities as an untyped JSON column. */
  userAbilities?: unknown;
}

/** Use the same provider-scoped media defaults as the enabled-model list. */
export const resolveModelMediaCapabilities = ({
  builtinModels,
  model,
  provider,
  userAbilities,
}: ResolveModelMediaCapabilitiesParams) => {
  const card = builtinModels.find((item) => item.id === model && item.providerId === provider);
  return resolveMediaAbilities(card?.abilities, userAbilities);
};
