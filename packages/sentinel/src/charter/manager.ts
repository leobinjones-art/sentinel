/**
 * Charter 许可证管理器
 *
 * 管理:
 * - 许可证定义
 * - 许可证实例（用户申请后）
 * - 文档库
 * - 用户等级
 */

import type {
  CharterDefinition,
  CharterInstance,
  CharterRequest,
  CharterCheckResult,
  CharterStatus,
  DocumentLibrary,
  CharterCapability,
  CharterTier,
  TierDefinition,
  MergedCapabilities,
} from './types.js'
import { BUILTIN_CHARTERS, getBuiltinCharter } from './charters/index.js'
import { BUILTIN_LIBRARIES, getBuiltinLibrary } from './libraries/index.js'
import { TIER_DEFINITIONS, getTierDefinition } from './tiers.js'

// ── 路径模式匹配 ──────────────────────────────────────────────

function matchEndpointPattern(pattern: string, path: string): boolean {
  if (pattern === path) return true
  if (pattern.endsWith('/*')) {
    const prefix = pattern.slice(0, -2)
    return path.startsWith(prefix)
  }
  return false
}

// ── 模型等级比较 ──────────────────────────────────────────────

const TIER_ORDER: Record<string, number> = { fast: 0, balanced: 1, powerful: 2 }

function tierRank(tier?: string): number {
  if (!tier) return -1
  return TIER_ORDER[tier] ?? -1
}

// ── 能力叠加 ──────────────────────────────────────────────

function mergeCapabilities(
  instances: CharterInstance[],
  getDefinition: (id: string) => CharterDefinition | undefined,
): MergedCapabilities {
  const result: MergedCapabilities = {
    allowedModules: new Set(),
    disallowedModules: new Set(),
    allowedTools: new Set(),
    disallowedTools: new Set(),
    allowedEndpoints: new Set(),
    disallowedEndpoints: new Set(),
    allowedModels: new Set(),
    maxSubAgents: 0,
    maxSubAgentRounds: 0,
    maxModelTier: undefined,
    maxOutputLength: 0,
  }

  for (const instance of instances) {
    const def = getDefinition(instance.charterId)
    if (!def) continue

    for (const cap of def.capabilities) {
      for (const m of cap.allowedModules ?? []) result.allowedModules.add(m)
      for (const m of cap.disallowedModules ?? []) result.disallowedModules.add(m)
      for (const t of cap.allowedTools ?? []) result.allowedTools.add(t)
      for (const t of cap.disallowedTools ?? []) result.disallowedTools.add(t)
      for (const e of cap.allowedEndpoints ?? []) result.allowedEndpoints.add(e)
      for (const e of cap.disallowedEndpoints ?? []) result.disallowedEndpoints.add(e)
      for (const m of cap.allowedModels ?? []) result.allowedModels.add(m)

      if (cap.maxSubAgents !== undefined) result.maxSubAgents = Math.max(result.maxSubAgents, cap.maxSubAgents)
      if (cap.maxSubAgentRounds !== undefined) result.maxSubAgentRounds = Math.max(result.maxSubAgentRounds, cap.maxSubAgentRounds)
      if (cap.maxOutputLength !== undefined) result.maxOutputLength = Math.max(result.maxOutputLength, cap.maxOutputLength)

      if (cap.maxModelTier) {
        if (!result.maxModelTier || tierRank(cap.maxModelTier) > tierRank(result.maxModelTier)) {
          result.maxModelTier = cap.maxModelTier
        }
      }
    }
  }

  return result
}

// ── CharterManager ──────────────────────────────────────────────

export class CharterManager {
  private charters: Map<string, CharterDefinition> = new Map()
  private instances: Map<string, CharterInstance> = new Map()
  private libraries: Map<string, DocumentLibrary> = new Map()
  private userCharters: Map<string, Set<string>> = new Map()
  private userTiers: Map<string, CharterTier> = new Map()

