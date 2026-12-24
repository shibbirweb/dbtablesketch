// The conformance harness (09-core-interface.md, Conformance tests): drives a core only through
// messages over a Transport and reports one result per check. It runs against the TypeScript core
// now and the Rust WASM core later, which may replace it only when both pass (CR-05).
import {
  PROTOCOL_VERSION,
  type ErrorCode,
  type OperationType,
  type RequestResult,
  type RequestType,
  errorCodes,
  operationTypes,
  requestTypes,
} from "../src/index";
import { type ConformanceCheck, conformanceChecks } from "./checks";
import { ConformanceSession, exchange } from "./conformance-session";
import type { Transport } from "./transport";

export type CheckStatus = "passed" | "failed" | "skipped";

export type CheckResult = {
  name: string;
  status: CheckStatus;
  /** Why the check failed, or which capabilities a skipped check needed. */
  problem?: string;
};

export type ConformanceOptions = { timeoutMilliseconds: number };

const defaultOptions: ConformanceOptions = { timeoutMilliseconds: 2000 };

/** The capabilities the core reports in `hello`; none when it does not answer properly. */
async function discoverCapabilities(
  makeTransport: () => Transport,
  timeoutMilliseconds: number,
): Promise<Set<string>> {
  const transport = makeTransport();
  try {
    const reply = await exchange(
      transport,
      { v: PROTOCOL_VERSION, id: 1, type: "hello", payload: { client_version: "conformance" } },
      timeoutMilliseconds,
    );
    const capabilities = reply.ok ? (reply.result as RequestResult<"hello">).capabilities : [];
    return new Set(Array.isArray(capabilities) ? capabilities : []);
  } catch {
    return new Set();
  } finally {
    transport.close();
  }
}

/** Runs every check against a fresh transport each and reports the results. */
export async function runConformance(
  makeTransport: () => Transport,
  options: ConformanceOptions = defaultOptions,
  checks: readonly ConformanceCheck[] = conformanceChecks,
): Promise<CheckResult[]> {
  const capabilities = await discoverCapabilities(makeTransport, options.timeoutMilliseconds);
  const results: CheckResult[] = [];
  for (const check of checks) {
    const missing = check.requires.filter((capability) => !capabilities.has(capability));
    if (missing.length > 0) {
      results.push({ name: check.name, status: "skipped", problem: `needs ${missing.join(", ")}` });
      continue;
    }
    const transport = makeTransport();
    try {
      await check.run(new ConformanceSession(transport, options.timeoutMilliseconds));
      results.push({ name: check.name, status: "passed" });
    } catch (error) {
      results.push({ name: check.name, status: "failed", problem: (error as Error).message });
    } finally {
      transport.close();
    }
  }
  return results;
}

export type ConformanceCoverage = {
  requests: Set<RequestType>;
  operations: Set<OperationType>;
  errors: Set<ErrorCode>;
};

/** What the checks prove when they pass: requests, operations and error codes (CR-05.1). */
export function conformanceCoverage(
  checks: readonly ConformanceCheck[] = conformanceChecks,
): ConformanceCoverage {
  const coverage: ConformanceCoverage = {
    requests: new Set(),
    operations: new Set(),
    errors: new Set(),
  };
  for (const check of checks) {
    check.covers.requests?.forEach((request) => coverage.requests.add(request));
    check.covers.operations?.forEach((operation) => coverage.operations.add(operation));
    check.covers.errors?.forEach((error) => coverage.errors.add(error));
  }
  return coverage;
}

/** Requests and error codes outside Phase 1, which the checks need not cover (D7 of the core handoff plan). */
export const phaseOneExceptions = {
  // Code mode, Phase 2.
  requests: ["dbml.get", "dbml.edit", "dbml.close", "dbml.format", "dbml.locate"] as RequestType[],
  // No request causes it on purpose.
  errors: ["internal"] as ErrorCode[],
};

/** What no check covers, leaving out phaseOneExceptions (CR-05.1). Empty when the suite is complete. */
export function missingPhaseOneCoverage(checks: readonly ConformanceCheck[] = conformanceChecks) {
  const coverage = conformanceCoverage(checks);
  return {
    requests: requestTypes.filter(
      (request) =>
        !coverage.requests.has(request) && !phaseOneExceptions.requests.includes(request),
    ),
    operations: operationTypes.filter((operation) => !coverage.operations.has(operation)),
    errors: errorCodes.filter(
      (error) => !coverage.errors.has(error) && !phaseOneExceptions.errors.includes(error),
    ),
  };
}
