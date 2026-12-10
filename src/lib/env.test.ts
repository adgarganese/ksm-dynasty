import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_COMMISSIONER_EMAIL,
  getCommissionerEmail,
  getCommissionerEmails,
  isCommissionerEmail,
} from "@/lib/env";

const PREV = process.env.COMMISSIONER_EMAIL;

afterEach(() => {
  if (PREV === undefined) {
    delete process.env.COMMISSIONER_EMAIL;
  } else {
    process.env.COMMISSIONER_EMAIL = PREV;
  }
});

describe("commissioner email env", () => {
  it("defaults to the bootstrap email when unset", () => {
    delete process.env.COMMISSIONER_EMAIL;
    expect(getCommissionerEmails()).toEqual([DEFAULT_COMMISSIONER_EMAIL]);
    expect(getCommissionerEmail()).toBe(DEFAULT_COMMISSIONER_EMAIL);
    expect(isCommissionerEmail(DEFAULT_COMMISSIONER_EMAIL)).toBe(true);
    expect(isCommissionerEmail("garganese187@gmail.com")).toBe(false);
  });

  it("accepts a single local-testing override", () => {
    process.env.COMMISSIONER_EMAIL = "garganese187@gmail.com";
    expect(getCommissionerEmails()).toEqual(["garganese187@gmail.com"]);
    expect(getCommissionerEmail()).toBe("garganese187@gmail.com");
    expect(isCommissionerEmail("Garganese187@Gmail.com")).toBe(true);
    expect(isCommissionerEmail(DEFAULT_COMMISSIONER_EMAIL)).toBe(false);
  });

  it("accepts a comma-separated list (bootstrap + tester)", () => {
    process.env.COMMISSIONER_EMAIL =
      "mrossi4099@gmail.com, garganese187@gmail.com";
    expect(getCommissionerEmails()).toEqual([
      "mrossi4099@gmail.com",
      "garganese187@gmail.com",
    ]);
    expect(getCommissionerEmail()).toBe("mrossi4099@gmail.com");
    expect(isCommissionerEmail("garganese187@gmail.com")).toBe(true);
    expect(isCommissionerEmail("mrossi4099@gmail.com")).toBe(true);
  });

  it("falls back when the env value is blank or only commas", () => {
    process.env.COMMISSIONER_EMAIL = "  ,  ";
    expect(getCommissionerEmails()).toEqual([DEFAULT_COMMISSIONER_EMAIL]);
  });
});
