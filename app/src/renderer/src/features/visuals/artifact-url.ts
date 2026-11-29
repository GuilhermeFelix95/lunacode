const ARTIFACT = /https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9_-]+(?:[/?#][^\s"'<>)\]]*)?/;

/** The Claude Artifact page an agent's tool result points to, if any. */
export function artifactUrl(output: string): string | null {
  return ARTIFACT.exec(output)?.[0] ?? null;
}
