/**
 * Watch App 类型定义
 */

export interface SentinelHealthStatus {
  status: 'healthy' | 'degraded' | 'dead'
  eventLoopLag: number
  lastBeat: number
}

export interface SentinelStatus {
  enabled: boolean
  mode: 'active' | 'standby' | 'disabled'
  healthStatus: SentinelHealthStatus
  activeSessions: number
  blockedToday: number
  lastAlert?: number
}

export interface AgentHealthStatus {
  id: string
  name?: string
  status: 'healthy' | 'unhealthy' | 'dead'
  lastHeartbeat: number
  missedBeats: number
  sessionCount: number
  avgResponseTime?: number
}

export interface WatchSessionState {
  id: string
  agentId: string
  agentName?: string
  status: 'idle' | 'processing' | 'blocked' | 'error'
  currentTask?: string
  taskProgress: number
  lastActivity: number
  timeoutStage?: 'normal' | 'warning' | 'prompt' | 'takeover'
}

export interface QuickCommand {
  id: string
  name: string
  icon: string
  action: string
  confirmation: boolean
  params?: Record<string, unknown>
}

export interface WatchSummary {
  sentinel: {
    status: string
    eventLoopLag: number
    lastBeat: number
  }
  agents: {
    total: number
    healthy: number
    unhealthy: number
  }
  sessions: {
    active: number
    warning: number
    takeover: number
  }
  quickCommands: QuickCommand[]
}

export type WatchNotificationType =
  | 'security_alert'
  | 'session_timeout'
  | 'agent_dead'
  | 'health_degraded'
  | 'command_result'

export interface WatchNotificationPayload {
  type: WatchNotificationType
  priority: 'high' | 'normal' | 'low'
  title: string
  body: string
  data: Record<string, unknown>
  timestamp: number
}

export interface SecurityAlertPayload extends WatchNotificationPayload {
  type: 'security_alert'
  data: {
    sessionId: string
    reason: 'input_blocked' | 'output_blocked' | 'timeout' | 'rate_limit'
    message: string
  }
}

export interface SessionTimeoutPayload extends WatchNotificationPayload {
  type: 'session_timeout'
  data: {
    sessionId: string
    agentId: string
    stage: 'warning' | 'prompt' | 'takeover'
    elapsed: number
  }
}

export interface AgentDeadPayload extends WatchNotificationPayload {
  type: 'agent_dead'
  data: {
    agentId: string
    agentName?: string
    lastHeartbeat: number
  }
}

export interface WatchDeviceRegistration {
  deviceToken: string
  userId: string
  deviceName?: string
}

export interface SessionActionRequest {
  action: 'pause' | 'resume' | 'terminate' | 'touch'
}

export interface CommandResult {
  success: boolean
  message?: string
  data?: Record<string, unknown>
}