  constructor() {
    for (const [type, charter] of Object.entries(BUILTIN_CHARTERS)) {
      this.charters.set(charter.id, charter)
    }
    for (const [name, library] of Object.entries(BUILTIN_LIBRARIES)) {
      this.libraries.set(library.id, library)
    }
  }

  /**
   * 为用户自动激活 default charter（如果尚未激活）
   */
  ensureDefaultCharter(userId: string): void {
    const active = this.getActiveCharters(userId)
    const hasDefault = active.some(i => i.charterId === 'charter-default')
    if (hasDefault) return

    this.requestCharter(userId, { type: 'default', reason: 'auto-activated' })
  }

  // ── 定义管理 ──────────────────────────────────────────────

  getCharterDefinition(id: string): CharterDefinition | undefined {
    return this.charters.get(id)
  }

  getCharterByType(type: string): CharterDefinition | undefined {
    return getBuiltinCharter(type) || this.charters.get(`charter-${type}`)
  }

  listCharterDefinitions(): CharterDefinition[] {
    return Array.from(this.charters.values())
  }

  getLibrary(id: string): DocumentLibrary | undefined {
    return this.libraries.get(id) || getBuiltinLibrary(id)
  }

  addCharterDefinition(definition: CharterDefinition): void {
    this.charters.set(definition.id, definition)
  }

  addLibrary(library: DocumentLibrary): void {
    this.libraries.set(library.id, library)
  }

  // ── 实例生命周期 ──────────────────────────────────────────────

