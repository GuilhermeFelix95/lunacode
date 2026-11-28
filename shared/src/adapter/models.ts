/** A model the CLI offers, as reported by the CLI itself. */
export interface ModelInfo {
  /** The CLI's own identifier, passed back verbatim. */
  id: string;
  label: string;
  description?: string;
}
