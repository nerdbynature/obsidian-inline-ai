import test from "node:test";
import assert from "node:assert";
import { parseVaults, vaultPassword } from "./index.js";
test("parse csv", () => assert.deepEqual(parseVaults("A, B"), [{ name: "A" }, { name: "B" }]));
test("parse single with spaces", () => assert.deepEqual(parseVaults("My Vault"), [{ name: "My Vault" }]));
test("parse empty", () => assert.deepEqual(parseVaults(" , "), []));
test("password from env", () => { process.env.VAULT_PASSWORD_MY_VAULT = "p"; assert.equal(vaultPassword({ name: "My Vault" }), "p"); });
test("no password", () => assert.equal(vaultPassword({ name: "Nope" }), undefined));
