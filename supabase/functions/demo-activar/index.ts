// demo-activar  [demo-v1]
// Supabase Edge Function. La versión demo de Mekka la llama UNA vez, al activarse con su código DEMO-XXXX-XXXX.
// Devuelve un paquete firmado: "esta computadora puede registrar hasta 50 socios". A partir de ahí la demo ya no
// necesita internet ni este servidor: aunque Supabase se pause, las demos ya activadas siguen funcionando.
//
// La firma es Ed25519. La llave privada la crea esta función la primera vez y la guarda en la tabla demo_llave
// (sin acceso desde fuera). Mekka solo lleva la llave pública: puede comprobar un paquete, pero no fabricar uno.
//   GET  ?llave=1                       -> { publica }   (la que va dentro de Mekka, demo.py)
//   POST { codigo, equipo, version }    -> { ok, paquete, firma }  |  { ok:false, codigo, mensaje }
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya vienen puestos por Supabase. No necesita más secretos.

export const SAL = "mekka-fitness-control|demo|v1";                // igual que demo.py
const env = (k: string) => (globalThis as any).Deno.env.get(k) || "";
const te = new TextEncoder();

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256hex = async (t: string) => hex(await crypto.subtle.digest("SHA-256", te.encode(t)));
const b64 = (u: Uint8Array) => { let s = ""; u.forEach((x) => (s += String.fromCharCode(x))); return btoa(s); };
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function normalizar(codigo: string): string {
  let n = String(codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (n.startsWith("DEMO") && n.length === 12) n = n.slice(4);
  return n.length === 8 ? `DEMO-${n.slice(0, 4)}-${n.slice(4)}` : "";
}
export const huellaDe = async (codigo: string) => sha256hex(await sha256hex(SAL + "|" + codigo));
export const mensajeDe = (p: any) => `MEKKA-DEMO|${p.v}|${p.equipo}|${p.limite}|${p.codigo}|${p.emitido}`;

async function db(metodo: string, ruta: string, cuerpo?: unknown, extra: Record<string, string> = {}) {
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/" + ruta, {
    method: metodo,
    headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), Authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY"),
               "Content-Type": "application/json", ...extra },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`base de datos ${r.status}: ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

let _llave: { privada: CryptoKey; publica: string } | null = null;
async function llave() {
  if (_llave) return _llave;
  let fila = (await db("GET", "demo_llave?select=privada,publica&id=eq.1"))[0];
  if (!fila) {                                                  // primera vez: se crea y se guarda
    const par: any = await crypto.subtle.generateKey({ name: "Ed25519" } as any, true, ["sign", "verify"]);
    const privada = b64(new Uint8Array(await crypto.subtle.exportKey("pkcs8", par.privateKey)));
    const publica = b64(new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey)));
    await db("POST", "demo_llave?on_conflict=id", { id: 1, privada, publica }, { Prefer: "resolution=ignore-duplicates,return=minimal" });
    fila = (await db("GET", "demo_llave?select=privada,publica&id=eq.1"))[0];   // si dos llegaron a la vez, gana la primera
  }
  _llave = { privada: await crypto.subtle.importKey("pkcs8", deB64(fila.privada), { name: "Ed25519" } as any, false, ["sign"]),
             publica: fila.publica };
  return _llave;
}

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });
const no = (codigo: string, mensaje: string, status = 200) => json({ ok: false, codigo, mensaje }, status);

export async function manejar(req: Request): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === "GET" && url.searchParams.has("llave")) return json({ publica: (await llave()).publica });
  if (req.method !== "POST") return json({ ok: true });
  let d: any = {};
  try { d = await req.json(); } catch { return no("formato", "Solicitud inválida.", 400); }
  const codigo = normalizar(d.codigo);
  const equipo = String(d.equipo || "").toLowerCase();
  if (!codigo) return no("formato", "El código no tiene el formato correcto (DEMO-XXXX-XXXX).");
  if (!/^[0-9a-f]{32}$/.test(equipo)) return no("formato", "Solicitud inválida.", 400);
  const huella = await huellaDe(codigo);
  const fila = (await db("GET", `demos?select=huella,equipo,limite,activaciones&huella=eq.${huella}`))[0];
  if (!fila) return no("invalido", "Ese código de demo no existe. Revísalo o pide uno en mekkacontrol.com.");
  if (fila.equipo && fila.equipo !== equipo) {
    return no("otro_equipo", "Este código ya se activó en otra computadora. Cada código de demo sirve para una sola computadora.");
  }
  await db("PATCH", `demos?huella=eq.${huella}`, {
    equipo, activaciones: (fila.activaciones || 0) + 1, ...(fila.equipo ? {} : { activada_el: new Date().toISOString() }),
  }, { Prefer: "return=minimal" });
  const paquete = { v: 1, equipo, limite: fila.limite || 50, codigo: huella.slice(0, 16), emitido: new Date().toISOString().slice(0, 10) };
  const firma = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" } as any, (await llave()).privada, te.encode(mensajeDe(paquete))));
  return json({ ok: true, paquete, firma: b64(firma) });
}

const D = (globalThis as any).Deno;
if (D && D.serve && !(globalThis as any).__PRUEBA__) {
  D.serve(async (req: Request) => {
    try { return await manejar(req); }
    catch (e) { console.error(e); return no("servidor", "El servidor tuvo un problema. Intenta en unos minutos.", 500); }
  });
}
