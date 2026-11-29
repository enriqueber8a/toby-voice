import { describe, expect, it } from "vitest";
import { DEACTIVATE_ALL, forwardingSteps } from "./forwarding";

describe("forwardingSteps", () => {
  it("genera códigos GSM con el número de Toby", () => {
    const steps = forwardingSteps("+52 664 000 0001");
    expect(steps.map((s) => s.activate)).toEqual(["**61*+526640000001#", "**67*+526640000001#", "**62*+526640000001#"]);
    expect(steps[0]!.deactivate).toBe("##61#");
    expect(DEACTIVATE_ALL).toBe("##002#");
  });
  it("permite desvío permanente", () => {
    expect(forwardingSteps("+526640000001", ["siempre"])[0]!.activate).toBe("**21*+526640000001#");
  });
});
