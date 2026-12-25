import { describe, expect, it } from "vitest";
import { usePatientStore } from "./patientStore";

describe("patientStore authentication & identity isolation", () => {
  it("does not collide Google OAuth across distinct domains sharing email prefix", async () => {
    const store = usePatientStore.getState();

    // Seed an initial user alice@hospital.org
    const regA = await store.registerPatientAccount({
      name: "Alice Hospital",
      email: "alice@hospital.org",
      username: "alice_hosp",
      password: "Password123!",
    });
    expect(regA.success).toBe(true);
    const hospitalId = regA.patient?.id;

    // Now Google sign-in from alice@evil.com (same "alice" local-part!)
    // must NOT log into alice@hospital.org
    const oauthB = await usePatientStore.getState().loginWithGoogle({
      email: "alice@evil.com",
      name: "Alice Evil",
    });
    expect(oauthB.success).toBe(true);
    expect(oauthB.patient?.id).not.toBe(hospitalId);
    expect(oauthB.patient?.email).toBe("alice@evil.com");
  });

  it("associates existing provider ID cleanly and initializes records array", async () => {
    const pre = usePatientStore.getState().registerPatient({
      name: "Hospital Preloaded",
      age: 50,
      gender: "Female",
      email: "preload@clinic.org",
      condition: "Observation",
      hasCompletedAssessment: false,
    });
    const uniqueUser = `clinicuser_${Date.now()}`;
    const linked = await usePatientStore.getState().registerPatientAccount({
      name: "Hospital Preloaded",
      email: "preload@clinic.org",
      username: uniqueUser,
      password: "Password123!",
      patientId: pre.id,
    });
    expect(linked.success).toBe(true);
    expect(linked.patient?.id).toBe(pre.id);
    expect(usePatientStore.getState().getPatientRecords(pre.id)).toEqual([]);
  });
});
