// The failure of `open` and `document.replace` for a file that could not be read.
import type { ErrorCode } from "@dbtablesketch/core-protocol";
import type { FileProblem, FileProblemCode } from "@dbtablesketch/file-format";

import { CoreFailure } from "./core-failure";

const fileProblemErrors: Record<FileProblemCode, ErrorCode> = {
  not_json: "parse_error",
  not_a_diagram: "unsupported",
  invalid_version: "parse_error",
  missing_upgrade: "unsupported",
  invalid_document: "parse_error",
  unreadable_newer_version: "unsupported",
};

export function fileProblemFailure(problem: FileProblem): CoreFailure {
  return new CoreFailure(fileProblemErrors[problem.code], problem.message, {
    problem: problem.code,
    problems: problem.details,
  });
}
