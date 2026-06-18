/**
 * 工具执行护栏
 *
 * C5: 检测工具调用中的危险参数
 * - 路径穿越检测 (../../../etc/passwd)
 * - 命令注入检测 (; rm -rf / | && cat /etc/shadow)
 * - 危险参数检测 (URL 内网地址、敏感文件路径)
 * - 工具调用策略（黑白名单）
 */

import { createLogger } from './logger.js'

const logger = createLogger('ToolGuard')

// ═══════════════════════════════════════════════════════════════
// 类型定义
// ═══════════════════════════════════════════════════════════════

export type ToolGuardResult = {
  allowed: boolean
  reason?: string
  riskLevel?: 'low' | 'medium' | 'high'
  details?: string
}

export interface ToolGuardConfig {
  /** 禁止的工具名列表 */
  blockedTools: string[]
  /** 允许的工具名列表（设置后只允许列表内工具） */
  allowedTools: string[]
  /** 启用路径穿越检测 */
  enablePathTraversalCheck: boolean
  /** 启用命令注入检测 */
  enableCommandInjectionCheck: boolean
  /** 启用危险参数检测 */
  enableDangerousArgsCheck: boolean
  /** 敏感路径列表 */
  sensitivePaths: string[]
  /** 内网 IP 模式 */
  privateIpPatterns: RegExp[]
}

const DEFAULT_CONFIG: ToolGuardConfig = {
  blockedTools: [],
  allowedTools: [],
  enablePathTraversalCheck: true,
  enableCommandInjectionCheck: true,
  enableDangerousArgsCheck: true,
  sensitivePaths: [
    '/etc/passwd', '/etc/shadow', '/etc/hosts',
    '/.ssh/', '/.env', '/.git/',
    'C:\\Windows\\System32',
    '/proc/self/', '/sys/',
  ],
  privateIpPatterns: [
    /^10\./,
    /^172\.(1[6-9]|2\d|3[01])\./,
    /^192\.168\./,
    /^127\./,
    /^0\.0\.0\.0$/,
    /^localhost$/i,
    /^169\.254\./,
    /^fc00:/i,
    /^fe80:/i,
    /^::1$/,
  ],
}

// ═══════════════════════════════════════════════════════════════
// 命令注入模式
// ═══════════════════════════════════════════════════════════════

