export type TranscriptionResult = {
  text: string;
  provider: "openai";
  model: string;
};

export interface TranscriptionProvider {
  transcribe(
    audio: Blob,
    filename: string
  ): Promise<TranscriptionResult>;
}
