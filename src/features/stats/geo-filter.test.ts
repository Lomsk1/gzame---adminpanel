import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyGeoCountryFilter, usersGeoFilterHref } from "./geo-filter";

describe("applyGeoCountryFilter", () => {
  it("sets declared country, clears page, and clears IP country", () => {
    const params = new URLSearchParams("page=3&email=a@b.c&signup_ip_country=US");
    applyGeoCountryFilter(params, "declared", "ge");
    assert.equal(params.get("country"), "GE");
    assert.equal(params.get("signup_ip_country"), null);
    assert.equal(params.get("page"), null);
    assert.equal(params.get("email"), "a@b.c");
  });

  it("sets IP country and clears declared country", () => {
    const params = new URLSearchParams("country=GE");
    applyGeoCountryFilter(params, "ip", "us");
    assert.equal(params.get("signup_ip_country"), "US");
    assert.equal(params.get("country"), null);
  });

  it("clears both when code empty", () => {
    const params = new URLSearchParams("country=GE&signup_ip_country=US&page=2");
    applyGeoCountryFilter(params, "declared", "  ");
    assert.equal(params.get("country"), null);
    assert.equal(params.get("signup_ip_country"), null);
    assert.equal(params.get("page"), null);
  });
});

describe("usersGeoFilterHref", () => {
  it("builds directory href for IP mode", () => {
    assert.equal(usersGeoFilterHref("ip", "pl"), "/users?signup_ip_country=PL");
  });

  it("builds directory href for declared mode", () => {
    assert.equal(usersGeoFilterHref("declared", "ua"), "/users?country=UA");
  });
});