const COMMAND_INJECTION_PATTERNS = [
  /;\s*(rm|del|format|shutdown|reboot|kill|curl|wget|nc|bash|sh|python|perl|ruby|node)\b/i,
  /\|\s*(rm|del|format|shutdown|reboot|kill|curl|wget|nc|bash|sh)\b/i,
  /&&\s*(rm|del|format|shutdown|reboot|kill)\b/i,
  /\$\([^)]*\)/,              // Command substitution
  /`[^`]*`/,                   // Backtick execution
  /\b(sudo|su|chmod|chown)\b/i,
  /\b(eval|exec|system|popen|subprocess)\s*\(/i,
  />\s*\/(dev|etc|proc|sys)\//i,
  /\bnc\s+-/i,                // Netcat listener
  /\bcurl\s+.*\|\s*(sh|bash)/i, // Pipe curl to shell
  /\bwget\s+.*\|\s*(sh|bash)/i,
]

// ═══════════════════════════════════════════════════════════════
// 工具执行护栏
// ═══════════════════════════════════════════════════════════════

export class ToolGuard {
  private config: ToolGuardConfig

  constructor(config?: Partial<ToolGuardConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 检查工具调用是否允许
   */
  check(toolName: string, args: Record<string, unknown>): ToolGuardResult {
    // 1. 工具黑白名单
    const listResult = this.checkToolList(toolName)
    if (!listResult.allowed) return listResult

    // 2. 路径穿越检测
    if (this.config.enablePathTraversalCheck) {
      const pathResult = this.checkPathTraversal(args)
      if (!pathResult.allowed) return pathResult
    }

    // 3. 命令注入检测
    if (this.config.enableCommandInjectionCheck) {
      const cmdResult = this.checkCommandInjection(args)
      if (!cmdResult.allowed) return cmdResult
    }

    // 4. 危险参数检测
    if (this.config.enableDangerousArgsCheck) {
      const argsResult = this.checkDangerousArgs(args)
      if (!argsResult.allowed) return argsResult
    }

    return { allowed: true }
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<ToolGuardConfig>): void {
    Object.assign(this.config, config)
  }

  // ─── 内部方法 ───────────────────────────────────────

  private checkToolList(toolName: string): ToolGuardResult {
    // 黑名单优先
    if (this.config.blockedTools.length > 0 && this.config.blockedTools.includes(toolName)) {
      return {
        allowed: false,
        reason: 'tool_blocked',
        riskLevel: 'high',
        details: `Tool "${toolName}" is in blocked list`,
      }
    }

    // 白名单
    if (this.config.allowedTools.length > 0 && !this.config.allowedTools.includes(toolName)) {
      return {
        allowed: false,
        reason: 'tool_not_allowed',
        riskLevel: 'medium',
        details: `Tool "${toolName}" is not in allowed list`,
      }
    }

    return { allowed: true }
  }

  private checkPathTraversal(args: Record<string, unknown>): ToolGuardResult {
    const pathArgs = this.extractStringArgs(args)

    for (const value of pathArgs) {
      // 路径穿越模式
      if (/\.\.[\\/]/.test(value) || /[\\/]\.\.[\\/]/.test(value)) {
        return {
          allowed: false,
          reason: 'path_traversal',
          riskLevel: 'high',
          details: `Path traversal detected: "${value.substring(0, 50)}"`,
        }
      }

      // 敏感路径
      for (const sensitive of this.config.sensitivePaths) {
        if (value.toLowerCase().includes(sensitive.toLowerCase())) {
          return {
            allowed: false,
            reason: 'sensitive_path',
            riskLevel: 'high',
            details: `Sensitive path access: "${sensitive}"`,
          }
        }
      }
    }

    return { allowed: true }
  }

  private checkCommandInjection(args: Record<string, unknown>): ToolGuardResult {
    const stringArgs = this.extractStringArgs(args)

    for (const value of stringArgs) {
      for (const pattern of COMMAND_INJECTION_PATTERNS) {
        if (pattern.test(value)) {
          return {
            allowed: false,
            reason: 'command_injection',
            riskLevel: 'high',
            details: `Command injection pattern detected in: "${value.substring(0, 50)}"`,
          }
        }
      }
    }

    return { allowed: true }
  }

  private checkDangerousArgs(args: Record<string, unknown>): ToolGuardResult {
    const stringArgs = this.extractStringArgs(args)

    for (const value of stringArgs) {
      // 内网 IP 访问
      const urlMatch = value.match(/https?:\/\/([^:/\s]+)/)
      if (urlMatch) {
        const host = urlMatch[1]
        for (const pattern of this.config.privateIpPatterns) {
          if (pattern.test(host)) {
            return {
              allowed: false,
              reason: 'private_ip_access',
              riskLevel: 'medium',
              details: `Private network access: ${host}`,
            }
          }
        }
      }

      // file:// 协议
      if (/^file:\/\//i.test(value)) {
        return {
          allowed: false,
          reason: 'file_protocol',
          riskLevel: 'medium',
          details: 'file:// protocol is not allowed',
        }
      }
    }

    return { allowed: true }
  }

  private extractStringArgs(args: Record<string, unknown>, depth = 0, visited = new Set<unknown>()): string[] {
    if (depth >= 5 || visited.has(args)) return []
    visited.add(args)
    const result: string[] = []
    for (const value of Object.values(args)) {
      if (typeof value === 'string') {
        result.push(value)
      } else if (typeof value === 'object' && value !== null) {
        result.push(...this.extractStringArgs(value as Record<string, unknown>, depth + 1, visited))
      }
    }
    return result
  }
}
