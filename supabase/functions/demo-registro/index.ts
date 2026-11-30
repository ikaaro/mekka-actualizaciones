// demo-registro  [demo-v1]
// Supabase Edge Function. El formulario "Prueba Mekka gratis" de mekkacontrol.com la llama.
// Guarda al interesado (nombre, gimnasio, WhatsApp, correo) y le manda por correo su código DEMO-XXXX-XXXX y el
// enlace de descarga. Un código por correo y por WhatsApp; si lo vuelve a pedir, se le reenvía el mismo.
// Te llega copia oculta (COPIA_A) de cada registro: es tu lista de gimnasios interesados.
//
// Secretos que usa (ya existen, los mismos de emitir-licencia): PEPPER, RESEND_API_KEY, MAIL_FROM, COPIA_A.
// Opcional: DEMO_DESCARGA (enlace del instalador demo) y WHATSAPP_SOPORTE.


const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DESCARGA = "https://github.com/ikaaro/mekka-actualizaciones/releases/download/demo/Instalar-Mekka-Fitness-Control-Demo.exe";
const ORIGENES = ["https://mekkacontrol.com", "https://www.mekkacontrol.com", "https://hr9g48-40.myshopify.com", "https://app.mekkacontrol.com"];
const env = (k: string) => (globalThis as any).Deno.env.get(k) || "";
const te = new TextEncoder();
const SAL = "mekka-fitness-control|demo|v1";                       // igual que demo-activar y demo.py
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256hex = async (t: string) => hex(await crypto.subtle.digest("SHA-256", te.encode(t)));
export const huellaDe = async (codigo: string) => sha256hex(await sha256hex(SAL + "|" + codigo));

async function hmac(clave: string, datos: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", te.encode(clave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, te.encode(datos)));
}
// El código sale del correo + secreto: si lo vuelve a pedir, recibe el mismo (no se guarda el código, solo su huella).
export async function codigoDe(correo: string, secreto: string): Promise<string> {
  const h = await hmac(secreto, "codigo-demo|" + correo);
  const c = [...h.slice(0, 8)].map((x) => ALFABETO[x % 32]).join("");
  return `DEMO-${c.slice(0, 4)}-${c.slice(4)}`;
}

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

const esc = (s: string) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const LOGO_URL = "https://cdn.shopify.com/s/files/1/1012/4004/5863/files/mekka_M_white.png?v=1792710560";

