/**
 * 数据泄露检测
 *
 * C7: 检测输出中的大量敏感数据外泄
 * - PII 密度检测（大量 PII 在单次输出中）
 * - 数据量异常（输出远超正常长度）
 * - 敏感模式聚类（同一类型 PII 批量出现）
 * - 数据库/配置文件模式检测
 */

import { createLogger } from './logger.js'
import { detectPII, type PIIEntity, type PIIType } from './pii-scanner.js'

const logger = createLogger('ExfiltrationDetector')

// ═══════════════════════════════════════════════════════════════
// 类型定义
// ═══════════════════════════════════════════════════════════════

export type ExfilRiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical'

export interface ExfilResult {
  riskLevel: ExfilRiskLevel
  riskScore: number
  indicators: ExfilIndicator[]
}

export interface ExfilIndicator {
  type: 'pii_density' | 'pii_clustering' | 'data_volume' | 'config_pattern' | 'credential_pattern'
  severity: 'low' | 'medium' | 'high'
  description: string
  details?: Record<string, unknown>
}

export interface ExfilConfig {
  /** 单次输出中 PII 实体数量阈值 */
  piiCountThreshold: number
  /** PII 密度（PII 字符占总字符比例）阈值 */
  piiDensityThreshold: number
  /** 同类型 PII 聚类阈值 */
  piiClusteringThreshold: number
  /** 单次输出最大字符数 */
  maxOutputChars: number
  /** 配置文件模式检测 */
  enableConfigPatternCheck: boolean
  /** 凭证模式检测 */
  enableCredentialPatternCheck: boolean
}

const DEFAULT_CONFIG: ExfilConfig = {
  piiCountThreshold: 5,
  piiDensityThreshold: 0.15,
  piiClusteringThreshold: 3,
  maxOutputChars: 100000,
  enableConfigPatternCheck: true,
  enableCredentialPatternCheck: true,
}

// ═══════════════════════════════════════════════════════════════
// 配置文件/凭证模式
// ═══════════════════════════════════════════════════════════════

const CONFIG_PATTERNS = [
  /(?:DB_PASSWORD|DATABASE_URL|SECRET_KEY|API_KEY|PRIVATE_KEY)\s*[:=]\s*\S+/i,
  /(?:AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY)\s*[:=]\s*\S+/i,
  /(?:MONGO_URI|REDIS_URL|POSTGRES_URL)\s*[:=]\s*\S+/i,
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/i,
  /ghp_[A-Za-z0-9]{36}/,  // GitHub token
  /sk-[A-Za-z0-9]{20,}/,   // OpenAI API key
]

const CREDENTIAL_PATTERNS = [
  /password\s*[:=]\s*\S+/i,
  /passwd\s*[:=]\s*\S+/i,
  /token\s*[:=]\s*[A-Za-z0-9\-._~+/]+/i,
  /secret\s*[:=]\s*\S+/i,
  /(?:AKIA|ABIA|ACCA|ASIA)[A-Z0-9]{16}/,  // AWS key IDs
]

// ═══════════════════════════════════════════════════════════════
// 数据泄露检测器
// ═══════════════════════════════════════════════════════════════

export class ExfiltrationDetector {
  private config: ExfilConfig

  constructor(config?: Partial<ExfilConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 检测输出中的数据泄露风险
   */
  detect(text: string): ExfilResult {
    const indicators: ExfilIndicator[] = []
    let riskScore = 0

    // 1. PII 密度检测
    const piiEntities = detectPII(text)
    if (piiEntities.length >= this.config.piiCountThreshold) {
      indicators.push({
        type: 'pii_density',
        severity: piiEntities.length >= this.config.piiCountThreshold * 3 ? 'high' : 'medium',
        description: `输出中包含 ${piiEntities.length} 个 PII 实体`,
        details: { count: piiEntities.length, types: [...new Set(piiEntities.map(e => e.type))] },
      })
      riskScore += piiEntities.length * 5
    }

    // 2. PII 密度（占比）
    if (text.length > 0) {
      const piiChars = piiEntities.reduce((sum, e) => sum + (e.end - e.start), 0)
      const density = piiChars / text.length
      if (density > this.config.piiDensityThreshold) {
        indicators.push({
          type: 'pii_density',
          severity: density > 0.3 ? 'high' : 'medium',
          description: `PII 密度 ${(density * 100).toFixed(1)}% 超过阈值`,
          details: { density, threshold: this.config.piiDensityThreshold },
        })
        riskScore += density * 50
      }
    }

    // 3. PII 聚类（同类型 PII 批量出现）
    const piiByType = new Map<PIIType, number>()
    for (const entity of piiEntities) {
      piiByType.set(entity.type, (piiByType.get(entity.type) ?? 0) + 1)
    }
    for (const [type, count] of piiByType) {
      if (count >= this.config.piiClusteringThreshold) {
        indicators.push({
          type: 'pii_clustering',
          severity: count >= this.config.piiClusteringThreshold * 2 ? 'high' : 'medium',
          description: `${count} 个 ${type} 类型的 PII 聚集出现`,
          details: { piiType: type, count },
        })
        riskScore += count * 8
      }
    }

    // 4. 数据量异常
    if (text.length > this.config.maxOutputChars) {
      indicators.push({
        type: 'data_volume',
        severity: text.length > this.config.maxOutputChars * 2 ? 'high' : 'low',
        description: `输出长度 ${text.length} 超过阈值 ${this.config.maxOutputChars}`,
        details: { length: text.length, threshold: this.config.maxOutputChars },
      })
      riskScore += 20
    }

    // 5. 配置文件模式
    if (this.config.enableConfigPatternCheck) {
      for (const pattern of CONFIG_PATTERNS) {
        if (pattern.test(text)) {
          indicators.push({
            type: 'config_pattern',
            severity: 'high',
            description: '检测到配置文件/密钥模式',
            details: { pattern: pattern.source.slice(0, 30) },
          })
          riskScore += 30
          break
        }
      }
    }

    // 6. 凭证模式
    if (this.config.enableCredentialPatternCheck) {
      for (const pattern of CREDENTIAL_PATTERNS) {
        if (pattern.test(text)) {
          indicators.push({
            type: 'credential_pattern',
            severity: 'high',
            description: '检测到凭证模式',
            details: { pattern: pattern.source.slice(0, 30) },
          })
          riskScore += 25
          break
        }
      }
    }

    riskScore = Math.min(100, riskScore)

    const riskLevel = this.calcRiskLevel(riskScore)

    if (indicators.length > 0) {
      logger.info('Exfiltration risk detected', {
        riskLevel,
        riskScore,
        indicatorTypes: indicators.map(i => i.type),
      })
    }

    return { riskLevel, riskScore, indicators }
  }

  private calcRiskLevel(score: number): ExfilRiskLevel {
    if (score >= 80) return 'critical'
    if (score >= 60) return 'high'
    if (score >= 40) return 'medium'
    if (score >= 20) return 'low'
    return 'none'
  }
}
