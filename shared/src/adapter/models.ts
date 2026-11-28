/** A model the CLI offers, as reported by the CLI itself. */
export interface ModelInfo {
  /** The CLI's own identifier, passed back verbatim. */
  id: string;
  label: string;
  description?: string;
  /** Effort ids this model accepts; absent when the CLI does not say, empty when it has none. */
  supportedEfforts?: string[];
}
