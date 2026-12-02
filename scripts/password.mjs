import { randomBytes, scryptSync } from "node:crypto";
let password = "";
for await (const chunk of process.stdin) password += chunk;
password = password.replace(/\r?\n$/, "");
if (password.length < 14) throw Error("Use ao menos 14 caracteres.");
const salt = randomBytes(16).toString("hex");
console.log(salt + "." + scryptSync(password, salt, 64).toString("hex"));
