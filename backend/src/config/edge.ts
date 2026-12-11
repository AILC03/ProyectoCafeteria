export function assertProductionEdgeSecret(
  nodeEnv: string,
  edgeProxySecret: string | undefined,
): void {
  if (nodeEnv === 'production' && !edgeProxySecret)
    throw new Error('Producción requiere secreto edge.');
}
