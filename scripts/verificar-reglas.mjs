// Solo lectura (GET) a la API de Reglas de Firebase: projects.releases.get + projects.rulesets.get.
import { readFileSync } from "node:fs"; import { createHash } from "node:crypto";
const P = "tu-delivery-1eb61", API = "https://firebaserules.googleapis.com/v1/";
const get = async u => { const r = await fetch(API + u, { headers: { Authorization: "Bearer " + process.env.TOKEN } }); if (!r.ok) throw new Error(u + " → HTTP " + r.status + " " + (await r.text()).slice(0, 300)); return r.json() };
const norm = s => s.replace(/\r\n/g, "\n").trim(), h = s => createHash("sha256").update(norm(s)).digest("hex");
const rel = await get(`projects/${P}/releases/cloud.firestore`);
const rs = await get(rel.rulesetName);
const pub = (rs.source.files || []).map(f => f.content).join("\n");
const conocidas = { v231: "tests/compat/firestore-v231.rules", v232: "tests/compat/firestore-v232.rules", v233: "firestore.rules" };
const igual = Object.entries(conocidas).filter(([, f]) => h(readFileSync(f, "utf8")) === h(pub)).map(([v]) => v);
const cab = (pub.match(/reglas v\d+/) || ["(sin cabecera)"])[0];
console.log(`### Reglas de Firestore publicadas en ${P}`);
console.log(`- Publicación: \`${rel.name}\``);
console.log(`- Ruleset: \`${rel.rulesetName}\``);
console.log(`- Creada: ${rel.createTime} · Actualizada: ${rel.updateTime} (UTC; Paraguay = UTC−3)`);
console.log(`- Cabecera del texto publicado: **${cab}** · SHA-256 ${h(pub).slice(0, 16)}`);
console.log(`- Bloque \`match /alertas/{id}\`: ${/match \/alertas\/\{id\}/.test(pub) ? "sí" : "no"} · bloque Libro: ${/match \/livro\//.test(pub) ? "sí" : "no"}`);
console.log(igual.length ? `\n**Conclusión: publicadas = ${igual.join(", ")} (texto idéntico al aprobado).**` : `\n**Conclusión: el texto publicado NO es idéntico a ninguna versión aprobada (v231/v232/v233). Revisar.**`);
