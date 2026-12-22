import { MemoryManifest } from '@lobechat/builtin-tool-memory';
import { WebBrowsingManifest } from '@lobechat/builtin-tool-web-browsing';
import { describe, expect, it } from 'vitest';

import {
  isCapabilityTool,
  ModelBuiltinSearchRowId,
  resolveCapabilityConfigPatch,
} from './capabilityTools';

describe('capabilityTools', () => {
  describe('isCapabilityTool', () => {
    it('recognises memory, web browsing and the search a model does on its own', () => {
      expect(isCapabilityTool(MemoryManifest.identifier)).toBe(true);
      expect(isCapabilityTool(WebBrowsingManifest.identifier)).toBe(true);
      expect(isCapabilityTool(ModelBuiltinSearchRowId)).toBe(true);
    });

    it('leaves ordinary skills on the plugin policy', () => {
      expect(isCapabilityTool('some-mcp-plugin')).toBe(false);
    });
  });

  describe('resolveCapabilityConfigPatch', () => {
    it('turns memory off through chatConfig while keeping it on for Auto', () => {
      expect(resolveCapabilityConfigPatch(MemoryManifest.identifier, 'disabled')).toEqual({
        memory: { enabled: false },
      });
      expect(resolveCapabilityConfigPatch(MemoryManifest.identifier, 'auto')).toEqual({
        memory: { enabled: true },
      });
    });

    it('maps web browsing Auto/Disable onto the search mode', () => {
      expect(resolveCapabilityConfigPatch(WebBrowsingManifest.identifier, 'disabled')).toEqual({
        searchMode: 'off',
      });
      expect(resolveCapabilityConfigPatch(WebBrowsingManifest.identifier, 'auto')).toEqual({
        searchMode: 'auto',
      });
    });

    it('keeps the capability on when it is Pinned, like Auto', () => {
      expect(resolveCapabilityConfigPatch(MemoryManifest.identifier, 'pinned')).toEqual({
        memory: { enabled: true },
      });
      expect(resolveCapabilityConfigPatch(WebBrowsingManifest.identifier, 'pinned')).toEqual({
        searchMode: 'auto',
      });
    });

    // ROOT CAUSE (self-use branch): the model's own search had no switch of its
    // own — it was a setting under the web browsing row, and the two searches
    // could not be listed, or switched, apart from each other.
    it('switches the search a model does on its own through its own chatConfig field', () => {
      expect(resolveCapabilityConfigPatch(ModelBuiltinSearchRowId, 'auto')).toEqual({
        useModelBuiltinSearch: true,
      });
      expect(resolveCapabilityConfigPatch(ModelBuiltinSearchRowId, 'disabled')).toEqual({
        useModelBuiltinSearch: false,
      });
    });

    it('returns no patch for a tool that is not a capability', () => {
      expect(resolveCapabilityConfigPatch('some-mcp-plugin', 'disabled')).toBeUndefined();
      expect(resolveCapabilityConfigPatch('some-mcp-plugin', 'pinned')).toBeUndefined();
    });
  });
});
