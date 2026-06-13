/**
 * 默认许可证 — 自动激活，提供基础访问权限
 */

import type { CharterDefinition } from '../types.js'

export const DEFAULT_CHARTER: CharterDefinition = {
  id: 'charter-default',
  type: 'default',
  name: 'Default Charter',
  description: 'Basic access — modules and tools controlled by user tier',
  capabilities: [
    {
      name: 'basic-chat',
      description: 'Basic chat capability — tool/model access controlled by tier',
      allowedModules: ['chat', 'search', 'assistant', 'memory', 'charter'],
      allowedEndpoints: ['/api/chat/*', '/api/search/*', '/api/sentinel/*', '/api/charter/*', '/api/charters/*', '/api/libraries/*', '/api/assistant/*'],
      maxModelTier: 'balanced',
      maxSubAgents: 0,
    },
  ],
  libraryId: 'library-general',
  validityMs: 0,
  requireConfirmation: false,
  createdAt: Date.now(),
}
