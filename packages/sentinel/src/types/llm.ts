/**
 * Sentinel LLM 接口定义
 *
 * 独立于 @colomind/types，Sentinel 自定义的最小 LLM Provider 接口
 */

export interface ILLMProvider {
  name: string
  chat(messages: ILLMMessage[], options?: ILLMOptions): Promise<ILLMResponse>
  chatStream(messages: ILLMMessage[], options?: ILLMOptions): AsyncIterable<ILLMStreamChunk>
}

export interface ILLMMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | ILLMContentBlock[]
  name?: string
  tool_call_id?: string
}

export type ILLMTextContent = { type: 'text'; text: string }
export type ILLMImageUrlContent = {
  type: 'image_url'
  image_url: { url: string; detail?: 'low' | 'high' | 'auto' }
}
export type ILLMAudioContent = { type: 'input_audio'; input_audio: { data: string; format: string } }
export type ILLMContentBlock = ILLMTextContent | ILLMImageUrlContent | ILLMAudioContent

export interface ILLMOptions {
  model?: string
  temperature?: number
  max_tokens?: number
  maxTokens?: number
  stream?: boolean
  tools?: ILLMToolDefinition[]
}

export interface ILLMToolDefinition {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

export interface ILLMResponse {
  content: string | ILLMContentBlock[]
  toolCalls?: ILLMToolCall[]
  usage?: { inputTokens: number; outputTokens: number }
}

export interface ILLMStreamChunk {
  type: 'text' | 'tool_call' | 'done'
  content?: string
  toolCall?: ILLMToolCall
}

export interface ILLMToolCall {
  name: string
  args: Record<string, unknown>
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}
