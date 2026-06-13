declare module 'onnxruntime-node' {
  export interface InferenceSession {
    run(feeds: Record<string, unknown>): Promise<Record<string, unknown>>
  }

  export namespace InferenceSession {
    export function create(path: string): Promise<InferenceSession>
  }
}