  requestCharter(userId: string, request: CharterRequest): CharterInstance {
    const definition = this.getCharterByType(request.type)
    if (!definition) {
      throw new Error(`Unknown charter type: ${request.type}`)
    }

    const instanceId = `instance-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

    const instance: CharterInstance = {
      id: instanceId,
      charterId: definition.id,
      userId,
      sessionId: request.sessionId,
      status: 'pending',
      reason: request.reason,
      createdAt: Date.now(),
    }

    this.instances.set(instanceId, instance)

    if (!this.userCharters.has(userId)) {
      this.userCharters.set(userId, new Set())
    }
    this.userCharters.get(userId)!.add(instanceId)

    if (!definition.requireConfirmation) {
      this.activateCharter(instanceId, userId)
    }

    return instance
  }

  activateCharter(instanceId: string, approvedBy: string): CharterInstance {
    const instance = this.instances.get(instanceId)
    if (!instance) {
      throw new Error(`Instance not found: ${instanceId}`)
    }

    if (instance.status !== 'pending') {
      throw new Error(`Instance already processed: ${instance.status}`)
    }

    const definition = this.getCharterDefinition(instance.charterId)
    if (!definition) {
      throw new Error(`Definition not found: ${instance.charterId}`)
    }

    const now = Date.now()
    instance.status = 'active'
    instance.approvedAt = now
    instance.approvedBy = approvedBy
    instance.activatedAt = now
    instance.expiresAt = definition.validityMs > 0 ? now + definition.validityMs : undefined

    return instance
  }

  revokeCharter(instanceId: string, reason: string): CharterInstance {
    const instance = this.instances.get(instanceId)
    if (!instance) {
      throw new Error(`Instance not found: ${instanceId}`)
    }

    instance.status = 'revoked'
    instance.revokedReason = reason

    return instance
  }

  getUserCharters(userId: string): CharterInstance[] {
    const ids = this.userCharters.get(userId)
    if (!ids) return []

    return Array.from(ids)
      .map((id) => this.instances.get(id))
      .filter((instance): instance is CharterInstance => instance !== undefined)
  }

  getActiveCharters(userId: string): CharterInstance[] {
    const now = Date.now()
    return this.getUserCharters(userId).filter((instance) => {
      if (instance.status !== 'active') return false
      if (instance.expiresAt && now > instance.expiresAt) {
        instance.status = 'expired'
        return false
      }
      return true
    })
  }

  getInstance(instanceId: string): CharterInstance | undefined {
    return this.instances.get(instanceId)
  }

  getInstanceStatus(instanceId: string): CharterStatus | undefined {
    return this.instances.get(instanceId)?.status
  }

  cleanupExpired(): number {
    const now = Date.now()
    let count = 0

    for (const instance of this.instances.values()) {
      if (instance.status === 'active' && instance.expiresAt && now > instance.expiresAt) {
        instance.status = 'expired'
        count++
      }
    }

    return count
  }

  getCharterLibrary(charterId: string): DocumentLibrary | undefined {
    const definition = this.getCharterDefinition(charterId)
    if (!definition) return undefined

    return this.getLibrary(definition.libraryId)
  }

  // ── Tier 管理 ──────────────────────────────────────────────

  setUserTier(userId: string, tier: CharterTier): void {
    this.userTiers.set(userId, tier)
  }

  getUserTier(userId: string): TierDefinition {
    const tier = this.userTiers.get(userId) || 'standard'
    return getTierDefinition(tier)
  }

  // ── 能力叠加 ──────────────────────────────────────────────

  getMergedCapabilities(userId: string): MergedCapabilities {
    const active = this.getActiveCharters(userId)
    return mergeCapabilities(active, (id) => this.getCharterDefinition(id))
  }

  // ── 检查方法 ──────────────────────────────────────────────

  checkCapability(userId: string, capabilityName: string, toolName?: string): CharterCheckResult {
    const activeCharters = this.getActiveCharters(userId)

    for (const instance of activeCharters) {
      const definition = this.getCharterDefinition(instance.charterId)
      if (!definition) continue

      for (const capability of definition.capabilities) {
        if (capability.name === capabilityName) {
          if (toolName) {
            if (capability.disallowedTools?.includes(toolName)) {
              continue
            }
            if (capability.allowedTools && !capability.allowedTools.includes(toolName)) {
              continue
            }
          }

          return {
            allowed: true,
            charter: instance,
            capability,
          }
        }
      }
    }

    return {
      allowed: false,
      reason: `No active charter with capability: ${capabilityName}`,
    }
  }

  checkTool(userId: string, toolName: string): CharterCheckResult {
    const merged = this.getMergedCapabilities(userId)

    if (merged.disallowedTools.has(toolName)) {
      return { allowed: false, reason: `Tool "${toolName}" is disallowed` }
    }

    if (merged.allowedTools.size > 0 && !merged.allowedTools.has(toolName)) {
      return { allowed: false, reason: `Tool "${toolName}" not in allowed list` }
    }

    if (merged.allowedTools.size === 0 && merged.disallowedTools.size === 0) {
      // No charter with tool definitions — check tier
      const tier = this.getUserTier(userId)
      if (tier.allowedTools.length > 0 && !tier.allowedTools.includes(toolName)) {
        return { allowed: false, reason: `Tool "${toolName}" not allowed by tier "${tier.tier}"` }
      }
    }

    return { allowed: true }
  }

  checkModule(userId: string, moduleName: string): CharterCheckResult {
    const merged = this.getMergedCapabilities(userId)

    if (merged.disallowedModules.has(moduleName)) {
      return { allowed: false, reason: `Module "${moduleName}" is disallowed` }
    }

    if (merged.allowedModules.size > 0 && !merged.allowedModules.has(moduleName)) {
      return { allowed: false, reason: `Module "${moduleName}" not in allowed list` }
    }

    if (merged.allowedModules.size === 0 && merged.disallowedModules.size === 0) {
      const tier = this.getUserTier(userId)
      if (tier.allowedModules.length > 0 && !tier.allowedModules.includes(moduleName)) {
        return { allowed: false, reason: `Module "${moduleName}" not allowed by tier "${tier.tier}"` }
      }
    }

    return { allowed: true }
  }

  checkEndpoint(userId: string, method: string, path: string): CharterCheckResult {
    const merged = this.getMergedCapabilities(userId)

    for (const pattern of merged.disallowedEndpoints) {
      if (matchEndpointPattern(pattern, path)) {
        return { allowed: false, reason: `Endpoint "${method} ${path}" is disallowed` }
      }
    }

    for (const pattern of merged.allowedEndpoints) {
      if (matchEndpointPattern(pattern, path)) {
        return { allowed: true }
      }
    }

    if (merged.allowedEndpoints.size > 0) {
      return { allowed: false, reason: `Endpoint "${method} ${path}" not in allowed list` }
    }

    return { allowed: true }
  }

  checkModel(userId: string, modelId: string): CharterCheckResult {
    const merged = this.getMergedCapabilities(userId)

    if (merged.allowedModels.size > 0 && !merged.allowedModels.has(modelId)) {
      return { allowed: false, reason: `Model "${modelId}" not in allowed list` }
    }

    if (merged.maxModelTier) {
      // 简单启发式：haiku=fast, sonnet=balanced, opus=powerful
      let modelTier: string
      if (/haiku/i.test(modelId)) modelTier = 'fast'
      else if (/sonnet/i.test(modelId)) modelTier = 'balanced'
      else if (/opus/i.test(modelId)) modelTier = 'powerful'
      else if (/gpt-4o-mini/i.test(modelId)) modelTier = 'fast'
      else if (/gpt-4o/i.test(modelId)) modelTier = 'balanced'
      else modelTier = 'balanced'

      if (tierRank(modelTier) > tierRank(merged.maxModelTier)) {
        return { allowed: false, reason: `Model tier "${modelTier}" exceeds max allowed tier "${merged.maxModelTier}"` }
      }
    }

    return { allowed: true }
  }

  checkSubAgentQuota(userId: string, currentCount: number): CharterCheckResult {
    const merged = this.getMergedCapabilities(userId)
    const maxSubAgents = merged.maxSubAgents || this.getUserTier(userId).maxSubAgents

    if (currentCount >= maxSubAgents) {
      return { allowed: false, reason: `Sub-agent quota exceeded: ${currentCount}/${maxSubAgents}` }
    }

    return { allowed: true }
  }

  checkAccess(userId: string, access: {
    module?: string
    endpoint?: string
    tool?: string
    model?: string
  }): CharterCheckResult {
    if (access.module) {
      const result = this.checkModule(userId, access.module)
      if (!result.allowed) return result
    }

    if (access.endpoint) {
      const result = this.checkEndpoint(userId, 'ANY', access.endpoint)
      if (!result.allowed) return result
    }

    if (access.tool) {
      const result = this.checkTool(userId, access.tool)
      if (!result.allowed) return result
    }

    if (access.model) {
      const result = this.checkModel(userId, access.model)
      if (!result.allowed) return result
    }

    return { allowed: true }
  }
}

/**
 * 全局许可证管理器实例
 */
export const charterManager = new CharterManager()

/**
 * 快捷方法
 */

export function requestCharter(userId: string, request: CharterRequest): CharterInstance {
  return charterManager.requestCharter(userId, request)
}

export function activateCharter(instanceId: string, approvedBy: string): CharterInstance {
  return charterManager.activateCharter(instanceId, approvedBy)
}

export function checkCapability(
  userId: string,
  capabilityName: string,
  toolName?: string,
): CharterCheckResult {
  return charterManager.checkCapability(userId, capabilityName, toolName)
}

export function checkTool(userId: string, toolName: string): CharterCheckResult {
  return charterManager.checkTool(userId, toolName)
}

export function getActiveCharters(userId: string): CharterInstance[] {
  return charterManager.getActiveCharters(userId)
}

export function getCharterLibrary(charterId: string): DocumentLibrary | undefined {
  return charterManager.getCharterLibrary(charterId)
}
