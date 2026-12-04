import type { APIGatewayProxyEventV2WithLambdaAuthorizer } from 'aws-lambda';

export type AuthCtx = { consumerId: string; scopes: string };

export function internalEvent(
  method: string,
  path: string,
  opts: {
    auth?: AuthCtx | null;
    body?: unknown;
    rawBody?: string;
    query?: Record<string, string>;
  } = {},
): APIGatewayProxyEventV2WithLambdaAuthorizer<AuthCtx> {
  const auth = opts.auth === undefined ? { consumerId: 'c1', scopes: '' } : opts.auth;
  return {
    version: '2.0',
    routeKey: '$default',
    rawPath: path,
    rawQueryString: '',
    headers: { 'content-type': 'application/json' },
    queryStringParameters: opts.query,
    body: opts.rawBody ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
    isBase64Encoded: false,
    requestContext: {
      accountId: '1',
      apiId: 'a',
      domainName: 'x',
      domainPrefix: 'x',
      http: { method, path, protocol: 'HTTP/1.1', sourceIp: '1.1.1.1', userAgent: 't' },
      requestId: 'r',
      routeKey: '$default',
      stage: '$default',
      time: '',
      timeEpoch: 0,
      ...(auth ? { authorizer: { lambda: auth } } : {}),
    },
  } as unknown as APIGatewayProxyEventV2WithLambdaAuthorizer<AuthCtx>;
}
