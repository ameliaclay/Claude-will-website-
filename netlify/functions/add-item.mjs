// "+ Add" on Will's and Milli's devices posts a photo here.
// The photo is committed to img/inbox/ and listed in inbox.json on the branch Netlify publishes,
// so it shows on the site as "Just added" about a minute later. A scheduled Claude Code run
// then identifies each inbox item, looks up its value and turns it into a normal card.
// Needs two Netlify environment variables: GITHUB_TOKEN (contents read/write on the repo) and ADD_CODE.
import { timingSafeEqual } from "node:crypto";

const REPO = "ameliaclay/Claude-will-website-";
const BRANCH = "claude/lego-sets-inventory-tab-433xtc";
const API = `https://api.github.com/repos/${REPO}/contents/`;
const MAX_PHOTO = 3 * 1024 * 1024; // base64 characters

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function sameCode(a, b) {
  // forgiving about capitals and stray spaces (phone keyboards capitalize the first letter)
  const norm = (v) => String(v || "").trim().toLowerCase();
  const x = Buffer.from(norm(a)), y = Buffer.from(norm(b));
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

async function gh(path, init = {}) {
  const res = await fetch(API + path + (init.method ? "" : `?ref=${encodeURIComponent(BRANCH)}`), {
    ...init,
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "user-agent": "willsrecords-add",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });
  return res;
}

async function put(path, base64, message, sha) {
  return gh(path, { method: "PUT", body: JSON.stringify({ message, content: base64, branch: BRANCH, ...(sha ? { sha } : {}) }) });
}

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "POST only" });
  if (!process.env.GITHUB_TOKEN || !process.env.ADD_CODE) return json(500, { error: "The site is missing its publishing setup (GITHUB_TOKEN / ADD_CODE)." });
  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Bad request" }); }
  if (!sameCode(body.code, process.env.ADD_CODE)) return json(401, { error: "That code didn't match." });

  const kind = body.kind === "lego" ? "lego" : body.kind === "record" ? "record" : null;
  const photo = String(body.photo || "").replace(/^data:image\/jpeg;base64,/, "");
  if (!kind) return json(400, { error: "Unknown kind" });
  if (!photo.startsWith("/9j/") || photo.length > MAX_PHOTO || !/^[A-Za-z0-9+/=]+$/.test(photo)) return json(400, { error: "Please add a photo (JPEG)." });
  const note = String(body.note || "").replace(/[<>]/g, "").trim().slice(0, 200);
  const by = body.by === "milli" ? "milli" : "will";

  const at = new Date();
  const id = at.toISOString().replace(/[-:T]/g, "").slice(0, 14) + "-" + Math.random().toString(36).slice(2, 6);
  const img = `img/inbox/${id}.jpg`;
  const label = kind === "lego" ? "Lego set" : "record";

  const up = await put(img, photo, `${by === "milli" ? "Milli" : "Will"} added a ${label} photo from the site`);
  if (!up.ok) {
    let why = "";
    try { why = ((await up.json()).message || "").slice(0, 160); } catch {}
    console.error("add-item: GitHub photo save failed", up.status, why, "accepted-permissions:", up.headers.get("x-accepted-github-permissions") || "-");
    return json(502, { error: "Couldn't save the photo (" + up.status + (why ? ": " + why : "") + ")." });
  }

  // add to inbox.json; retry if someone else changed it at the same moment
  for (let attempt = 0; attempt < 3; attempt++) {
    const cur = await gh("inbox.json");
    let list = [], sha;
    if (cur.ok) {
      const f = await cur.json();
      sha = f.sha;
      try { list = JSON.parse(Buffer.from(f.content, "base64").toString("utf8")); } catch { list = []; }
      if (!Array.isArray(list)) list = [];
    } else if (cur.status !== 404) {
      return json(502, { error: "Couldn't read the inbox (" + cur.status + ")." });
    }
    list.push({ id, kind, img, note, by, at: at.toISOString() });
    const text = JSON.stringify(list, null, 1) + "\n";
    const res = await put("inbox.json", Buffer.from(text).toString("base64"), `Inbox: new ${label} from ${by}`, sha);
    if (res.ok) return json(200, { ok: true, id });
    if (res.status !== 409 && res.status !== 422) return json(502, { error: "Couldn't update the inbox (" + res.status + ")." });
  }
  return json(503, { error: "The inbox was busy, please try again." });
};

export const config = { path: "/api/add" };
