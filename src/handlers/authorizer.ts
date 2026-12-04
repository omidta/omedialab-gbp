import type {
  APIGatewayRequestAuthorizerEventV2,
  APIGatewaySimpleAuthorizerWithContextResult,
} from 'aws-lambda';
import { getConsumerByKeyHash, type Consumer } from '../data/consumers.js';
import { hashKey } from '../domain/ids.js';

export type AuthorizerContext = { consumerId: string; scopes: string };
type Result = APIGatewaySimpleAuthorizerWithContextResult<AuthorizerContext>;

export interface AuthorizerDeps {
  getConsumerByKeyHash(hash: string): Promise<Consumer | null>;
}

export function createAuthorizer(deps: AuthorizerDeps) {
  return async (event: APIGatewayRequestAuthorizerEventV2): Promise<Result | { isAuthorized: false }> => {
    const key = event.headers?.['x-api-key'];
    if (!key) return { isAuthorized: false };
    const consumer = await deps.getConsumerByKeyHash(hashKey(key));
    if (!consumer) return { isAuthorized: false };
    return {
      isAuthorized: true,
      context: { consumerId: consumer.consumerId, scopes: consumer.scopes.join(' ') },
    };
  };
}

export const handler = createAuthorizer({ getConsumerByKeyHash });
