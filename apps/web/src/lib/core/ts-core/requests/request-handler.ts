// The shape of a request handler: it gets the request's payload and the core state, and returns
// the result or throws a CoreFailure. Events go out through the state while it runs, before the
// response, so the UI has the change when the request's promise resolves. Long requests (imports)
// return a promise and run as a job (../core-job.ts), so `cancel` can reach them.
import type { RequestPayload, RequestResult, RequestType } from "@dbtablesketch/core-protocol";

import type { CoreState } from "../core-state";

export type RequestHandler<Type extends RequestType> = (
  payload: RequestPayload<Type>,
  state: CoreState,
) => RequestResult<Type> | Promise<RequestResult<Type>>;

/** One handler per supported request; a request without one is `unsupported` by this core. */
export type RequestHandlers = { [Type in RequestType]?: RequestHandler<Type> };