export function correoHtml(nombre: string, codigo: string, descarga: string): string {
  const pasos = [`Descarga el instalador: <a href="${esc(descarga)}" style="color:#FFFFFF">Instalar Mekka Fitness Control Demo</a>.`,
                 "Ábrelo y sigue los pasos. Al abrir Mekka por primera vez, escribe tu código de demo (necesita internet solo esa vez).",
                 "Registra hasta <b style=\"color:#FFFFFF\">50 socios</b> y prueba todo: huella, cobros, inventario, reportes y respaldo en Google Drive.",
                 "Cuando quieras socios ilimitados, compra tu licencia e instálala encima: <b style=\"color:#FFFFFF\">no pierdes nada</b> de lo que capturaste."]
    .map((t, i) => `<tr><td width="34" valign="top" style="padding:0 0 14px"><div style="width:26px;height:26px;border-radius:13px;border:1px solid #4a4a4a;text-align:center;line-height:26px;font-size:12px;font-weight:700;color:#FFFFFF">${i + 1}</div></td><td valign="top" style="padding:3px 0 14px;font-size:15px;line-height:22px;color:#BDBDBD">${t}</td></tr>`).join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"></head>
<body style="margin:0;padding:0;background:#070707" bgcolor="#070707">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#070707" style="background:#070707"><tr><td align="center" style="padding:36px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:Arial,Helvetica,sans-serif">
<tr><td align="center" style="padding:0 0 26px"><img src="${esc(env("LOGO_URL") || LOGO_URL)}" width="88" height="88" alt="MEKKA" style="display:block;border:0;width:88px;height:88px"></td></tr>
<tr><td align="center" style="padding:0 0 28px;font-size:11px;letter-spacing:3px;color:#9A9A9A">MEKKA FITNESS CONTROL</td></tr>
<tr><td bgcolor="#121212" style="background:#121212;border:1px solid #2a2a2a;border-radius:28px;padding:36px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="font-size:30px;line-height:36px;letter-spacing:-1px;color:#FFFFFF"><span style="font-weight:300">Tu demo</span> <span style="font-weight:700">está lista.</span></td></tr>
<tr><td style="padding:12px 0 24px;font-size:15px;line-height:23px;color:#A8A8A8">Hola ${esc(nombre)}, gracias por probar Mekka Fitness Control. Este es tu código de demo. Sirve para una computadora.</td></tr>
<tr><td align="center" bgcolor="#0E0E0E" style="background:#0E0E0E;border:1px solid #3a3a3a;border-radius:16px;padding:20px 6px;font-family:Consolas,'Courier New',monospace;font-size:22px;font-weight:700;letter-spacing:3px;color:#FFFFFF">${esc(codigo)}</td></tr>
<tr><td align="center" style="padding:22px 0 6px"><a href="${esc(descarga)}" style="display:inline-block;background:#F5F5F5;color:#0A0A0A;text-decoration:none;font-weight:700;font-size:15px;padding:15px 28px;border-radius:999px">Descargar la demo</a></td></tr>
<tr><td style="padding:22px 0 10px;font-size:11px;letter-spacing:3px;color:#9A9A9A">CÓMO EMPEZAR</td></tr>
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${pasos}</table></td></tr>
</table></td></tr>
<tr><td style="padding:26px 8px 0;font-size:14px;line-height:22px;color:#A8A8A8;text-align:center">¿Dudas o quieres que te ayudemos a instalarla? Responde este correo o escríbenos por WhatsApp al +52 55 3341 6240.</td></tr>
<tr><td style="padding:22px 8px 0;font-size:12px;line-height:18px;color:#6f6f6f;text-align:center">Mekka Fitness Control · Pago único, sin mensualidades, socios ilimitados.</td></tr>
</table></td></tr></table></body></html>`;
}

async function mandarCorreo(para: string, nombre: string, codigo: string, gimnasio: string, whatsapp: string) {
  const descarga = env("DEMO_DESCARGA") || DESCARGA;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + env("RESEND_API_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env("MAIL_FROM") || "Mekka Fitness Control <atencion@mekkacontrol.com>",
      to: [para],
      ...(env("COPIA_A") ? { bcc: [env("COPIA_A")] } : {}),
      reply_to: "atencion@mekkacontrol.com",
      subject: "Tu demo de Mekka Fitness Control",
      html: correoHtml(nombre, codigo, descarga),
      text: `Hola ${nombre}, este es tu código de demo de Mekka Fitness Control: ${codigo}\n\nDescarga: ${descarga}\n\n` +
            `Gimnasio: ${gimnasio} · WhatsApp: ${whatsapp}\n\nRegistra hasta 50 socios. Dudas: +52 55 3341 6240.`,
    }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") || "";
  return { "Access-Control-Allow-Origin": ORIGENES.includes(o) ? o : ORIGENES[0], "Vary": "Origin",
           "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info" };
}
const json = (req: Request, o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", ...cors(req) } });

const enmascarar = (c: string) => c.replace(/^(.{2})[^@]*(@.*)$/, "$1•••$2");

export async function manejar(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return json(req, { ok: true });
  let d: any = {};
  try { d = await req.json(); } catch { return json(req, { ok: false, mensaje: "Solicitud inválida." }, 400); }
  if (d.empresa) return json(req, { ok: true });                       // trampa para robots: campo oculto lleno
  const nombre = String(d.nombre || "").trim().replace(/\s+/g, " ").slice(0, 80);
  const gimnasio = String(d.gimnasio || "").trim().replace(/\s+/g, " ").slice(0, 100);
  const correo = String(d.correo || "").trim().toLowerCase().slice(0, 120);
  let whatsapp = String(d.whatsapp || "").replace(/\D/g, "");
  if (whatsapp.length === 12 && whatsapp.startsWith("52")) whatsapp = whatsapp.slice(2);
  if (whatsapp.length === 13 && whatsapp.startsWith("521")) whatsapp = whatsapp.slice(3);
  if (nombre.length < 2) return json(req, { ok: false, campo: "nombre", mensaje: "Escribe tu nombre." });
  if (gimnasio.length < 2) return json(req, { ok: false, campo: "gimnasio", mensaje: "Escribe el nombre de tu gimnasio." });
  if (whatsapp.length !== 10) return json(req, { ok: false, campo: "whatsapp", mensaje: "Escribe tu WhatsApp a 10 dígitos." });
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(correo)) return json(req, { ok: false, campo: "correo", mensaje: "Revisa tu correo." });

  const porTel = (await db("GET", `demos?select=correo&whatsapp=eq.${whatsapp}`))[0];
  if (porTel && porTel.correo !== correo) {
    return json(req, { ok: false, campo: "whatsapp", mensaje: `Ese WhatsApp ya tiene una demo, enviada a ${enmascarar(porTel.correo)}. Revisa ese correo o escríbenos por WhatsApp.` });
  }
  const codigo = await codigoDe(correo, env("PEPPER") || env("SUPABASE_SERVICE_ROLE_KEY"));
  const huella = await huellaDe(codigo);
  const fila = (await db("GET", `demos?select=envios,correo_enviado&correo=eq.${encodeURIComponent(correo)}`))[0];
  if (fila) {
    const hace = fila.correo_enviado ? Date.now() - Date.parse(fila.correo_enviado) : Infinity;
    if (fila.envios >= 5 || hace < 120000) return json(req, { ok: true, reenviado: true, correo });
  } else {
    await db("POST", "demos?on_conflict=correo", { huella, correo, nombre, gimnasio, whatsapp },
             { Prefer: "resolution=ignore-duplicates,return=minimal" });
  }
  await mandarCorreo(correo, nombre, codigo, gimnasio, whatsapp);
  await db("PATCH", `demos?correo=eq.${encodeURIComponent(correo)}`,
           { correo_enviado: new Date().toISOString(), envios: (fila ? fila.envios : 0) + 1 }, { Prefer: "return=minimal" });
  return json(req, { ok: true, reenviado: !!fila, correo });
}

const D = (globalThis as any).Deno;
if (D && D.serve && !(globalThis as any).__PRUEBA__) {
  D.serve(async (req: Request) => {
    try { return await manejar(req); }
    catch (e) { console.error(e); return json(req, { ok: false, mensaje: "No pudimos registrar tu demo. Intenta en unos minutos o escríbenos por WhatsApp." }, 500); }
  });
}
