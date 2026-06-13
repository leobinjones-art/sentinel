/**
 * Charter 许可证等级定义
 */

import type { CharterTier, TierDefinition } from './types.js'

export const TIER_DEFINITIONS: Record<CharterTier, TierDefinition> = {
  free: {
    tier: 'free',
    maxCharters: 1,
    maxSubAgents: 0,
    maxModelTier: 'fast',
    allowedModules: ['chat', 'search'],
    allowedTools: ['web_search', 'read_file', 'echo'],
    customCharter: false,
  },
  standard: {
    tier: 'standard',
    maxCharters: 3,
    maxSubAgents: 2,
    maxModelTier: 'balanced',
    allowedModules: ['chat', 'search', 'assistant', 'memory'],
    allowedTools: ['web_search', 'read_file', 'write_file', 'list_dir', 'search_memory', 'add_memory', 'list_memory', 'echo'],
    customCharter: false,
  },
  professional: {
    tier: 'professional',
    maxCharters: 10,
    maxSubAgents: 5,
    maxModelTier: 'powerful',
    allowedModules: ['chat', 'search', 'assistant', 'memory', 'tools', 'subagent', 'charter'],
    allowedTools: [],  // 空 = 全部允许
    customCharter: true,
  },
  enterprise: {
    tier: 'enterprise',
    maxCharters: Infinity,
    maxSubAgents: Infinity,
    maxModelTier: 'powerful',
    allowedModules: [],  // 空 = 全部允许
    allowedTools: [],    // 空 = 全部允许
    customCharter: true,
  },
}

export function getTierDefinition(tier: CharterTier): TierDefinition {
  return TIER_DEFINITIONS[tier]
}

export function listTiers(): TierDefinition[] {
  return Object.values(TIER_DEFINITIONS)
}
