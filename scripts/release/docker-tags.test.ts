import { describe, expect, test } from "bun:test";
import {
  dockerTags,
  imageReferences,
  type ReleaseRunContext,
  releaseChannelOf,
  releaseImagePlan,
} from "./docker-tags";

const pullRequest: ReleaseRunContext = {
  calledChannel: "",
  calledVersion: "",
  calledRevision: "",
  calledDryRun: "",
  eventName: "pull_request",
  releaseFilesChanged: true,
  commitSha: "0123456789abcdef0123456789abcdef01234567",
  workspaceVersion: "0.2.0-beta.3",
};

const betaCall: ReleaseRunContext = {
  ...pullRequest,
  calledChannel: "beta",
  calledVersion: "0.2.0-beta.3",
  calledRevision: "fedcba9876543210fedcba9876543210fedcba98",
  calledDryRun: "false",
  eventName: "workflow_run",
  releaseFilesChanged: false,
};

describe("docker tags", () => {
  test("SV-02.2 a beta version is tagged beta and X.Y.Z-beta.N", () => {
    expect(dockerTags("0.2.0-beta.3")).toEqual(["beta", "0.2.0-beta.3"]);
    expect(imageReferences("0.2.0-beta.3")).toEqual([
      "ghcr.io/shibbirweb/dbtablesketch:beta",
      "ghcr.io/shibbirweb/dbtablesketch:0.2.0-beta.3",
    ]);
    expect(releaseChannelOf("0.2.0-beta.3")).toBe("beta");
  });

  test("SV-02.2 a stable version is tagged latest, X, X.Y and X.Y.Z", () => {
    expect(dockerTags("1.4.2")).toEqual(["latest", "1", "1.4", "1.4.2"]);
    expect(imageReferences("1.4.2")).toEqual([
      "ghcr.io/shibbirweb/dbtablesketch:latest",
      "ghcr.io/shibbirweb/dbtablesketch:1",
      "ghcr.io/shibbirweb/dbtablesketch:1.4",
      "ghcr.io/shibbirweb/dbtablesketch:1.4.2",
    ]);
    expect(releaseChannelOf("1.4.2")).toBe("stable");
  });

  test("SV-02.2 a version that is neither a beta nor a stable is refused", () => {
    for (const version of ["1.4", "v1.4.2", "1.4.2-rc.1", "1.4.2-beta", "01.4.2", ""]) {
      expect(() => dockerTags(version), version).toThrow("is not a release version");
    }
  });
});

describe("release image plan", () => {
  test("SV-02.7 a call from a publish workflow builds the release version and publishes it", () => {
    expect(releaseImagePlan(betaCall)).toEqual({
      shouldBuild: true,
      isDryRun: false,
      version: "0.2.0-beta.3",
      channel: "beta",
      revision: "fedcba9876543210fedcba9876543210fedcba98",
      isCalled: true,
    });
    expect(releaseImagePlan({ ...betaCall, calledDryRun: "true" }).isDryRun).toBe(true);
    expect(releaseImagePlan({ ...betaCall, calledDryRun: "" }).isDryRun).toBe(true);
  });

  test("SV-02.7 a call with nothing published builds nothing", () => {
    expect(releaseImagePlan({ ...betaCall, calledVersion: "" })).toMatchObject({
      shouldBuild: false,
      isDryRun: true,
      isCalled: true,
    });
  });

  test("SV-02.7 a call whose version is of the other channel is refused", () => {
    expect(() => releaseImagePlan({ ...betaCall, calledChannel: "stable" })).toThrow(
      "is a beta version",
    );
  });

  test("SV-02.1 a pull request that changes the release files builds both images as a dry run", () => {
    expect(releaseImagePlan(pullRequest)).toEqual({
      shouldBuild: true,
      isDryRun: true,
      version: "0.2.0-beta.3",
      channel: "beta",
      revision: "0123456789abcdef0123456789abcdef01234567",
      isCalled: false,
    });
    expect(releaseImagePlan({ ...pullRequest, eventName: "workflow_dispatch" })).toMatchObject({
      shouldBuild: true,
      isDryRun: true,
    });
  });

  test("SV-02.1 other pull requests and pushes to develop build no release image", () => {
    expect(releaseImagePlan({ ...pullRequest, releaseFilesChanged: false }).shouldBuild).toBe(
      false,
    );
    expect(releaseImagePlan({ ...pullRequest, eventName: "push" })).toMatchObject({
      shouldBuild: false,
      isDryRun: true,
      isCalled: false,
    });
  });
});
