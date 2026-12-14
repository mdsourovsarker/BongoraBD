import infoContent from "../../backend/info-content.json" with { type: "json" };

interface Env {
  CATALOG: D1Database;
  ADMIN_BOOTSTRAP_TOKEN?: string;
  ADMIN_MFA_KEY?: string;
  PUBLIC_MEDIA?: R2Bucket;
  ASSETS?: Fetcher;
}

interface StagingUser {
  id: number;
  role: "customer" | "seller" | "seller_pending" | "admin" | "employee";
  active: number;
  fullname: string;
  email: string;
}

const TEAM_PERMISSIONS: Record<string, string> = {
  products_read: "View products",
  products_manage: "Review products",
  orders_read: "View orders and customer delivery details",
  orders_manage: "Process orders",
  sellers_read: "View seller applications",
  sellers_manage: "Review seller applications",
  store_review: "Approve store identity changes",
  support: "Read and reply to support tickets",
  seo: "SEO workspace and product metadata",
  marketing: "Campaign workspace",
  finance_approve: "Independently approve large financial operations",
  finance_read: "Read finance reports",
  finance_manage: "Record collections and payout decisions",
  notices: "Send seller notices",
};

const TEAM_ROLES: Record<string, string[]> = {
  co_admin: ["products_read","products_manage","orders_read","orders_manage","sellers_read","sellers_manage","store_review","support","notices"],
  seo_specialist: ["seo"],
  marketing_manager: ["marketing"],
  order_manager: ["orders_read","orders_manage"],
  support_agent: ["support"],
  catalog_manager: ["products_read","products_manage","store_review"],
  finance_viewer: ["finance_read"],
  custom: [],
};

interface CatalogProduct {
  id: number;
  product_code: string | null;
  name: string;
  category: string;
  description: string;
  price_paisa: number;
  stock: number;
  image_name: string | null;
  store_id: number;
  store_name: string;
  seller_code: string | null;
}

interface CatalogStorefrontProduct extends CatalogProduct {
  slug: string;
}

interface CatalogSearchProduct extends CatalogProduct {
  browse_price_paisa: number;
  available_stock: number;
  slug: string;
}

interface CatalogImage {
  id: number;
  image_name: string;
  position: number;
  is_primary: number;
  alt: string;
}

interface CatalogVariant {
  id: number;
  sku: string;
  size: string;
  color: string;
  model: string;
  price_paisa: number;
  stock: number;
}

interface CatalogCategory {
  id: number;
  name: string;
  description: string;
  icon: string;
  position: number;
  parent_id: number | null;
  image_name: string;
}

interface CatalogFacetRow {
  value: string;
}

interface CatalogPublicMedia {
  content_type: "image/png" | "image/jpeg" | "image/webp";
}

interface CatalogProductMetadata {
  id: number;
  name: string;
  category: string;
  description: string;
  price_paisa: number;
  stock: number;
  image_name: string | null;
  brand: string;
  slug: string;
  store_name: string;
}

interface CatalogSeoTemplate {
  title: string;
  description: string;
}

interface ProductOffer {
  "@type": "Offer";
  priceCurrency: "BDT";
  price: string;
  availability: string;
  url: string;
}

interface ProductStructuredData {
  "@context": "https://schema.org";
  "@type": "Product";
  "@id": string;
  url: string;
  name: string;
  description: string;
  category: string;
  offers: ProductOffer | ProductOffer[];
  brand?: { "@type": "Brand"; name: string };
  image?: string[];
  aggregateRating?: {
    "@type": "AggregateRating";
    ratingValue: number;
    reviewCount: number;
    bestRating: 5;
    worstRating: 1;
  };
}

interface ProductMetadata {
  canonical_path: string;
  robots: "index,follow";
  title: string;
  description: string;
  open_graph: {
    type: "product";
    title: string;
    description: string;
    image_path: string | null;
  };
  structured_data: ProductStructuredData;
}

interface CatalogStore {
  id: number;
  name: string;
  seller_code: string | null;
  category: string;
  about: string;
  created_at: string;
  avatar: string;
  banner: string;
}

interface CatalogReview {
  id: number;
  fullname: string;
  rating: number;
  body: string;
  created_at: string;
  can_delete: boolean;
}

interface CatalogFilters {
  term: string;
  minimum: number | null;
  maximum: number | null;
  page: number;
  sort: "new" | "low" | "high";
  stockOnly: boolean;
  category: string;
  brand: string;
  color: string;
  size: string;
  productIds?: number[];
}

interface InfoFaq {
  question: string;
  answer: string;
}

interface InfoTopic {
  key: string;
  en: Array<string | InfoFaq>;
  bn: Array<string | InfoFaq>;
  hi: Array<string | InfoFaq>;
  ar: Array<string | InfoFaq>;
}

interface CatalogArticle {
  record_id: number;
  title: string;
  body: string;
  slug: string;
  published_at: string;
}

const INFO_TOPICS: Record<string, InfoTopic> = infoContent;
const INFO_TITLES: Record<string, string> = {
  about: "About BongoraBD",
  buy: "How to buy",
  faq: "Frequently Asked Questions",
  shipping: "Shipping Policy",
  returns: "Returns & Refunds",
  privacy: "Privacy & Data",
  terms: "Terms & Policies",
};

const PRODUCT_SELECT = `
  SELECT
    p.id,
    p.product_code,
    p.name,
    p.category,
    p.description,
    p.price_paisa,
    p.stock,
    p.image_name,
    s.id AS store_id,
    s.name AS store_name,
    s.seller_code
  FROM catalog_products AS p
  JOIN catalog_stores AS s ON s.id = p.store_id
  WHERE p.status = 'approved' AND s.active = 1
`;

const PAGE_SIZE = 24;
const MAX_PAGE = 100_000;

function isSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function jsonResponse(
  request: Request,
  status: number,
  value: unknown,
): Response {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  return new Response(request.method === "HEAD" ? null : JSON.stringify(value), {
    status,
    headers,
  });
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function decodeMfaKey(encoded: string | undefined): Uint8Array | null {
  if (!encoded) return null;
  const normalized = encoded.trim();
  if (/^[a-f0-9]{64}$/i.test(normalized)) {
    return Uint8Array.from(normalized.match(/.{2}/g)!.map((byte) => parseInt(byte, 16)));
  }
  try {
    const decoded = atob(normalized);
    const bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
    return bytes.byteLength === 32 ? bytes : null;
  } catch {
    return null;
  }
}

async function encryptMfaSecret(secret: string, keyText: string | undefined): Promise<string> {
  const keyBytes = decodeMfaKey(keyText);
  if (!keyBytes) return secret;
  const keyBuffer = new ArrayBuffer(32);
  new Uint8Array(keyBuffer).set(keyBytes);
  const key = await crypto.subtle.importKey("raw", keyBuffer, { name: "AES-GCM" }, false, ["encrypt"]);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce },
    key,
    new TextEncoder().encode(secret),
  ));
  const encode = (bytes: Uint8Array) =>
    btoa(String.fromCharCode(...bytes));
  return `enc:v1:${encode(nonce)}:${encode(ciphertext)}`;
}

async function decryptMfaSecret(secret: string, keyText: string | undefined): Promise<string> {
  if (!secret.startsWith("enc:v1:")) return secret;
  const keyBytes = decodeMfaKey(keyText);
  if (!keyBytes) throw new Error("MFA encryption key is unavailable");
  const parts = secret.split(":");
  if (parts.length !== 4) throw new Error("Invalid encrypted MFA secret");
  const decode = (value: string) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
  const nonce = decode(parts[2]);
  const ciphertext = decode(parts[3]);
  const keyBuffer = new ArrayBuffer(32);
  new Uint8Array(keyBuffer).set(keyBytes);
  const key = await crypto.subtle.importKey("raw", keyBuffer, { name: "AES-GCM" }, false, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: nonce },
    key,
    ciphertext,
  );
  return new TextDecoder().decode(plaintext);
}

async function makeStagingPassword(password: string): Promise<string> {
  if (password.length < 8 || password.length > 128) throw new TypeError("Password must be 8-128 characters");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600_000 },
    key,
    256,
  );
  const hex = (bytes: Uint8Array) =>
    Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `pbkdf2_sha256$600000$${hex(salt)}$${hex(new Uint8Array(bits))}`;
}

async function verifyStagingPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || !["staging_pbkdf2", "pbkdf2_sha256"].includes(parts[0])) {
    return false;
  }
  const iterations = Number(parts[1]);
  if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > 2_000_000) return false;
  const salt = Uint8Array.from(parts[2].match(/.{2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? []);
  const expected = parts[3];
  if (salt.length !== 16 || !/^[a-f0-9]{64}$/.test(expected)) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  );
  const actual = Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return actual === expected;
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function encodeBase32(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let buffer = 0;
  let bits = 0;
  let result = "";
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      result += alphabet[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) result += alphabet[(buffer << (5 - bits)) & 31];
  return result;
}

function decodeBase32(value: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let buffer = 0;
  let bits = 0;
  const bytes: number[] = [];
  for (const character of value.toUpperCase().replace(/=+$/g, "")) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) throw new TypeError("Invalid authenticator secret");
    buffer = (buffer << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bytes.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
    buffer &= (1 << bits) - 1;
  }
  return Uint8Array.from(bytes);
}

async function stagingTotp(secret: string, step: number): Promise<string> {
  const secretBytes = decodeBase32(secret);
  const keyData = new ArrayBuffer(secretBytes.byteLength);
  new Uint8Array(keyData).set(secretBytes);
  const key = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const counter = new Uint8Array(8);
  let value = BigInt(step);
  for (let index = counter.length - 1; index >= 0; index -= 1) {
    counter[index] = Number(value & 255n);
    value >>= 8n;
  }
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, counter));
  const offset = digest[digest.length - 1] & 15;
  const binary =
    ((digest[offset] & 127) << 24) |
    ((digest[offset + 1] & 255) << 16) |
    ((digest[offset + 2] & 255) << 8) |
    (digest[offset + 3] & 255);
  return String(binary % 1_000_000).padStart(6, "0");
}

async function verifyStagingAdminCode(
  db: D1Database,
  userId: number,
  code: unknown,
  allowPending = false,
  mfaKey?: string,
): Promise<boolean> {
  const factor = await db.prepare(`SELECT secret,enabled,last_step
    FROM staging_admin_mfa WHERE user_id=?`)
    .bind(userId)
    .first<{ secret: string; enabled: number; last_step: number }>();
  if (!factor || (!factor.enabled && !allowPending) || typeof code !== "string") {
    return false;
  }
  const supplied = code.trim();
  const currentStep = Math.floor(Date.now() / 30_000);
  let secret: string;
  try {
    secret = await decryptMfaSecret(factor.secret, mfaKey);
  } catch {
    return false;
  }
  if (/^\d{6}$/.test(supplied)) {
    for (const step of [currentStep - 1, currentStep, currentStep + 1]) {
      if (
        step > factor.last_step &&
        constantTimeEqual(await stagingTotp(secret, step), supplied)
      ) {
        const updated = await db.prepare(`UPDATE staging_admin_mfa
          SET last_step=? WHERE user_id=? AND last_step<?`)
          .bind(step, userId, step)
          .run();
        if (updated.meta.changes === 1) return true;
      }
    }
  }
  if (factor.enabled && !allowPending && /^[a-f0-9]{16}$/i.test(supplied)) {
    const removed = await db.prepare(`DELETE FROM staging_admin_recovery
      WHERE user_id=? AND code_hash=?`)
      .bind(userId, await sha256Hex(supplied))
      .run();
    return removed.meta.changes === 1;
  }
  return false;
}

async function stagingAuthAllowed(
  db: D1Database,
  email: string,
  ipAddress: string,
  now: number,
): Promise<{ allowed: boolean; subjectHashes: [string, string] }> {
  const windowSeconds = 15 * 60;
  const resetBefore = now - windowSeconds;
  const subjectHashes: [string, string] = [
    await sha256Hex(`email:${email}`),
    await sha256Hex(`ip:${ipAddress}`),
  ];
  await db.prepare("DELETE FROM staging_auth_attempts WHERE window_start<=?")
    .bind(resetBefore)
    .run();
  await db.batch(subjectHashes.map((subjectHash) =>
    db.prepare(`INSERT INTO staging_auth_attempts(subject_hash,window_start,attempts)
      VALUES(?,?,1)
      ON CONFLICT(subject_hash) DO UPDATE SET
        window_start=CASE WHEN staging_auth_attempts.window_start<=?
          THEN excluded.window_start ELSE staging_auth_attempts.window_start END,
        attempts=CASE WHEN staging_auth_attempts.window_start<=?
          THEN 1 ELSE staging_auth_attempts.attempts+1 END`)
      .bind(subjectHash, now, resetBefore, resetBefore),
  ));
  const attempt = await db.prepare(`SELECT MAX(attempts) AS attempts
    FROM staging_auth_attempts WHERE subject_hash IN (?,?)`)
    .bind(...subjectHashes)
    .first<{ attempts: number | null }>();
  return {
    allowed: (attempt?.attempts ?? 0) <= 5,
    subjectHashes,
  };
}

function bearerOrCookie(request: Request): string {
  const authorization = request.headers.get("Authorization");
  if (authorization?.startsWith("Bearer ")) return authorization.slice(7).trim();
  const cookie = request.headers.get("Cookie") ?? "";
  const match = /(?:^|;\s*)bongora_staging_session=([^;]+)/.exec(cookie);
  return match ? decodeURIComponent(match[1]) : "";
}

async function saveStagingRegistration(
  db: D1Database,
  account: {
    fullname: string;
    email: string;
    password: string;
    role: "customer" | "seller_pending";
    sellerApplication?: {
      shop: string;
      phone: string;
      category: string;
      about: string;
    };
  },
): Promise<boolean> {
  const passwordHash = await makeStagingPassword(account.password);
  const statements = [
    db.prepare(`INSERT INTO staging_users(role,active,revision,fullname)
      VALUES(?,1,0,?)`)
      .bind(account.role, account.fullname),
    db.prepare(`INSERT INTO staging_credentials(user_id,email,password_hash,updated_at)
      VALUES(last_insert_rowid(),?,?,?)`)
      .bind(account.email, passwordHash, new Date().toISOString()),
  ];
  if (account.sellerApplication) {
    const application = account.sellerApplication;
    statements.push(db.prepare(`INSERT INTO staging_seller_applications
      (user_id,shop,phone,category,about,submitted_at)
      SELECT user_id,?,?,?,?,? FROM staging_credentials WHERE email=?`)
      .bind(
        application.shop,
        application.phone,
        application.category,
        application.about,
        new Date().toISOString(),
        account.email,
      ));
  }
  try {
    await db.batch(statements);
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      /UNIQUE constraint failed: staging_credentials\.email/.test(error.message)
    ) {
      return false;
    }
    throw error;
  }
}

async function stagingRegistrationRateLimit(
  request: Request,
  db: D1Database,
  email: string,
): Promise<Response | null> {
  const authAttempt = await stagingAuthAllowed(
    db,
    email,
    (request.headers.get("CF-Connecting-IP") ?? "unknown").slice(0, 128),
    Math.floor(Date.now() / 1000),
  );
  if (authAttempt.allowed) return null;
  const response = jsonResponse(request, 429, { error: "Too many account requests" });
  response.headers.set("Retry-After", "900");
  return response;
}

async function stagingSignup(request: Request, db: D1Database): Promise<Response> {
  const data = await readJson(request);
  const fullname = typeof data.fullname === "string" ? data.fullname.trim() : "";
  const email = typeof data.email === "string"
    ? data.email.trim().toLowerCase().slice(0, 254)
    : "";
  const password = typeof data.password === "string" ? data.password : "";
  if (
    fullname.length < 2 ||
    fullname.length > 100 ||
    email.length < 5 ||
    !email.includes("@") ||
    password.length < 8 ||
    password.length > 128
  ) {
    throw new TypeError("Enter a valid name, email and password of at least 8 characters");
  }

  const rateLimitResponse = await stagingRegistrationRateLimit(request, db, email);
  if (rateLimitResponse) return rateLimitResponse;
  await saveStagingRegistration(db, { fullname, email, password, role: "customer" });

  return jsonResponse(request, 201, {
    message: "Continue with customer Sign In or account recovery.",
  });
}

async function stagingSellerRegister(request: Request, db: D1Database): Promise<Response> {
  const data = await readJson(request);
  const fullname = typeof data.fullname === "string" ? data.fullname.trim() : "";
  const email = typeof data.email === "string"
    ? data.email.trim().toLowerCase().slice(0, 254)
    : "";
  const password = typeof data.password === "string" ? data.password : "";
  const shop = typeof data.shop === "string" ? data.shop.trim() : "";
  const phone = typeof data.phone === "string" ? data.phone.trim() : "";
  const category = typeof data.category === "string" ? data.category.trim() : "";
  const about = typeof data.about === "string" ? data.about.trim() : "";
  if (
    fullname.length < 2 ||
    fullname.length > 100 ||
    email.length < 5 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length < 8 ||
    password.length > 128 ||
    shop.length < 2 ||
    shop.length > 100 ||
    phone.length < 10 ||
    phone.length > 18 ||
    category.length < 1 ||
    category.length > 80 ||
    about.length < 10 ||
    about.length > 500
  ) {
    throw new TypeError("Enter valid seller registration details");
  }

  const rateLimitResponse = await stagingRegistrationRateLimit(request, db, email);
  if (rateLimitResponse) return rateLimitResponse;
  await saveStagingRegistration(db, {
    fullname,
    email,
    password,
    role: "seller_pending",
    sellerApplication: { shop, phone, category, about },
  });
  return jsonResponse(request, 201, {
    message: "Continue with Seller Sign In or account recovery. Eligible applications require marketplace approval.",
  });
}

async function stagingRecoveryRequest(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const data = await readJson(request);
  const email = typeof data.email === "string"
    ? data.email.trim().toLowerCase().slice(0, 254)
    : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new TypeError("Enter a valid email address");
  }
  const limit = await stagingAuthAllowed(
    db,
    email,
    (request.headers.get("CF-Connecting-IP") ?? "unknown").slice(0, 128),
    Math.floor(Date.now() / 1000),
  );
  if (!limit.allowed) {
    const response = jsonResponse(request, 429, { error: "Too many recovery attempts" });
    response.headers.set("Retry-After", "900");
    return response;
  }
  const account = await db.prepare(`SELECT id FROM staging_credentials c
    JOIN staging_users u ON u.id=c.user_id
    WHERE c.email=? AND u.role IN ('customer','seller','seller_pending')`)
    .bind(email)
    .first<{ id: number }>();
  if (account) {
    await db.prepare(`INSERT OR IGNORE INTO staging_recovery_requests(user_id,created_at)
      VALUES(?,?)`)
      .bind(account.id, Math.floor(Date.now() / 1000))
      .run();
  }
  return jsonResponse(request, 200, {
    message: "If this account is eligible, a recovery request is recorded. Contact support to verify ownership. Email delivery is Not Connected.",
  });
}

async function stagingRecoveryRequests(
  request: Request,
  db: D1Database,
  url: URL,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db);
  if (admin instanceof Response) return admin;
  const params: string[] = [];
  url.searchParams.forEach((_value, key) => params.push(key));
  if (params.some((key) => key !== "page") || url.searchParams.getAll("page").length > 1) {
    return jsonResponse(request, 400, { error: "Invalid page" });
  }
  const page = Number(url.searchParams.get("page") ?? "1");
  if (!Number.isSafeInteger(page) || page < 1 || page > 10_000) {
    return jsonResponse(request, 400, { error: "Invalid page" });
  }
  const rows = await db.prepare(`SELECT r.id,r.created_at,u.id AS user_id,
    u.fullname,c.email,u.role
    FROM staging_recovery_requests r
    JOIN staging_users u ON u.id=r.user_id
    JOIN staging_credentials c ON c.user_id=u.id
    WHERE r.status='pending' ORDER BY r.id LIMIT 50 OFFSET ?`)
    .bind((page - 1) * 50)
    .all();
  return jsonResponse(request, 200, {
    requests: rows.results,
    page,
    delivery: "Not Connected; owner-assisted verified handoff only",
  });
}

async function stagingRecoveryIssue(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db);
  if (admin instanceof Response) return admin;
  const data = await readJson(request);
  const password = typeof data.current_password === "string" ? data.current_password : "";
  const requestId = data.request_id;
  if (!isSafeInteger(requestId) || requestId <= 0 || data.identity_verified !== true) {
    throw new TypeError("Verify account ownership and select a recovery request");
  }
  const credential = await db.prepare("SELECT password_hash FROM staging_credentials WHERE user_id=?")
    .bind(admin.id)
    .first<{ password_hash: string }>();
  if (!credential || !(await verifyStagingPassword(password, credential.password_hash))) {
    return jsonResponse(request, 403, { error: "Current administrator password required" });
  }
  const recoveryRequest = await db.prepare(`SELECT r.id,r.user_id,u.role
    FROM staging_recovery_requests r JOIN staging_users u ON u.id=r.user_id
    WHERE r.id=? AND r.status='pending'`)
    .bind(requestId)
    .first<{ id: number; user_id: number; role: string }>();
  if (!recoveryRequest) {
    return jsonResponse(request, 404, { error: "Pending recovery request not found" });
  }
  if (!["customer", "seller", "seller_pending"].includes(recoveryRequest.role)) {
    return jsonResponse(request, 403, { error: "Account is not eligible for recovery" });
  }
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, "0")).join("");
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  await db.batch([
    db.prepare(`UPDATE staging_recovery_requests SET status='issued'
      WHERE id=? AND status='pending'`)
      .bind(recoveryRequest.id),
    db.prepare("DELETE FROM staging_recovery_tokens WHERE user_id=?")
      .bind(recoveryRequest.user_id),
    db.prepare(`INSERT INTO staging_recovery_tokens
      (token_hash,request_id,user_id,expires_at,issued_by)
      VALUES(?,?,?,?,?)`)
      .bind(tokenHash, recoveryRequest.id, recoveryRequest.user_id, now + 900, admin.id),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      VALUES(?,'recovery_token_issued','user',?,?)`)
      .bind(admin.id, recoveryRequest.user_id, new Date().toISOString()),
  ]);
  return jsonResponse(request, 200, {
    token,
    expires_at: now + 900,
    message: "One-time token. Deliver privately only to the verified account owner. No email was sent.",
  });
}

async function stagingRecoveryReset(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const data = await readJson(request);
  const token = typeof data.token === "string" ? data.token : "";
  const password = typeof data.new_password === "string" ? data.new_password : "";
  if (!/^[a-f0-9]{64}$/.test(token) || password.length < 8 || password.length > 128) {
    throw new TypeError("Invalid recovery information");
  }
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  const recovery = await db.prepare(`SELECT user_id FROM staging_recovery_tokens
    WHERE token_hash=? AND used_at IS NULL AND expires_at>?`)
    .bind(tokenHash, now)
    .first<{ user_id: number }>();
  if (!recovery) {
    return jsonResponse(request, 400, { error: "Recovery token is invalid, expired or already used" });
  }
  const passwordHash = await makeStagingPassword(password);
  const updated = await db.batch([
    db.prepare(`UPDATE staging_recovery_tokens SET used_at=?
      WHERE token_hash=? AND used_at IS NULL AND expires_at>?`)
      .bind(now, tokenHash, now),
    db.prepare(`UPDATE staging_credentials SET password_hash=?,updated_at=?
      WHERE user_id=? AND changes()=1`)
      .bind(passwordHash, new Date().toISOString(), recovery.user_id),
    db.prepare(`UPDATE staging_sessions SET revoked_at=?
      WHERE user_id=? AND revoked_at IS NULL AND changes()=1`)
      .bind(now, recovery.user_id),
    db.prepare(`UPDATE staging_recovery_requests SET status='completed'
      WHERE user_id=? AND status='issued' AND changes()=1`)
      .bind(recovery.user_id),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'password_recovered','user',?,? WHERE changes()=1`)
      .bind(recovery.user_id, recovery.user_id, new Date().toISOString()),
  ]);
  if (updated[0].meta.changes !== 1 || updated[1].meta.changes !== 1) {
    return jsonResponse(request, 400, { error: "Recovery token is invalid or already used" });
  }
  return jsonResponse(request, 200, {
    message: "Password updated. All previous sessions revoked. Sign in again.",
  });
}

async function stagingTicketList(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.active !== 1) return jsonResponse(request, 403, { error: "Account unavailable" });
  if (user.role === "admin") {
    const admin = await stagingAdminRequired(request, db, "support");
    if (admin instanceof Response) return admin;
  } else if (user.role === "employee") {
    const employee = await stagingAdminRequired(request, db, "support");
    if (employee instanceof Response) return employee;
  } else if (user.role !== "customer" && user.role !== "seller") {
    return jsonResponse(request, 403, { error: "Customer, seller or admin account required" });
  }
  const isAdmin = user.role === "admin" || user.role === "employee";
  const tickets = await db.prepare(`SELECT t.id,t.owner_id,t.kind,t.item_id,t.subject,
    t.status,t.created_at,t.updated_at,t.refund_reference,u.fullname AS owner_name
    FROM staging_support_tickets t JOIN staging_users u ON u.id=t.owner_id
    ${isAdmin ? "" : "WHERE t.owner_id=?"}
    ORDER BY t.updated_at DESC,t.id DESC LIMIT 100`)
    .bind(...(isAdmin ? [] : [user.id]))
    .all<{
      id: number;
      owner_id: number;
      kind: string;
      item_id: number | null;
      subject: string;
      status: string;
      created_at: string;
      updated_at: string;
      refund_reference: string;
      owner_name: string;
    }>();
  const result = await Promise.all(tickets.results.map(async (ticket) => {
    const messages = await db.prepare(`SELECT m.id,m.author_id,m.body,m.created_at,
      u.fullname,u.role FROM staging_ticket_messages m
      JOIN staging_users u ON u.id=m.author_id
      WHERE m.ticket_id=? ORDER BY m.id DESC LIMIT 100`)
      .bind(ticket.id)
      .all();
    return { ...ticket, messages: messages.results.reverse() };
  }));
  return jsonResponse(request, 200, { tickets: result });
}

async function stagingTicketCreate(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.active !== 1) return jsonResponse(request, 403, { error: "Account unavailable" });
  if (user.role === "admin") {
    return jsonResponse(request, 403, { error: "Reply to an existing ticket instead" });
  }
  if (user.role !== "customer" && user.role !== "seller") {
    return jsonResponse(request, 403, { error: "Customer or seller account required" });
  }
  const data = await readJson(request);
  const kind = data.kind;
  const subject = typeof data.subject === "string" ? data.subject.trim() : "";
  const body = typeof data.body === "string" ? data.body.trim() : "";
  if (
    !["support", "refund", "dispute"].includes(String(kind)) ||
    subject.length < 5 ||
    subject.length > 140 ||
    body.length < 10 ||
    body.length > 4000
  ) {
    throw new TypeError("Enter a valid request type, subject and message");
  }
  let itemId: number | null = null;
  if (kind !== "support") {
    if (user.role !== "customer") {
      return jsonResponse(request, 403, { error: "Order refund and dispute requests require a customer account" });
    }
    if (!isSafeInteger(data.item_id) || data.item_id <= 0) {
      throw new TypeError("Select an order item");
    }
    itemId = data.item_id;
    const item = await db.prepare(`SELECT i.status FROM staging_order_items i
      JOIN staging_orders o ON o.id=i.order_id
      WHERE i.id=? AND o.customer_id=?`)
      .bind(itemId, user.id)
      .first<{ status: string }>();
    if (!item) return jsonResponse(request, 403, { error: "Not your order item" });
    if (kind === "refund" && item.status !== "delivered") {
      return jsonResponse(request, 409, {
        error: "Refund requests require delivered items; cancel unshipped items from Orders",
      });
    }
    if (kind === "dispute" && item.status === "cancelled") {
      return jsonResponse(request, 409, { error: "Cancelled item cannot be disputed" });
    }
    if (kind === "refund") {
      const refunded = await db.prepare(`SELECT 1 FROM staging_financial_entries
        WHERE item_id=? AND kind='refund'`)
        .bind(itemId)
        .first();
      if (refunded) return jsonResponse(request, 409, { error: "This item already has an approved refund" });
    }
  }
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    db.prepare(`INSERT INTO staging_support_tickets
      (owner_id,kind,item_id,subject,created_at,updated_at)
      VALUES(?,?,?,?,?,?)`)
      .bind(user.id, kind, itemId, subject, now, now),
    db.prepare(`INSERT INTO staging_ticket_messages(ticket_id,author_id,body,created_at)
      VALUES(last_insert_rowid(),?,?,?)`)
      .bind(user.id, body, now),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'ticket_created','ticket',MAX(id),? FROM staging_support_tickets
      WHERE owner_id=?`)
      .bind(user.id, now, user.id),
  ];
  try {
    const created = await db.batch(statements);
    return jsonResponse(request, 201, {
      message: "Support request created",
      ticket_id: created[0].meta.last_row_id,
    });
  } catch (error) {
    if (error instanceof Error && /idx_staging_ticket_active_item/.test(error.message)) {
      return jsonResponse(request, 409, { error: "An open request already exists for this order item" });
    }
    throw error;
  }
}

async function stagingTicketReply(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.active !== 1) return jsonResponse(request, 403, { error: "Account unavailable" });
  if (user.role === "admin") {
    const admin = await stagingAdminRequired(request, db, "support");
    if (admin instanceof Response) return admin;
  } else if (user.role === "employee") {
    const employee = await stagingAdminRequired(request, db, "support");
    if (employee instanceof Response) return employee;
  } else if (user.role !== "customer" && user.role !== "seller") {
    return jsonResponse(request, 403, { error: "Customer, seller or admin account required" });
  }
  const data = await readJson(request);
  const ticketId = data.ticket_id;
  const body = typeof data.body === "string" ? data.body.trim() : "";
  if (!isSafeInteger(ticketId) || ticketId <= 0 || body.length < 1 || body.length > 4000) {
    throw new TypeError("Enter a valid ticket and message");
  }
  const ticket = await db.prepare("SELECT id,owner_id,status FROM staging_support_tickets WHERE id=?")
    .bind(ticketId)
    .first<{ id: number; owner_id: number; status: string }>();
  if (!ticket) return jsonResponse(request, 404, { error: "Ticket not found" });
  if (user.role !== "admin" && user.role !== "employee" && user.id !== ticket.owner_id) {
    return jsonResponse(request, 403, { error: "Not your ticket" });
  }
  if (ticket.status === "resolved" || ticket.status === "rejected") {
    return jsonResponse(request, 409, { error: "Ticket is closed" });
  }
  const now = new Date().toISOString();
  await db.batch([
    db.prepare(`INSERT INTO staging_ticket_messages(ticket_id,author_id,body,created_at)
      VALUES(?,?,?,?)`)
      .bind(ticket.id, user.id, body, now),
    db.prepare(`UPDATE staging_support_tickets SET updated_at=?
      WHERE id=? AND status NOT IN ('resolved','rejected')`)
      .bind(now, ticket.id),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      VALUES(?,'ticket_reply','ticket',?,?)`)
      .bind(user.id, ticket.id, now),
  ]);
  return jsonResponse(request, 200, { message: "Reply added" });
}

async function stagingTicketStatus(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db, "support");
  if (admin instanceof Response) return admin;
  const data = await readJson(request);
  const ticketId = data.ticket_id;
  const status = data.status;
  const reference = typeof data.reference === "string" ? data.reference.trim() : "";
  if (!isSafeInteger(ticketId) || ticketId <= 0 || typeof status !== "string") {
    throw new TypeError("Invalid ticket status");
  }
  const ticket = await db.prepare(`SELECT id,kind,item_id,status
    FROM staging_support_tickets WHERE id=?`)
    .bind(ticketId)
    .first<{ id: number; kind: string; item_id: number | null; status: string }>();
  if (!ticket) return jsonResponse(request, 404, { error: "Ticket not found" });
  const allowed: Record<string, string[]> = {
    open: ticket.kind === "refund" ? ["investigating", "rejected"] : ["investigating", "rejected", "resolved"],
    investigating: ticket.kind === "refund" ? ["approved", "rejected"] : ["resolved", "rejected"],
    approved: ["resolved"],
  };
  if (!allowed[ticket.status]?.includes(status)) {
    return jsonResponse(request, 409, { error: "Invalid ticket transition" });
  }
  let snapshot: {
    store_id: number;
    gross_paisa: number;
    commission_paisa: number;
    net_paisa: number;
  } | null = null;
  if (ticket.kind === "refund" && status === "approved") {
    const [sale, collection] = await Promise.all([
      db.prepare(`SELECT store_id,gross_paisa,commission_paisa,net_paisa
        FROM staging_sale_snapshots WHERE item_id=?`)
        .bind(ticket.item_id)
        .first<{
          store_id: number;
          gross_paisa: number;
          commission_paisa: number;
          net_paisa: number;
        }>(),
      db.prepare("SELECT 1 AS found FROM staging_financial_entries WHERE item_id=? AND kind='collection'")
        .bind(ticket.item_id)
        .first<{ found: number }>(),
    ]);
    if (!sale || !collection) {
      return jsonResponse(request, 409, { error: "Confirm COD collection before approving a refund" });
    }
    snapshot = sale;
  }
  if (ticket.kind === "refund" && status === "resolved" && (reference.length < 3 || reference.length > 120)) {
    throw new TypeError("A refund payment reference is required");
  }
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
  ];
  let approvalIndex = -1;
  if (snapshot && ticket.item_id !== null) {
    const approval = await stagingFinancialApproval(
      request,
      db,
      admin,
      "refund",
      ticket.id,
      snapshot.gross_paisa,
      { path: "/api/tickets/status", data: { ticket_id: ticket.id, status } },
    );
    if (approval.response) return approval.response;
    if (approval.approvalId !== null) {
      approvalIndex = statements.length;
      statements.push(db.prepare(`UPDATE staging_financial_approval_requests
        SET status='consumed',revision=revision+1
        WHERE id=? AND status='approved' AND revision=?
          AND initiator_id=? AND reviewer_id<>?`)
        .bind(approval.approvalId, approval.revision, admin.id, admin.id));
    }
  }
  statements.push(db.prepare(`UPDATE staging_support_tickets
    SET status=?,updated_at=?,refund_reference=?
    WHERE id=? AND status=?${approvalIndex >= 0 ? " AND changes()=1" : ""}`)
    .bind(status, now, status === "resolved" ? reference : "", ticket.id, ticket.status));
  const ticketUpdateIndex = statements.length - 1;
  if (snapshot && ticket.item_id !== null) {
    statements.push(db.prepare(`INSERT INTO staging_financial_entries
      (store_id,item_id,kind,gross_paisa,commission_paisa,net_paisa,reference,created_at)
      SELECT ?,?,'refund',?,?,?,'ticket-' || ?,? WHERE changes()=1`)
      .bind(
        snapshot.store_id,
        ticket.item_id,
        snapshot.gross_paisa,
        snapshot.commission_paisa,
        snapshot.net_paisa,
        ticket.id,
        now,
      ));
  }
  statements.push(db.prepare(`INSERT INTO staging_audit_events
    (actor_id,event,target_type,target_id,created_at)
    SELECT ?,'ticket_' || ?,'ticket',?,? WHERE changes()=1`)
    .bind(admin.id, status, ticket.id, now));
  const results = await db.batch(statements);
  if (
    (approvalIndex >= 0 && results[approvalIndex].meta.changes !== 1) ||
    results[ticketUpdateIndex].meta.changes !== 1
  ) {
    return jsonResponse(request, 409, { error: "Ticket changed; refresh and retry" });
  }
  return jsonResponse(request, 200, { message: `Ticket ${status}` });
}

async function stagingFinancialApproval(
  request: Request,
  db: D1Database,
  initiator: StagingUser,
  kind: "refund" | "payout",
  targetId: number,
  amount: number,
  payload: Record<string, unknown>,
): Promise<{ approvalId: number | null; revision: number | null; response?: Response }> {
  const policy = await db.prepare(`SELECT ${kind}_threshold_paisa AS threshold
    FROM staging_financial_policy WHERE id=1`)
    .first<{ threshold: number }>();
  if (amount < (policy?.threshold ?? 10_000_000)) {
    return { approvalId: null, revision: null };
  }
  const payloadHash = await sha256Hex(JSON.stringify(payload));
  const operationKey = await sha256Hex(`${kind}:${targetId}:${amount}:${payloadHash}`);
  let approval = await db.prepare(`SELECT id,initiator_id,reviewer_id,status,revision
    FROM staging_financial_approval_requests WHERE operation_key=?`)
    .bind(operationKey)
    .first<{
      id: number;
      initiator_id: number;
      reviewer_id: number | null;
      status: string;
      revision: number;
    }>();
  if (!approval) {
    const now = new Date().toISOString();
    const created = await db.batch([
      db.prepare(`INSERT OR IGNORE INTO staging_financial_approval_requests
      (kind,target_id,amount_paisa,payload_hash,operation_key,initiator_id,created_at)
      VALUES(?,?,?,?,?,?,?)`)
        .bind(
          kind,
          targetId,
          amount,
          payloadHash,
          operationKey,
          initiator.id,
          now,
        ),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'financial_approval_requested','financial_approval',id,?
        FROM staging_financial_approval_requests
        WHERE operation_key=? AND changes()=1`)
        .bind(initiator.id, now, operationKey),
    ]);
    approval = await db.prepare(`SELECT id,initiator_id,reviewer_id,status,revision
      FROM staging_financial_approval_requests WHERE operation_key=?`)
      .bind(operationKey)
      .first<{
        id: number;
        initiator_id: number;
        reviewer_id: number | null;
        status: string;
        revision: number;
      }>();
    if (!approval) throw new Error("Financial approval request was not persisted");
    if (created[0].meta.changes === 1) {
      return {
        approvalId: null,
        revision: null,
        response: jsonResponse(request, 202, {
          message: "A different MFA-enabled administrator must review this operation. No money or status changed.",
          approval_required: approval.id,
        }),
      };
    }
  }
  if (!approval) throw new Error("Financial approval request disappeared");
  if (approval.initiator_id !== initiator.id) {
    return {
      approvalId: null,
      revision: null,
      response: jsonResponse(request, 403, { error: "Only the original requester can execute this approved operation" }),
    };
  }
  if (approval.status === "pending") {
    return {
      approvalId: null,
      revision: null,
      response: jsonResponse(request, 202, {
        message: "Waiting for an independent administrator. No money or status changed.",
        approval_required: approval.id,
      }),
    };
  }
  if (approval.status !== "approved") {
    return {
      approvalId: null,
      revision: null,
      response: jsonResponse(request, 409, { error: "Approval rejected or already consumed" }),
    };
  }
  if (approval.reviewer_id === initiator.id) {
    return {
      approvalId: null,
      revision: null,
      response: jsonResponse(request, 403, { error: "Self-approval is not allowed" }),
    };
  }
  const reviewer = approval.reviewer_id === null
    ? null
    : await db.prepare(`SELECT u.id FROM staging_users u
        JOIN staging_admin_mfa m ON m.user_id=u.id AND m.enabled=1
        WHERE u.id=? AND u.role='admin' AND u.active=1`)
      .bind(approval.reviewer_id)
      .first<{ id: number }>();
  if (!reviewer) {
    await db.prepare(`UPDATE staging_financial_approval_requests
      SET status='pending',reviewer_id=NULL,revision=revision+1,
        reason='Reviewer permission changed; review again'
      WHERE id=? AND status='approved'`)
      .bind(approval.id)
      .run();
    return {
      approvalId: null,
      revision: null,
      response: jsonResponse(request, 202, {
        message: "Reviewer is no longer an active MFA-enabled administrator; independent review is required again.",
        approval_required: approval.id,
      }),
    };
  }
  return { approvalId: approval.id, revision: approval.revision };
}

async function stagingStoreBalance(db: D1Database, storeId: number): Promise<{
  store_id: number;
  gross_paisa: number;
  commission_paisa: number;
  net_paisa: number;
  paid_paisa: number;
  reserved_paisa: number;
  available_paisa: number;
}> {
  const [ledger, payouts] = await Promise.all([
    db.prepare(`SELECT
      SUM(CASE WHEN kind='collection' THEN gross_paisa ELSE -gross_paisa END) AS gross,
      SUM(CASE WHEN kind='collection' THEN commission_paisa ELSE -commission_paisa END) AS commission,
      SUM(CASE WHEN kind='collection' THEN net_paisa ELSE -net_paisa END) AS net
      FROM staging_financial_entries WHERE store_id=?`)
      .bind(storeId)
      .first<{ gross: number | null; commission: number | null; net: number | null }>(),
    db.prepare(`SELECT
      SUM(CASE WHEN status='paid' THEN amount_paisa ELSE 0 END) AS paid,
      SUM(CASE WHEN status IN ('requested','approved') THEN amount_paisa ELSE 0 END) AS reserved
      FROM staging_seller_payouts WHERE store_id=?`)
      .bind(storeId)
      .first<{ paid: number | null; reserved: number | null }>(),
  ]);
  const net = ledger?.net ?? 0;
  const paid = payouts?.paid ?? 0;
  const reserved = payouts?.reserved ?? 0;
  return {
    store_id: storeId,
    gross_paisa: ledger?.gross ?? 0,
    commission_paisa: ledger?.commission ?? 0,
    net_paisa: net,
    paid_paisa: paid,
    reserved_paisa: reserved,
    available_paisa: net - paid - reserved,
  };
}

async function stagingFinance(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.active !== 1) return jsonResponse(request, 403, { error: "Account unavailable" });
  let storeId: number | null = null;
  if (user.role === "admin") {
    const admin = await stagingAdminRequired(request, db, "finance_read");
    if (admin instanceof Response) return admin;
  } else if (user.role === "employee") {
    const employee = await stagingAdminRequired(request, db, "finance_read");
    if (employee instanceof Response) return employee;
    storeId = null;
  } else if (user.role === "seller") {
    const seller = await stagingSellerRequired(request, db);
    if (seller instanceof Response) return seller;
    storeId = seller.store_id;
  } else {
    return jsonResponse(request, 403, { error: "Seller or admin account required" });
  }
  const stores = storeId === null
    ? await db.prepare("SELECT id,name FROM catalog_stores ORDER BY id LIMIT 200").all<{ id: number; name: string }>()
    : await db.prepare("SELECT id,name FROM catalog_stores WHERE id=?")
      .bind(storeId)
      .all<{ id: number; name: string }>();
  const balances = await Promise.all(stores.results.map((store) =>
    stagingStoreBalance(db, store.id).then((balance) => ({ ...balance, store_name: store.name })),
  ));
  const filter = storeId === null ? "" : " WHERE store_id=?";
  const args = storeId === null ? [] : [storeId];
  const [payouts, entries, uncollected] = await Promise.all([
    db.prepare(`SELECT * FROM staging_seller_payouts${filter}
      ORDER BY id DESC LIMIT 100`).bind(...args).all(),
    db.prepare(`SELECT f.*,i.order_id,s.name AS store_name
      FROM staging_financial_entries f
      JOIN staging_order_items i ON i.id=f.item_id
      JOIN catalog_stores s ON s.id=f.store_id
      ${storeId === null ? "" : "WHERE f.store_id=?"}
      ORDER BY f.id DESC LIMIT 200`)
      .bind(...args)
      .all(),
    db.prepare(`SELECT i.id,i.order_id,i.store_id,i.line_total_paisa,s.name AS store_name
      FROM staging_order_items i JOIN catalog_stores s ON s.id=i.store_id
      WHERE i.status='delivered' ${storeId === null ? "" : "AND i.store_id=?"}
        AND NOT EXISTS(SELECT 1 FROM staging_financial_entries f
          WHERE f.item_id=i.id AND f.kind='collection')
      ORDER BY i.id DESC LIMIT 100`)
      .bind(...args)
      .all(),
  ]);
  return jsonResponse(request, 200, {
    balances,
    payouts: payouts.results,
    entries: entries.results,
    uncollected: uncollected.results,
    commission_bps: 500,
    scope: "COD collection and seller payouts are manual. No payment provider is connected and no transfer is performed by this API.",
  });
}

async function stagingFinanceCollect(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db, "finance_manage");
  if (admin instanceof Response) return admin;
  const data = await readJson(request);
  const itemId = data.item_id;
  const reference = typeof data.reference === "string" ? data.reference.trim() : "";
  if (!isSafeInteger(itemId) || itemId <= 0 || reference.length < 3 || reference.length > 120) {
    throw new TypeError("Enter a delivered item and actual COD collection reference");
  }
  const item = await db.prepare(`SELECT i.id,i.store_id,i.order_id,i.line_total_paisa
    FROM staging_order_items i WHERE i.id=? AND i.status='delivered'`)
    .bind(itemId)
    .first<{ id: number; store_id: number; order_id: number; line_total_paisa: number }>();
  if (!item) return jsonResponse(request, 409, { error: "Delivered item required" });
  const existing = await db.prepare("SELECT 1 FROM staging_financial_entries WHERE item_id=? AND kind='collection'")
    .bind(item.id)
    .first();
  if (existing) return jsonResponse(request, 409, { error: "COD collection was already recorded" });
  const policy = await db.prepare("SELECT commission_bps FROM staging_financial_policy WHERE id=1")
    .first<{ commission_bps: number }>();
  const commissionBps = policy?.commission_bps ?? 500;
  const commission = Math.floor(item.line_total_paisa * commissionBps / 10_000);
  const now = new Date().toISOString();
  const result = await db.batch([
    db.prepare(`INSERT OR IGNORE INTO staging_sale_snapshots
      (item_id,store_id,gross_paisa,commission_bps,commission_paisa,net_paisa,created_at)
      VALUES(?,?,?,?,?,?,?)`)
      .bind(
        item.id,
        item.store_id,
        item.line_total_paisa,
        commissionBps,
        commission,
        item.line_total_paisa - commission,
        now,
      ),
    db.prepare(`INSERT INTO staging_financial_entries
      (store_id,item_id,kind,gross_paisa,commission_paisa,net_paisa,reference,created_at)
      SELECT store_id,item_id,'collection',gross_paisa,commission_paisa,net_paisa,?,?
      FROM staging_sale_snapshots WHERE item_id=?`)
      .bind(reference, now, item.id),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'cod_collected','order_item',?,? WHERE changes()=1`)
      .bind(admin.id, item.id, now),
  ]);
  if (result[1].meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "COD collection was recorded concurrently; refresh" });
  }
  return jsonResponse(request, 200, { message: "Manual COD collection recorded; no transfer was made" });
}

async function stagingPayoutRequest(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const seller = await stagingSellerRequired(request, db);
  if (seller instanceof Response) return seller;
  const data = await readJson(request);
  const amount = data.amount_paisa;
  const requestKey = typeof data.request_key === "string" ? data.request_key : "";
  if (
    !isSafeInteger(amount) ||
    amount <= 0 ||
    amount > 100_000_000_000 ||
    (requestKey && (requestKey.length < 12 || requestKey.length > 100))
  ) {
    throw new TypeError("Enter a valid payout amount and request key");
  }
  if (requestKey) {
    const previous = await db.prepare(`SELECT payout_id,amount_paisa
      FROM staging_payout_request_keys WHERE user_id=? AND request_key=?`)
      .bind(seller.id, requestKey)
      .first<{ payout_id: number; amount_paisa: number }>();
    if (previous) {
      if (previous.amount_paisa !== amount) {
        return jsonResponse(request, 409, { error: "Payout request key was used with a different amount" });
      }
      return jsonResponse(request, 200, {
        message: "Existing payout request returned; nothing reserved twice",
        payout_id: previous.payout_id,
        replayed: true,
      });
    }
  } else {
    const previous = await db.prepare(`SELECT id FROM staging_seller_payouts
      WHERE store_id=? AND amount_paisa=? AND status IN ('requested','approved')
      ORDER BY id LIMIT 1`)
      .bind(seller.store_id, amount)
      .first<{ id: number }>();
    if (previous) {
      return jsonResponse(request, 200, {
        message: "A matching payout is already pending",
        payout_id: previous.id,
        replayed: true,
      });
    }
  }
  const [balance, unsettled] = await Promise.all([
    stagingStoreBalance(db, seller.store_id),
    db.prepare(`SELECT 1 AS found FROM staging_support_tickets t
      JOIN staging_order_items i ON i.id=t.item_id
      WHERE i.store_id=? AND t.kind IN ('refund','dispute')
        AND t.status NOT IN ('rejected','resolved') LIMIT 1`)
      .bind(seller.store_id)
      .first<{ found: number }>(),
  ]);
  if (amount > balance.available_paisa) {
    return jsonResponse(request, 409, { error: "Insufficient available balance" });
  }
  if (unsettled) {
    return jsonResponse(request, 409, { error: "Resolve open refund or dispute tickets before requesting payout" });
  }
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    db.prepare(`INSERT INTO staging_seller_payouts
      (store_id,amount_paisa,status,reference,created_at,updated_at)
      SELECT ?,?,'requested','',?,?
      WHERE ? <= (
        SELECT COALESCE(SUM(CASE WHEN kind='collection' THEN net_paisa ELSE -net_paisa END),0)
          - COALESCE((SELECT SUM(amount_paisa) FROM staging_seller_payouts
            WHERE store_id=? AND status IN ('requested','approved','paid')),0)
        FROM staging_financial_entries WHERE store_id=?
      )
      AND NOT EXISTS(SELECT 1 FROM staging_support_tickets t
        JOIN staging_order_items i ON i.id=t.item_id
        WHERE i.store_id=? AND t.kind IN ('refund','dispute')
          AND t.status NOT IN ('rejected','resolved'))`)
      .bind(
        seller.store_id,
        amount,
        now,
        now,
        amount,
        seller.store_id,
        seller.store_id,
        seller.store_id,
      ),
  ];
  if (requestKey) {
    statements.push(db.prepare(`INSERT INTO staging_payout_request_keys
      (user_id,request_key,payout_id,amount_paisa)
      SELECT ?, ?, last_insert_rowid(), ? WHERE changes()=1`)
      .bind(seller.id, requestKey, amount));
  }
  statements.push(db.prepare(`INSERT INTO staging_audit_events
    (actor_id,event,target_type,target_id,created_at)
    SELECT ?,'payout_requested','payout',MAX(id),? FROM staging_seller_payouts
    WHERE store_id=? AND changes()=1`)
    .bind(seller.id, now, seller.store_id));
  const created = await db.batch(statements);
  if (created[0].meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "Balance changed or an open refund/dispute appeared; refresh and retry" });
  }
  return jsonResponse(request, 201, {
    message: "Payout request recorded; no money transferred",
    payout_id: created[0].meta.last_row_id,
    replayed: false,
  });
}

async function stagingPayoutStatus(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db, "finance_manage");
  if (admin instanceof Response) return admin;
  const data = await readJson(request);
  const payoutId = data.payout_id;
  const status = data.status;
  const reference = typeof data.reference === "string" ? data.reference.trim() : "";
  if (
    !isSafeInteger(payoutId) ||
    payoutId <= 0 ||
    !["approved", "paid", "rejected"].includes(String(status))
  ) {
    throw new TypeError("Invalid payout status");
  }
  const payout = await db.prepare(`SELECT * FROM staging_seller_payouts WHERE id=?`)
    .bind(payoutId)
    .first<{
      id: number;
      store_id: number;
      amount_paisa: number;
      status: string;
      reference: string;
    }>();
  if (!payout) return jsonResponse(request, 404, { error: "Payout not found" });
  const transitions: Record<string, string[]> = {
    requested: ["approved", "rejected"],
    approved: ["paid", "rejected"],
    paid: [],
    rejected: [],
  };
  if (!transitions[payout.status]?.includes(status as string)) {
    return jsonResponse(request, 409, { error: "Invalid payout transition" });
  }
  if (status === "paid" && (reference.length < 3 || reference.length > 120)) {
    throw new TypeError("External transfer reference required");
  }
  if (status === "approved" || status === "paid") {
    const [balance, unsettled] = await Promise.all([
      stagingStoreBalance(db, payout.store_id),
      db.prepare(`SELECT 1 AS found FROM staging_support_tickets t
        JOIN staging_order_items i ON i.id=t.item_id
        WHERE i.store_id=? AND t.kind IN ('refund','dispute')
          AND t.status NOT IN ('rejected','resolved') LIMIT 1`)
        .bind(payout.store_id)
        .first<{ found: number }>(),
    ]);
    if (balance.available_paisa < 0 || unsettled) {
      return jsonResponse(request, 409, { error: "Balance changed or an open dispute is pending" });
    }
  }
  const canonicalReference = status === "paid" ? reference : "";
  const approval = status === "approved" || status === "paid"
    ? await stagingFinancialApproval(
      request,
      db,
      admin,
      "payout",
      payout.id,
      payout.amount_paisa,
      { path: "/api/finance/payout-status", data: { payout_id: payout.id, status, reference: canonicalReference } },
    )
    : { approvalId: null, revision: null };
  if (approval.response) return approval.response;
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  if (approval.approvalId !== null) {
    statements.push(db.prepare(`UPDATE staging_financial_approval_requests
      SET status='consumed',revision=revision+1
      WHERE id=? AND status='approved' AND revision=?
        AND initiator_id=? AND reviewer_id<>?`)
      .bind(approval.approvalId, approval.revision, admin.id, admin.id));
  }
  statements.push(db.prepare(`UPDATE staging_seller_payouts SET status=?,reference=?,updated_at=?
    WHERE id=? AND status=?${approval.approvalId !== null ? " AND changes()=1" : ""}`)
    .bind(status, canonicalReference, now, payout.id, payout.status));
  statements.push(db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
    SELECT ?,'payout_' || ?,'payout',?,? WHERE changes()=1`)
    .bind(admin.id, status, payout.id, now));
  const results = await db.batch(statements);
  const payoutResult = results[approval.approvalId === null ? 0 : 1];
  if (payoutResult.meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "Payout changed or approval is no longer valid" });
  }
  return jsonResponse(request, 200, { message: `Payout ${status}; any transfer remains manual` });
}

async function stagingFinancialApprovalApi(
  request: Request,
  db: D1Database,
  url: URL,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db, "finance_approve");
  if (admin instanceof Response) return admin;
  const action = url.pathname.slice("/api/financial-approvals/".length);
  if (action === "policy") {
    const policyOwner = await db.prepare(
      "SELECT owner_user_id FROM staging_admin_bootstrap WHERE id=1",
    ).first<{ owner_user_id: number | null }>();
    const isOwner = policyOwner?.owner_user_id === admin.id;
    if (request.method === "GET" || request.method === "HEAD") {
      const policy = await db.prepare("SELECT * FROM staging_financial_policy WHERE id=1")
        .first();
      return jsonResponse(request, 200, { policy, owner: isOwner });
    }
    if (!isOwner) return jsonResponse(request, 403, { error: "Owner administrator required" });
    const data = await readJson(request);
    const revision = data.revision;
    const refundThreshold = data.refund_threshold_paisa;
    const payoutThreshold = data.payout_threshold_paisa;
    if (
      !isSafeInteger(revision) ||
      revision < 0 ||
      !isSafeInteger(refundThreshold) ||
      refundThreshold < 100 ||
      refundThreshold > 100_000_000_000 ||
      !isSafeInteger(payoutThreshold) ||
      payoutThreshold < 100 ||
      payoutThreshold > 100_000_000_000
    ) {
      throw new TypeError("Invalid financial approval thresholds");
    }
    const now = new Date().toISOString();
    const results = await db.batch([
      db.prepare(`UPDATE staging_financial_policy SET
        refund_threshold_paisa=?,payout_threshold_paisa=?,revision=revision+1
        WHERE id=1 AND revision=?`)
        .bind(refundThreshold, payoutThreshold, revision),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'financial_thresholds_changed','financial_policy',1,? WHERE changes()=1`)
        .bind(admin.id, now),
    ]);
    if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1) {
      return jsonResponse(request, 409, { error: "Financial policy changed; refresh" });
    }
    return jsonResponse(request, 200, { message: "Financial approval policy updated" });
  }
  if (action === "requests") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse(request, 405, { error: "Use GET" });
    }
    const page = Number(url.searchParams.get("page") ?? "1");
    const status = url.searchParams.get("status") ?? "pending";
    const filterKeys: string[] = [];
    url.searchParams.forEach((_value, key) => filterKeys.push(key));
    if (
      filterKeys.some((key) => key !== "page" && key !== "status") ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100_000 ||
      !["pending", "approved", "rejected", "consumed"].includes(status)
    ) {
      return jsonResponse(request, 400, { error: "Invalid approval filter" });
    }
    const rows = await db.prepare(`SELECT id,kind,target_id,amount_paisa,
      initiator_id,reviewer_id,status,revision,reason,created_at,reviewed_at
      FROM staging_financial_approval_requests WHERE status=?
      ORDER BY id DESC LIMIT 25 OFFSET ?`)
      .bind(status, (page - 1) * 25)
      .all();
    return jsonResponse(request, 200, { requests: rows.results, page, user_id: admin.id, can_review: true });
  }
  if (action === "review" && request.method === "POST") {
    const data = await readJson(request);
    const approvalId = data.approval_id;
    const revision = data.revision;
    const status = data.status;
    const reason = typeof data.reason === "string" ? data.reason.trim() : "";
    if (
      !isSafeInteger(approvalId) ||
      approvalId <= 0 ||
      !isSafeInteger(revision) ||
      revision < 0 ||
      (status !== "approved" && status !== "rejected") ||
      reason.length < 10 ||
      reason.length > 500
    ) {
      throw new TypeError("Enter a valid decision and review reason");
    }
    const reviewedAt = new Date().toISOString();
    const results = await db.batch([
      db.prepare(`UPDATE staging_financial_approval_requests
        SET status=?,reason=?,reviewer_id=?,reviewed_at=?,revision=revision+1
        WHERE id=? AND status='pending' AND revision=? AND initiator_id<>?`)
        .bind(status, reason, admin.id, reviewedAt, approvalId, revision, admin.id),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'financial_request_' || ?,'financial_approval',?,? WHERE changes()=1`)
        .bind(admin.id, status, approvalId, reviewedAt),
    ]);
    if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1) {
      return jsonResponse(request, 409, { error: "Request already reviewed, changed, or initiated by this administrator" });
    }
    return jsonResponse(request, 200, {
      message: `Financial request ${status}. The original requester must execute the unchanged operation.`,
    });
  }
  return jsonResponse(request, 404, { error: "Financial approval endpoint not found" });
}

async function stagingAdminSetupStatus(
  request: Request,
  db: D1Database,
  bootstrapConfigured: boolean,
): Promise<Response> {
  const state = await db.prepare(`SELECT
    EXISTS(SELECT 1 FROM staging_users WHERE role='admin') AS has_admin,
    completed_at,claim_expires FROM staging_admin_bootstrap WHERE id=1`)
    .first<{ has_admin: number; completed_at: string | null; claim_expires: number | null }>();
  const now = Math.floor(Date.now() / 1000);
  return jsonResponse(request, 200, {
    setup_available: Boolean(
      state &&
      state.has_admin === 0 &&
      !state.completed_at &&
      (!state.claim_expires || state.claim_expires <= now),
    ),
    bootstrap_configured: bootstrapConfigured,
  });
}

async function stagingAdminFirstSetup(
  request: Request,
  db: D1Database,
  bootstrapToken: string | undefined,
): Promise<Response> {
  if (!bootstrapToken) {
    return jsonResponse(request, 503, { error: "Admin bootstrap is not configured" });
  }
  const data = await readJson(request);
  const fullname = typeof data.fullname === "string" ? data.fullname.trim() : "";
  const email = typeof data.email === "string"
    ? data.email.trim().toLowerCase().slice(0, 254)
    : "";
  const password = typeof data.password === "string" ? data.password : "";
  const setupKey = typeof data.setup_key === "string" ? data.setup_key : "";
  if (
    fullname.length < 2 ||
    fullname.length > 100 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length < 8 ||
    password.length > 128 ||
    setupKey.length < 32 ||
    setupKey.length > 256
  ) {
    throw new TypeError("Enter a valid name, email, password and setup key");
  }
  const rateLimitResponse = await stagingRegistrationRateLimit(request, db, email);
  if (rateLimitResponse) return rateLimitResponse;
  if (!constantTimeEqual(setupKey, bootstrapToken)) {
    return jsonResponse(request, 403, { error: "Admin setup key is invalid" });
  }

  const passwordHash = await makeStagingPassword(password);
  const claimToken = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const claim = await db.prepare(`UPDATE staging_admin_bootstrap
    SET claim_token=?,claim_expires=?
    WHERE id=1 AND completed_at IS NULL
      AND (claim_token IS NULL OR claim_expires<=?)
      AND NOT EXISTS(SELECT 1 FROM staging_users WHERE role='admin')
      AND NOT EXISTS(SELECT 1 FROM staging_credentials WHERE email=?)`)
    .bind(claimToken, now + 300, now, email)
    .run();
  if (claim.meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "Admin setup is unavailable or the email is already used" });
  }

  try {
    await db.batch([
      db.prepare(`INSERT INTO staging_users(role,active,revision,fullname)
        VALUES('admin',1,0,?)`)
        .bind(fullname),
      db.prepare(`INSERT INTO staging_credentials(user_id,email,password_hash,updated_at)
        VALUES(last_insert_rowid(),?,?,?)`)
        .bind(email, passwordHash, new Date().toISOString()),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        VALUES(last_insert_rowid(),'admin_first_setup','admin',last_insert_rowid(),?)`)
        .bind(new Date().toISOString()),
      db.prepare(`UPDATE staging_admin_bootstrap
        SET claim_token=NULL,claim_expires=NULL,completed_at=?,
          owner_user_id=(SELECT user_id FROM staging_credentials WHERE email=?)
        WHERE id=1 AND claim_token=?`)
        .bind(new Date().toISOString(), email, claimToken),
    ]);
  } catch (error) {
    const cleanup = await db.prepare(`UPDATE staging_admin_bootstrap
      SET claim_token=NULL,claim_expires=NULL WHERE id=1 AND claim_token=?`)
      .bind(claimToken)
      .run();
    if (cleanup.meta.changes !== 1) {
      console.error("Admin bootstrap claim cleanup failed");
    }
    throw error;
  }
  return jsonResponse(request, 201, {
    message: "Admin account created. Sign in and enable MFA before using admin tools.",
  });
}

async function stagingAdminCreateAccount(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db);
  if (admin instanceof Response) return admin;
  const data = await readJson(request);
  const fullname = typeof data.fullname === "string" ? data.fullname.trim() : "";
  const email = typeof data.email === "string"
    ? data.email.trim().toLowerCase().slice(0, 254)
    : "";
  const password = typeof data.password === "string" ? data.password : "";
  const currentPassword = typeof data.current_password === "string"
    ? data.current_password
    : "";
  if (
    fullname.length < 2 ||
    fullname.length > 100 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length < 12 ||
    password.length > 128 ||
    !currentPassword
  ) {
    throw new TypeError("Enter valid account details and confirm your current password");
  }
  const currentCredential = await db.prepare(`SELECT password_hash
    FROM staging_credentials WHERE user_id=?`)
    .bind(admin.id)
    .first<{ password_hash: string }>();
  if (
    !currentCredential ||
    !(await verifyStagingPassword(currentPassword, currentCredential.password_hash))
  ) {
    return jsonResponse(request, 403, { error: "Current administrator password required" });
  }
  const passwordHash = await makeStagingPassword(password);
  try {
    const results = await db.batch([
      db.prepare(`INSERT INTO staging_users(role,active,revision,fullname)
        VALUES('admin',1,0,?)`)
        .bind(fullname),
      db.prepare(`INSERT INTO staging_credentials(user_id,email,password_hash,updated_at)
        VALUES(last_insert_rowid(),?,?,?)`)
        .bind(email, passwordHash, new Date().toISOString()),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'admin_account_created','admin',user_id,? FROM staging_credentials
        WHERE email=?`)
        .bind(admin.id, new Date().toISOString(), email),
    ]);
    return jsonResponse(request, 201, {
      user_id: results[0].meta.last_row_id,
      message: "Admin account created. The new administrator must sign in and enable MFA before admin tools are available.",
    });
  } catch (error) {
    if (error instanceof Error && /UNIQUE constraint failed: staging_credentials\.email/.test(error.message)) {
      return jsonResponse(request, 409, { error: "An account already uses that email" });
    }
    throw error;
  }
}

async function stagingPrimaryAdminRequired(
  request: Request,
  db: D1Database,
): Promise<StagingUser | Response> {
  const admin = await stagingAdminRequired(request, db);
  if (admin instanceof Response) return admin;
  const bootstrap = await db.prepare(
    "SELECT owner_user_id FROM staging_admin_bootstrap WHERE id=1",
  ).first<{ owner_user_id: number }>();
  if (!bootstrap || bootstrap.owner_user_id !== admin.id) {
    return jsonResponse(request, 403, { error: "Only the primary administrator may manage employees" });
  }
  return admin;
}

async function stagingTeamApi(request: Request, db: D1Database, url: URL): Promise<Response> {
  const action = url.pathname.slice("/api/team/".length);
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.active !== 1) return jsonResponse(request, 403, { error: "Account unavailable" });

  if (action === "self") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse(request, 405, { error: "Use GET" });
    }
    if (user.role === "admin") {
      return jsonResponse(request, 200, {
        user: { id: user.id, fullname: user.fullname, email: user.email, role: user.role },
        employee: null,
        owner: true,
        mfa_enabled: true,
        permission_labels: TEAM_PERMISSIONS,
      });
    }
    if (user.role !== "employee") return jsonResponse(request, 403, { error: "Staff account required" });
    const employee = await db.prepare(`SELECT e.*,u.fullname,c.email
      FROM staging_employees e
      JOIN staging_users u ON u.id=e.user_id
      JOIN staging_credentials c ON c.user_id=u.id
      WHERE e.user_id=?`)
      .bind(user.id)
      .first<Record<string, unknown>>();
    if (!employee || employee.active !== 1) return jsonResponse(request, 403, { error: "Staff account inactive" });
    const permissions = JSON.parse(String(employee.permissions || "[]")) as string[];
    return jsonResponse(request, 200, {
      user: { id: user.id, fullname: user.fullname, email: user.email, role: user.role },
      employee: { ...employee, permissions },
      owner: false,
      mfa_enabled: false,
      permission_labels: TEAM_PERMISSIONS,
    });
  }

  if (action === "profile") {
    if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
    if (user.role !== "employee") return jsonResponse(request, 403, { error: "Employee account required" });
    const employee = await db.prepare("SELECT must_change_password FROM staging_employees WHERE user_id=?")
      .bind(user.id).first<{ must_change_password: number }>();
    if (!employee || employee.must_change_password === 1) {
      return jsonResponse(request, 403, { error: "Change your temporary password first", password_change_required: true });
    }
    const data = await readJson(request);
    const fullname = typeof data.fullname === "string" ? data.fullname.trim() : "";
    const phone = typeof data.phone === "string" ? data.phone.trim() : "";
    if (fullname.length < 2 || fullname.length > 100) throw new TypeError("Invalid full name");
    if (phone && !/^\+?[0-9]{7,15}$/.test(phone)) throw new TypeError("Invalid phone number");
    const now = new Date().toISOString();
    await db.batch([
      db.prepare("UPDATE staging_users SET fullname=? WHERE id=?").bind(fullname, user.id),
      db.prepare("UPDATE staging_employees SET phone=?,updated_at=? WHERE user_id=?").bind(phone, now, user.id),
      db.prepare(`INSERT INTO staging_team_audit(actor_id,target_id,action,details,created_at)
        VALUES(?,?,?,?,?)`).bind(user.id, user.id, "profile_updated", JSON.stringify({ phone }), now),
    ]);
    return jsonResponse(request, 200, { message: "Profile updated" });
  }

  const owner = await stagingPrimaryAdminRequired(request, db);
  if (owner instanceof Response) return owner;

  if (action === "users") {
    if (request.method !== "GET" && request.method !== "HEAD") return jsonResponse(request, 405, { error: "Use GET" });
    const term = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const pattern = `%${term}%`;
    const count = await db.prepare(`SELECT COUNT(*) AS total
      FROM staging_employees e JOIN staging_users u ON u.id=e.user_id
      JOIN staging_credentials c ON c.user_id=u.id
      WHERE u.fullname LIKE ? OR c.email LIKE ? OR e.employee_code LIKE ?`)
      .bind(pattern, pattern, pattern).first<{ total: number }>();
    const rows = await db.prepare(`SELECT e.*,u.fullname,c.email
      FROM staging_employees e JOIN staging_users u ON u.id=e.user_id
      JOIN staging_credentials c ON c.user_id=u.id
      WHERE u.fullname LIKE ? OR c.email LIKE ? OR e.employee_code LIKE ?
      ORDER BY e.user_id DESC LIMIT 25 OFFSET ?`)
      .bind(pattern, pattern, pattern, (page - 1) * 25).all<Record<string, unknown>>();
    const employees = rows.results.map((row) => ({ ...row, permissions: JSON.parse(String(row.permissions || "[]")) }));
    return jsonResponse(request, 200, { employees, roles: TEAM_ROLES, permissions: TEAM_PERMISSIONS, total: count?.total ?? 0, page });
  }

  if (action === "audit") {
    if (request.method !== "GET" && request.method !== "HEAD") return jsonResponse(request, 405, { error: "Use GET" });
    const events = await db.prepare(`SELECT a.*,u.fullname AS actor_name,t.fullname AS target_name
      FROM staging_team_audit a
      JOIN staging_users u ON u.id=a.actor_id
      JOIN staging_users t ON t.id=a.target_id
      ORDER BY a.id DESC LIMIT 100`).all();
    return jsonResponse(request, 200, { events: events.results });
  }

  const data = await readJson(request);
  const now = new Date().toISOString();
  if (action === "create") {
    const fullname = typeof data.fullname === "string" ? data.fullname.trim() : "";
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase().slice(0, 254) : "";
    const password = typeof data.password === "string" ? data.password : "";
    if (fullname.length < 2 || fullname.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 8 || password.length > 128) throw new TypeError("Use a valid name, email and 8-128 character password");
    const role = typeof data.staff_role === "string" && TEAM_ROLES[data.staff_role] ? data.staff_role : "";
    if (!role) throw new TypeError("Invalid staff role");
    const supplied = Array.isArray(data.permissions) ? data.permissions.filter((p): p is string => typeof p === "string" && Object.hasOwn(TEAM_PERMISSIONS, p)) : [];
    const permissions = role === "custom" ? [...new Set(supplied)] : TEAM_ROLES[role];
    const title = typeof data.title === "string" ? data.title.trim().slice(0, 100) : "";
    const department = typeof data.department === "string" ? data.department.trim().slice(0, 80) : "";
    const existing = await db.prepare("SELECT 1 FROM staging_credentials WHERE email=?").bind(email).first();
    if (existing) return jsonResponse(request, 409, { error: "Email already belongs to an account" });
    const passwordHash = await makeStagingPassword(password);
    try {
      const inserted = await db.prepare(
        "INSERT INTO staging_users(role,active,fullname) VALUES('employee',1,?)",
      ).bind(fullname).run();
      const userId = Number(inserted.meta.last_row_id);
      if (!Number.isSafeInteger(userId) || userId <= 0) throw new Error("Employee ID was not returned");
      await db.batch([
        db.prepare(`INSERT INTO staging_credentials(user_id,email,password_hash,updated_at)
          VALUES(?,?,?,?)`).bind(userId, email, passwordHash, now),
        db.prepare(`INSERT INTO staging_employees(user_id,employee_code,title,department,phone,staff_role,permissions,active,must_change_password,revision,created_by,created_at,updated_at)
          VALUES(?,?,?,?,'',?,?,1,1,0,?,?,?)`).bind(
            userId,
            `BNG-${String(userId).padStart(6,"0")}`,
            title,
            department,
            role,
            JSON.stringify(permissions),
            owner.id,
            now,
            now,
          ),
        db.prepare(`INSERT INTO staging_team_audit(actor_id,target_id,action,details,created_at)
          VALUES(?,?,?,?,?)`).bind(owner.id, userId, "created", JSON.stringify({ staff_role: role, permissions }), now),
      ]);
      return jsonResponse(request, 201, { message: "Employee created. They must change the temporary password on first login.", user_id: userId });
    } catch (error) {
      if (error instanceof Error && /UNIQUE constraint failed/.test(error.message)) {
        return jsonResponse(request, 409, { error: "Email or employee code already exists" });
      }
      throw error;
    }
  }

  if (action === "update" || action === "reset-password" || action === "revoke") {
    const userId = Number(data.user_id);
    if (!Number.isSafeInteger(userId) || userId <= 0) throw new TypeError("Invalid employee");
    const employee = await db.prepare(`SELECT e.* FROM staging_employees e
      JOIN staging_users u ON u.id=e.user_id WHERE e.user_id=? AND u.role='employee'`)
      .bind(userId).first<Record<string, unknown>>();
    if (!employee) return jsonResponse(request, 404, { error: "Employee not found" });
    if (action === "revoke") {
      await db.batch([
        db.prepare("UPDATE staging_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL").bind(Math.floor(Date.now()/1000), userId),
        db.prepare(`INSERT INTO staging_team_audit(actor_id,target_id,action,details,created_at) VALUES(?,?,?,?,?)`)
          .bind(owner.id, userId, "sessions_revoked", "{}", now),
      ]);
      return jsonResponse(request, 200, { message: "Sessions revoked" });
    }
    if (action === "reset-password") {
      const password = typeof data.password === "string" ? data.password : "";
      if (password.length < 8 || password.length > 128) throw new TypeError("Use an 8-128 character temporary password");
      const passwordHash = await makeStagingPassword(password);
      await db.batch([
        db.prepare("UPDATE staging_credentials SET password_hash=?,updated_at=? WHERE user_id=?").bind(passwordHash, now, userId),
        db.prepare("UPDATE staging_employees SET must_change_password=1,updated_at=? WHERE user_id=?").bind(now, userId),
        db.prepare("UPDATE staging_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL").bind(Math.floor(Date.now()/1000), userId),
        db.prepare(`INSERT INTO staging_team_audit(actor_id,target_id,action,details,created_at) VALUES(?,?,?,?,?)`)
          .bind(owner.id, userId, "password_reset", "{}", now),
      ]);
      return jsonResponse(request, 200, { message: "Temporary password set; sessions revoked" });
    }
    const fullname = typeof data.fullname === "string" ? data.fullname.trim() : "";
    const role = typeof data.staff_role === "string" && TEAM_ROLES[data.staff_role] ? data.staff_role : "";
    if (fullname.length < 2 || fullname.length > 100 || !role) throw new TypeError("Invalid employee details");
    const supplied = Array.isArray(data.permissions) ? data.permissions.filter((p): p is string => typeof p === "string" && Object.hasOwn(TEAM_PERMISSIONS, p)) : [];
    const permissions = role === "custom" ? [...new Set(supplied)] : TEAM_ROLES[role];
    const title = typeof data.title === "string" ? data.title.trim().slice(0, 100) : "";
    const department = typeof data.department === "string" ? data.department.trim().slice(0, 80) : "";
    const phone = typeof data.phone === "string" ? data.phone.trim() : "";
    if (phone && !/^\+?[0-9]{7,15}$/.test(phone)) throw new TypeError("Invalid phone number");
    if (typeof data.active !== "boolean") throw new TypeError("Invalid account status");
    await db.batch([
      db.prepare("UPDATE staging_users SET fullname=? WHERE id=?").bind(fullname, userId),
      db.prepare(`UPDATE staging_employees SET staff_role=?,permissions=?,title=?,department=?,phone=?,active=?,updated_at=? WHERE user_id=?`)
        .bind(role, JSON.stringify(permissions), title, department, phone, data.active ? 1 : 0, now, userId),
      db.prepare("UPDATE staging_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL").bind(Math.floor(Date.now()/1000), userId),
      db.prepare(`INSERT INTO staging_team_audit(actor_id,target_id,action,details,created_at) VALUES(?,?,?,?,?)`)
        .bind(owner.id, userId, "permissions_updated", JSON.stringify({ staff_role: role, permissions, active: data.active }), now),
    ]);
    return jsonResponse(request, 200, { message: "Staff settings updated; previous sessions revoked" });
  }
  return jsonResponse(request, 404, { error: "Team endpoint not found" });
}

async function stagingAdminMfa(request: Request, db: D1Database, mfaKey?: string): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "admin" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Admin account required" });
  }
  const data = await readJson(request);
  const password = typeof data.password === "string" ? data.password : "";
  const credential = await db.prepare(`SELECT password_hash
    FROM staging_credentials WHERE user_id=?`)
    .bind(user.id)
    .first<{ password_hash: string }>();
  if (
    !credential ||
    !password ||
    !(await verifyStagingPassword(password, credential.password_hash))
  ) {
    return jsonResponse(request, 403, { error: "Current password required" });
  }
  const limit = await stagingAuthAllowed(
    db,
    user.email,
    (request.headers.get("CF-Connecting-IP") ?? "unknown").slice(0, 128),
    Math.floor(Date.now() / 1000),
  );
  if (!limit.allowed) {
    const response = jsonResponse(request, 429, { error: "Too many MFA attempts" });
    response.headers.set("Retry-After", "900");
    return response;
  }

  const action = new URL(request.url).pathname.slice("/api/admin-mfa/".length);
  const factor = await db.prepare(`SELECT secret,enabled,last_step
    FROM staging_admin_mfa WHERE user_id=?`)
    .bind(user.id)
    .first<{ secret: string; enabled: number; last_step: number }>();
  if (action === "setup") {
    if (factor?.enabled === 1) {
      return jsonResponse(request, 409, { error: "MFA already enabled" });
    }
    const secret = encodeBase32(crypto.getRandomValues(new Uint8Array(20)));
    const storedSecret = await encryptMfaSecret(secret, mfaKey);
    await db.prepare(`INSERT INTO staging_admin_mfa(user_id,secret,enabled,last_step,created_at)
      VALUES(?,?,0,-1,?)
      ON CONFLICT(user_id) DO UPDATE SET secret=excluded.secret,last_step=-1,created_at=excluded.created_at`)
      .bind(user.id, storedSecret, new Date().toISOString())
      .run();
    return jsonResponse(request, 200, {
      secret,
      uri: `otpauth://totp/${encodeURIComponent(`BongoraBD:${user.email}`)}?secret=${secret}&issuer=BongoraBD&algorithm=SHA1&digits=6&period=30`,
    });
  }
  if (!factor) return jsonResponse(request, 409, { error: "Set up MFA first" });
  if (action === "enable") {
    if (factor.enabled === 1) {
      return jsonResponse(request, 409, { error: "MFA already enabled" });
    }
    if (!(await verifyStagingAdminCode(db, user.id, data.code, true, mfaKey))) {
      return jsonResponse(request, 403, { error: "Invalid or reused authenticator code" });
    }
    const recoveryCodes = Array.from({ length: 8 }, () => {
      const bytes = crypto.getRandomValues(new Uint8Array(8));
      return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    });
    await db.batch([
      db.prepare("DELETE FROM staging_admin_recovery WHERE user_id=?").bind(user.id),
      ...await Promise.all(recoveryCodes.map(async (code) =>
        db.prepare(`INSERT INTO staging_admin_recovery(user_id,code_hash)
          VALUES(?,?)`)
          .bind(user.id, await sha256Hex(code)),
      )),
      db.prepare("UPDATE staging_admin_mfa SET enabled=1 WHERE user_id=? AND enabled=0")
        .bind(user.id),
      db.prepare(`UPDATE staging_sessions SET revoked_at=?
        WHERE user_id=? AND revoked_at IS NULL`)
        .bind(Math.floor(Date.now() / 1000), user.id),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        VALUES(?,'admin_mfa_enabled','admin',?,?)`)
        .bind(user.id, user.id, new Date().toISOString()),
    ]);
    return jsonResponse(request, 200, {
      recovery_codes: recoveryCodes,
      message: "MFA enabled. All existing sessions revoked. Save recovery codes privately, then sign in again.",
    });
  }
  if (action === "disable") {
    if (
      factor.enabled !== 1 ||
      !(await verifyStagingAdminCode(db, user.id, data.code, false, mfaKey))
    ) {
      return jsonResponse(request, 403, { error: "Authenticator or recovery code required" });
    }
    await db.batch([
      db.prepare("DELETE FROM staging_admin_recovery WHERE user_id=?").bind(user.id),
      db.prepare("DELETE FROM staging_admin_mfa WHERE user_id=?").bind(user.id),
      db.prepare(`UPDATE staging_sessions SET revoked_at=?
        WHERE user_id=? AND revoked_at IS NULL`)
        .bind(Math.floor(Date.now() / 1000), user.id),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        VALUES(?,'admin_mfa_disabled','admin',?,?)`)
        .bind(user.id, user.id, new Date().toISOString()),
    ]);
    return jsonResponse(request, 200, { message: "MFA disabled; sign in again." });
  }
  return jsonResponse(request, 404, { error: "MFA action not found" });
}

async function stagingAdminRequired(
  request: Request,
  db: D1Database,
  employeePermission?: string,
): Promise<StagingUser | Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.active !== 1) {
    return jsonResponse(request, 403, { error: "Account unavailable" });
  }
  if (user.role === "employee" && employeePermission) {
    const employee = await db.prepare(`SELECT active,must_change_password,permissions
      FROM staging_employees WHERE user_id=?`)
      .bind(user.id)
      .first<{ active: number; must_change_password: number; permissions: string }>();
    if (!employee || employee.active !== 1) {
      return jsonResponse(request, 403, { error: "Staff account inactive" });
    }
    if (employee.must_change_password === 1) {
      return jsonResponse(request, 403, {
        error: "Change your temporary password before accessing staff tools",
        password_change_required: true,
      });
    }
    let permissions: string[] = [];
    try { permissions = JSON.parse(employee.permissions || "[]"); } catch { permissions = []; }
    if (!permissions.includes(employeePermission)) {
      return jsonResponse(request, 403, { error: "This staff account does not have permission for this operation" });
    }
    return user;
  }
  if (user.role !== "admin") {
    return jsonResponse(request, 403, { error: "Admin account required" });
  }
  const factor = await db.prepare(`SELECT enabled FROM staging_admin_mfa
    WHERE user_id=?`)
    .bind(user.id)
    .first<{ enabled: number }>();
  if (!factor || factor.enabled !== 1) {
    return jsonResponse(request, 403, {
      error: "Enable MFA before using admin tools",
      mfa_enrollment_required: true,
    });
  }
  return user;
}

async function stagingSellerRequired(
  request: Request,
  db: D1Database,
): Promise<(StagingUser & { store_id: number; store_name: string }) | Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "seller" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Approved seller account required" });
  }
  const store = await db.prepare(`SELECT id,name FROM catalog_stores
    WHERE owner_user_id=? AND active=1`)
    .bind(user.id)
    .first<{ id: number; name: string }>();
  if (!store) return jsonResponse(request, 403, { error: "Active seller store required" });
  return { ...user, store_id: store.id, store_name: store.name };
}

async function stagingSellerProducts(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const seller = await stagingSellerRequired(request, db);
  if (seller instanceof Response) return seller;
  const products = await db.prepare(`SELECT p.id,p.product_code,p.name,p.category,
    p.short_description,p.description,p.price_paisa,p.stock,p.status,p.created_at,
    p.image_name,p.brand,p.reviewed_at,p.rejection_reason,s.seller_code
    FROM catalog_products p JOIN catalog_stores s ON s.id=p.store_id
    WHERE p.store_id=? ORDER BY p.id DESC LIMIT 1000`)
    .bind(seller.store_id)
    .all<{
      id: number;
      product_code: string | null;
      name: string;
      category: string;
      short_description: string;
      description: string;
      price_paisa: number;
      stock: number;
      status: string;
      created_at: string;
      image_name: string | null;
      brand: string;
      reviewed_at: string | null;
      rejection_reason: string | null;
      seller_code: string | null;
    }>();
  return jsonResponse(request, 200, { products: products.results });
}

async function stagingSellerProductInput(
  data: Record<string, unknown>,
  db: D1Database,
): Promise<{
  name: string;
  category: string;
  description: string;
  shortDescription: string;
  brand: string;
  pricePaisa: number;
  stock: number;
}> {
  const name = typeof data.name === "string" ? data.name.trim() : "";
  const description = typeof data.description === "string" ? data.description.trim() : "";
  const shortDescription = typeof data.short_description === "string"
    ? data.short_description.trim()
    : "";
  const brand = typeof data.brand === "string" ? data.brand.trim() : "";
  const categoryName = typeof data.category === "string" ? data.category.trim() : "";
  const price = data.price_paisa;
  const stock = data.stock;
  if (name.length < 3 || name.length > 120) {
    throw new TypeError("Product name must be between 3 and 120 characters");
  }
  if (description.length < 10 || description.length > 1000) {
    throw new TypeError("Description must be between 10 and 1000 characters");
  }
  if (shortDescription.length > 200 || brand.length > 100) {
    throw new TypeError("Short description or brand is too long");
  }
  if (!Number.isSafeInteger(price) || Number(price) <= 0 || Number(price) > 10_000_000_000) {
    throw new TypeError("Enter a valid product price in paisa");
  }
  if (!Number.isSafeInteger(stock) || Number(stock) < 0 || Number(stock) > 1_000_000) {
    throw new TypeError("Enter a valid stock quantity");
  }
  if (categoryName.length < 2 || categoryName.length > 80) {
    throw new TypeError("Choose a visible product category");
  }
  const category = (await listCategories(db)).find(
    (visibleCategory) =>
      visibleCategory.name.toLocaleLowerCase() === categoryName.toLocaleLowerCase(),
  );
  if (!category) throw new TypeError("Choose a visible product category");
  return {
    name,
    category: category.name,
    description,
    shortDescription,
    brand,
    pricePaisa: Number(price),
    stock: Number(stock),
  };
}

async function stagingSellerProductCreate(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const seller = await stagingSellerRequired(request, db);
  if (seller instanceof Response) return seller;
  const input = await stagingSellerProductInput(await readJson(request), db);
  const productCode = `BG-${seller.store_id}-P${crypto.randomUUID().replace(/-/g, "").toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const results = await db.batch([
    db.prepare(`INSERT INTO catalog_products
      (product_code,store_id,name,category,description,price_paisa,stock,status,
       created_at,image_name,short_description,brand)
      VALUES(?,?,?,?,?,?,?,'pending',?,NULL,?,?)`)
      .bind(
        productCode,
        seller.store_id,
        input.name,
        input.category,
        input.description,
        input.pricePaisa,
        input.stock,
        createdAt,
        input.shortDescription,
        input.brand,
      ),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'seller_product_submitted','product',id,?
      FROM catalog_products WHERE product_code=? AND store_id=? AND changes()=1`)
      .bind(seller.id, createdAt, productCode, seller.store_id),
  ]);
  if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1) {
    throw new Error("Product submission could not be recorded atomically");
  }
  return jsonResponse(request, 201, {
    product_id: results[0].meta.last_row_id,
    product_code: productCode,
    status: "pending",
    message: "Product submitted for admin review.",
  });
}

async function stagingSellerProductUpdate(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const seller = await stagingSellerRequired(request, db);
  if (seller instanceof Response) return seller;
  const data = await readJson(request);
  const productId = Number(data.product_id);
  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw new TypeError("Invalid product ID");
  }
  const product = await db.prepare(`SELECT id,name,slug FROM catalog_products
    WHERE id=? AND store_id=?`)
    .bind(productId, seller.store_id)
    .first<{ id: number; name: string; slug: string | null }>();
  if (!product) return jsonResponse(request, 404, { error: "Product not found" });
  const input = await stagingSellerProductInput(data, db);
  const variants = await db.prepare(`SELECT COUNT(*) AS count,
    COALESCE(SUM(stock),0) AS stock FROM catalog_variants
    WHERE product_id=? AND active=1`)
    .bind(productId)
    .first<{ count: number; stock: number }>();
  const reviewedAt = new Date().toISOString();
  const oldSlug = product.slug || productSlug(product.name);
  const newSlug = productSlug(input.name);
  const results = await db.batch([
    db.prepare(`INSERT OR IGNORE INTO catalog_slug_history(product_id,slug)
      SELECT id,COALESCE(NULLIF(slug,''),?) FROM catalog_products
      WHERE id=? AND store_id=? AND COALESCE(NULLIF(slug,''),?)<>?`)
      .bind(oldSlug, productId, seller.store_id, oldSlug, newSlug),
    db.prepare(`UPDATE catalog_products SET name=?,category=?,description=?,
      short_description=?,price_paisa=?,stock=?,brand=?,slug=?,status='pending',
      reviewed_at=NULL,rejection_reason=NULL
      WHERE id=? AND store_id=?`)
      .bind(
        input.name,
        input.category,
        input.description,
        input.shortDescription,
        input.pricePaisa,
        (variants?.count ?? 0) > 0 ? variants?.stock ?? 0 : input.stock,
        input.brand,
        newSlug,
        productId,
        seller.store_id,
      ),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'seller_product_edited','product',?,? WHERE changes()=1`)
      .bind(seller.id, productId, reviewedAt),
  ]);
  if (results[1].meta.changes !== 1 || results[2].meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "Product changed; refresh and try again" });
  }
  return jsonResponse(request, 200, {
    message: "Product updated. Admin approval required again.",
  });
}

async function stagingSellerProductDelete(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const seller = await stagingSellerRequired(request, db);
  if (seller instanceof Response) return seller;
  const data = await readJson(request);
  const productId = Number(data.product_id);
  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw new TypeError("Invalid product ID");
  }
  const removedAt = new Date().toISOString();
  const results = await db.batch([
    db.prepare(`UPDATE catalog_products SET status='rejected',reviewed_at=?
      WHERE id=? AND store_id=? AND status!='rejected'`)
      .bind(removedAt, productId, seller.store_id),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'seller_product_removed','product',?,? WHERE changes()=1`)
      .bind(seller.id, productId, removedAt),
  ]);
  if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1) {
    const ownedProduct = await db.prepare(`SELECT id FROM catalog_products
      WHERE id=? AND store_id=?`)
      .bind(productId, seller.store_id)
      .first<{ id: number }>();
    return ownedProduct
      ? jsonResponse(request, 409, { error: "Product is already removed" })
      : jsonResponse(request, 404, { error: "Product not found" });
  }
  return jsonResponse(request, 200, {
    message: "Product removed from public listing; its record is retained.",
  });
}

async function stagingSellerProductOptions(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const seller = await stagingSellerRequired(request, db);
  if (seller instanceof Response) return seller;
  const idValues = new URL(request.url).searchParams.getAll("id");
  const productId = idValues.length === 1 ? boundedIdentifier(idValues[0]) : null;
  if (!productId) throw new TypeError("Invalid product ID");
  const product = await db.prepare(`SELECT id,product_code,name,category,
    description,short_description,price_paisa,stock,status,created_at,image_name,
    brand,reviewed_at,rejection_reason
    FROM catalog_products WHERE id=? AND store_id=?`)
    .bind(productId, seller.store_id)
    .first();
  if (!product) return jsonResponse(request, 404, { error: "Product not found" });
  const [images, variants] = await Promise.all([
    db.prepare(`SELECT id,image_name,position,is_primary,alt
      FROM catalog_images WHERE product_id=?
      ORDER BY is_primary DESC,position,id`)
      .bind(productId)
      .all(),
    db.prepare(`SELECT id,sku,size,color,model,price_paisa,stock
      FROM catalog_variants WHERE product_id=? AND active=1 ORDER BY id`)
      .bind(productId)
      .all(),
  ]);
  return jsonResponse(request, 200, {
    product,
    images: images.results,
    variants: variants.results,
  });
}

async function stagingSellerProductVariants(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const seller = await stagingSellerRequired(request, db);
  if (seller instanceof Response) return seller;
  const data = await readJson(request);
  const productId = Number(data.product_id);
  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw new TypeError("Invalid product ID");
  }
  const product = await db.prepare(`SELECT id FROM catalog_products
    WHERE id=? AND store_id=?`)
    .bind(productId, seller.store_id)
    .first<{ id: number }>();
  if (!product) return jsonResponse(request, 404, { error: "Product not found" });

  if (data.action === "delete") {
    const variantId = Number(data.variant_id);
    if (!Number.isSafeInteger(variantId) || variantId <= 0) {
      throw new TypeError("Invalid variant ID");
    }
    const updatedAt = new Date().toISOString();
    const results = await db.batch([
      db.prepare(`UPDATE catalog_variants SET active=0,stock=0
        WHERE id=? AND product_id=? AND active=1`)
        .bind(variantId, productId),
      db.prepare(`UPDATE catalog_products SET
        stock=(SELECT COALESCE(SUM(stock),0) FROM catalog_variants
          WHERE product_id=? AND active=1),
        status='pending',reviewed_at=NULL,rejection_reason=NULL
        WHERE id=? AND store_id=? AND changes()=1`)
        .bind(productId, productId, seller.store_id),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'seller_product_variant_removed','product',?,? WHERE changes()=1`)
        .bind(seller.id, productId, updatedAt),
    ]);
    if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1 ||
        results[2].meta.changes !== 1) {
      return jsonResponse(request, 404, { error: "Active variant not found" });
    }
    return jsonResponse(request, 200, {
      message: "Variant removed; order history retained and admin review required.",
    });
  }

  const rawVariants = data.variants;
  if (!Array.isArray(rawVariants) || rawVariants.length < 1 || rawVariants.length > 30) {
    throw new TypeError("Provide between 1 and 30 variants");
  }
  const variants: Array<{
    sku: string;
    size: string;
    color: string;
    model: string;
    price_paisa: number;
    stock: number;
  }> = [];
  const skus = new Set<string>();
  for (const rawVariant of rawVariants) {
    if (!rawVariant || typeof rawVariant !== "object" || Array.isArray(rawVariant)) {
      throw new TypeError("Invalid variant");
    }
    const variant = rawVariant as Record<string, unknown>;
    const sku = typeof variant.sku === "string" ? variant.sku.trim().toUpperCase() : "";
    const size = typeof variant.size === "string" ? variant.size.trim() : "";
    const color = typeof variant.color === "string" ? variant.color.trim() : "";
    const model = typeof variant.model === "string" ? variant.model.trim() : "";
    const price = variant.price_paisa;
    const stock = variant.stock;
    if (
      sku.length < 1 || sku.length > 40 || skus.has(sku) ||
      size.length > 60 || color.length > 60 || model.length > 60 ||
      (!size && !color && !model) ||
      !Number.isSafeInteger(price) || Number(price) < 1 || Number(price) > 10_000_000_000 ||
      !Number.isSafeInteger(stock) || Number(stock) < 0 || Number(stock) > 1_000_000
    ) {
      throw new TypeError("Invalid variant or duplicate SKU");
    }
    skus.add(sku);
    variants.push({
      sku,
      size,
      color,
      model,
      price_paisa: Number(price),
      stock: Number(stock),
    });
  }

  const now = new Date().toISOString();
  const statements = variants.map((variant) => db.prepare(`INSERT INTO catalog_variants
    (product_id,sku,size,color,model,price_paisa,stock,active)
    VALUES(?,?,?,?,?,?,?,1)
    ON CONFLICT(product_id,sku) DO UPDATE SET size=excluded.size,
      color=excluded.color,model=excluded.model,price_paisa=excluded.price_paisa,
      stock=excluded.stock,active=1`)
    .bind(
      productId,
      variant.sku,
      variant.size,
      variant.color,
      variant.model,
      variant.price_paisa,
      variant.stock,
    ));
  const placeholders = variants.map(() => "?").join(",");
  statements.push(
    db.prepare(`UPDATE catalog_variants SET active=0,stock=0
      WHERE product_id=? AND sku NOT IN (${placeholders})`)
      .bind(productId, ...variants.map((variant) => variant.sku)),
    db.prepare(`UPDATE catalog_products SET
      stock=(SELECT COALESCE(SUM(stock),0) FROM catalog_variants
        WHERE product_id=? AND active=1),
      status='pending',reviewed_at=NULL,rejection_reason=NULL
      WHERE id=? AND store_id=?`)
      .bind(productId, productId, seller.store_id),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'seller_product_variants_updated','product',?,? WHERE changes()=1`)
      .bind(seller.id, productId, now),
  );
  const results = await db.batch(statements);
  if (results[results.length - 2].meta.changes !== 1 ||
      results[results.length - 1].meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "Product changed; refresh and try again" });
  }
  return jsonResponse(request, 200, {
    message: "Variants saved; admin review required.",
  });
}

async function stagingAdminProducts(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db, "products_read");
  if (admin instanceof Response) return admin;
  const products = await db.prepare(`SELECT p.id,p.product_code,p.name,p.category,
    p.short_description,p.description,p.price_paisa,p.stock,p.status,p.created_at,
    p.reviewed_at,p.rejection_reason,p.brand,s.name AS store_name,s.seller_code
    FROM catalog_products p JOIN catalog_stores s ON s.id=p.store_id
    ORDER BY p.id DESC LIMIT 100`)
    .all<{
      id: number;
      product_code: string | null;
      name: string;
      category: string;
      short_description: string;
      description: string;
      price_paisa: number;
      stock: number;
      status: string;
      created_at: string;
      reviewed_at: string | null;
      rejection_reason: string | null;
      brand: string;
      store_name: string;
      seller_code: string | null;
    }>();
  return jsonResponse(request, 200, { products: products.results });
}

async function stagingAdminProductReview(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db, "products_manage");
  if (admin instanceof Response) return admin;
  const data = await readJson(request);
  const productId = Number(data.product_id);
  const decision = data.decision;
  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw new TypeError("Invalid product ID");
  }
  if (decision !== "approved" && decision !== "rejected") {
    throw new TypeError("Choose approved or rejected");
  }
  const reason = typeof data.reason === "string" ? data.reason.trim() : "";
  if (decision === "rejected" && (reason.length < 5 || reason.length > 500)) {
    throw new TypeError("Enter a rejection reason between 5 and 500 characters");
  }
  const reviewedAt = new Date().toISOString();
  const results = await db.batch([
    db.prepare(`UPDATE catalog_products SET status=?,reviewed_at=?,rejection_reason=?
      WHERE id=? AND status='pending'`)
      .bind(decision, reviewedAt, decision === "rejected" ? reason : null, productId),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'product_' || ?,'product',?,? WHERE changes()=1`)
      .bind(admin.id, decision, productId, reviewedAt),
  ]);
  if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "Product is no longer awaiting review" });
  }
  return jsonResponse(request, 200, { message: `Product ${decision}` });
}

async function stagingAdminCategories(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db, "products_read");
  if (admin instanceof Response) return admin;
  const categories = await db.prepare(`SELECT id,name,description,icon,position,
    visible,parent_id,image_name FROM catalog_categories
    ORDER BY COALESCE(parent_id,id),position,name`)
    .all();
  return jsonResponse(request, 200, { categories: categories.results });
}

async function stagingAdminCategorySave(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db, "products_manage");
  if (admin instanceof Response) return admin;
  const data = await readJson(request);
  if (data.image_base64 !== undefined) {
    throw new TypeError("Category image upload is unavailable without a media storage provider");
  }
  const id = data.id === undefined ? 0 : Number(data.id);
  const name = typeof data.name === "string" ? data.name.trim() : "";
  const description = typeof data.description === "string" ? data.description.trim() : "";
  const icon = typeof data.icon === "string" ? data.icon.trim() : "";
  const position = data.position === undefined ? 100 : Number(data.position);
  const visible = data.visible === undefined ? 1 : Number(data.visible);
  const rawParentId = data.parent_id === undefined || data.parent_id === null
    ? 0
    : Number(data.parent_id);
  if (
    !Number.isSafeInteger(id) || id < 0 ||
    name.length < 2 || name.length > 80 ||
    description.length > 250 ||
    Array.from(icon).length > 8 ||
    !Number.isSafeInteger(position) || position < 0 || position > 9999 ||
    !Number.isSafeInteger(visible) || (visible !== 0 && visible !== 1) ||
    !Number.isSafeInteger(rawParentId) || rawParentId < 0 ||
    rawParentId === id && id !== 0
  ) {
    throw new TypeError("Invalid category details");
  }
  const parentId = rawParentId || null;
  if (parentId !== null) {
    const parent = await db.prepare(`SELECT id,parent_id,visible
      FROM catalog_categories WHERE id=?`)
      .bind(parentId)
      .first<{ id: number; parent_id: number | null; visible: number }>();
    if (!parent || parent.parent_id !== null || parent.visible !== 1) {
      throw new TypeError("Choose a visible top-level parent category");
    }
  }

  const now = new Date().toISOString();
  try {
    if (id === 0) {
      const results = await db.batch([
        db.prepare(`INSERT INTO catalog_categories
          (name,description,icon,position,visible,parent_id)
          VALUES(?,?,?,?,?,?)`)
          .bind(name, description, icon || "◈", position, visible, parentId),
        db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
          VALUES(?,'catalog_category_created','category',last_insert_rowid(),?)`)
          .bind(admin.id, now),
      ]);
      if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1) {
        throw new Error("Category creation could not be recorded atomically");
      }
      return jsonResponse(request, 200, {
        category_id: results[0].meta.last_row_id,
        message: "Category created",
      });
    }
    const existing = await db.prepare("SELECT name FROM catalog_categories WHERE id=?")
      .bind(id)
      .first<{ name: string }>();
    if (!existing) return jsonResponse(request, 404, { error: "Category not found" });
    if (existing.name.toLocaleLowerCase() !== name.toLocaleLowerCase()) {
      const hasProducts = await db.prepare(`SELECT 1 FROM catalog_products
        WHERE category=? COLLATE NOCASE LIMIT 1`)
        .bind(existing.name)
        .first();
      if (hasProducts) {
        return jsonResponse(request, 409, {
          error: "Category has products. Keep its name; change visibility instead.",
        });
      }
    }
    const results = await db.batch([
      db.prepare(`UPDATE catalog_categories SET name=?,description=?,icon=?,
        position=?,visible=?,parent_id=? WHERE id=?`)
        .bind(name, description, icon || "◈", position, visible, parentId, id),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'catalog_category_updated','category',?,? WHERE changes()=1`)
        .bind(admin.id, id, now),
    ]);
    if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1) {
      return jsonResponse(request, 404, { error: "Category not found" });
    }
    return jsonResponse(request, 200, { category_id: id, message: "Category updated" });
  } catch (error) {
    if (error instanceof Error && /UNIQUE constraint failed: catalog_categories\.name/.test(error.message)) {
      return jsonResponse(request, 409, { error: "A category already uses that name" });
    }
    throw error;
  }
}

async function stagingAdminCategoryDelete(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db, "products_manage");
  if (admin instanceof Response) return admin;
  const data = await readJson(request);
  const id = Number(data.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new TypeError("Invalid category ID");
  const now = new Date().toISOString();
  const results = await db.batch([
    db.prepare(`DELETE FROM catalog_categories
      WHERE id=?
        AND NOT EXISTS(SELECT 1 FROM catalog_products WHERE category=catalog_categories.name)
        AND NOT EXISTS(SELECT 1 FROM catalog_categories child WHERE child.parent_id=catalog_categories.id)`)
      .bind(id),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'catalog_category_deleted','category',?,? WHERE changes()=1`)
      .bind(admin.id, id, now),
  ]);
  if (results[0].meta.changes !== 1) {
    const existing = await db.prepare("SELECT id FROM catalog_categories WHERE id=?")
      .bind(id)
      .first<{ id: number }>();
    return existing
      ? jsonResponse(request, 409, { error: "Category still has products or child categories" })
      : jsonResponse(request, 404, { error: "Category not found" });
  }
  if (results[1].meta.changes !== 1) throw new Error("Category deletion could not be audited");
  return jsonResponse(request, 200, { message: "Category deleted" });
}

const STAGING_WEBSITE_SETTING_DEFAULTS: Readonly<Record<string, string>> = {
  hero_title: "নতুন কিছু খুঁজুন, নিজের মানুষদের কাছ থেকে।",
  hero_description: "দেশের সৃজনশীল উদ্যোক্তাদের পণ্য, গল্প আর স্বপ্ন—সব এক জায়গায়।",
  announcement: "বাংলাদেশের উদ্যোক্তাদের জন্য নতুন বাজার",
  featured_title: "নতুন এসেছে",
  homepage_meta_title: "BongoraBD — বাংলাদেশের অনলাইন মার্কেটপ্লেস",
  homepage_meta_description: "BongoraBD-তে পণ্য ও উদ্যোক্তাদের দোকান খুঁজুন।",
  show_featured: "1",
  show_categories: "1",
  featured_product_ids: "",
  hidden_categories: "",
  category_order: "",
  category_section_title: "আপনার পছন্দের ক্যাটাগরি",
  hero_button_text: "পণ্য দেখুন ↗",
  shipping_dhaka_paisa: "6000",
  shipping_outside_paisa: "12000",
};

async function stagingWebsiteSettings(
  db: D1Database,
): Promise<Record<string, string>> {
  const rows = await db.prepare(`SELECT setting_key,setting_value
    FROM staging_website_settings`).all<{ setting_key: string; setting_value: string }>();
  const settings = { ...STAGING_WEBSITE_SETTING_DEFAULTS };
  for (const row of rows.results) {
    if (Object.prototype.hasOwnProperty.call(settings, row.setting_key)) {
      settings[row.setting_key] = row.setting_value;
    }
  }
  return settings;
}

async function stagingAdminWebsiteSettings(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db);
  if (admin instanceof Response) return admin;
  if (request.method === "GET" || request.method === "HEAD") {
    return jsonResponse(request, 200, { settings: await stagingWebsiteSettings(db) });
  }
  const data = await readJson(request);
  const updates: Array<[string, string]> = [];
  for (const [key, rawValue] of Object.entries(data)) {
    if (!Object.prototype.hasOwnProperty.call(STAGING_WEBSITE_SETTING_DEFAULTS, key) ||
      typeof rawValue !== "string") {
      throw new TypeError("Invalid website setting");
    }
    const value = rawValue.trim();
    if (key.startsWith("show_")) {
      if (value !== "0" && value !== "1") throw new TypeError("Invalid visibility setting");
    } else if (value.length > (key === "hero_description" ? 500 : 250)) {
      throw new TypeError("Website setting text is too long");
    }
    if (key === "shipping_dhaka_paisa" || key === "shipping_outside_paisa") {
      if (!/^\d+$/.test(value) || Number(value) > 500000) {
        throw new TypeError("Shipping fee must be 0–500000 paisa");
      }
    }
    if (key === "category_order" || key === "hidden_categories") {
      const names = value.split(",").map((name) => name.trim()).filter(Boolean);
      const normalized = names.map((name) => name.toLocaleLowerCase());
      if (names.length > 100 || new Set(normalized).size !== normalized.length) {
        throw new TypeError("Invalid category list");
      }
    }
    if (key === "featured_product_ids") {
      const ids = value.split(",").map((id) => id.trim()).filter(Boolean);
      if (ids.some((id) => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) ||
        ids.length > 12 || new Set(ids).size !== ids.length) {
        throw new TypeError("Use up to 12 unique numeric product IDs");
      }
      if (ids.length) {
        const placeholders = ids.map(() => "?").join(",");
        const valid = await db.prepare(`SELECT COUNT(*) AS count FROM catalog_products
          WHERE status='approved' AND id IN (${placeholders})`)
          .bind(...ids.map(Number))
          .first<{ count: number }>();
        if (valid?.count !== ids.length) {
          throw new TypeError("Only approved product IDs are allowed");
        }
      }
    }
    updates.push([key, value]);
  }
  if (!updates.length) throw new TypeError("No website settings were provided");
  const now = new Date().toISOString();
  const statements = updates.map(([key, value]) =>
    db.prepare(`INSERT INTO staging_website_settings(setting_key,setting_value,updated_at)
      VALUES(?,?,?) ON CONFLICT(setting_key) DO UPDATE SET
      setting_value=excluded.setting_value,updated_at=excluded.updated_at`)
      .bind(key, value, now));
  statements.push(
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      VALUES(?,'website_settings_updated','website',0,?)`).bind(admin.id, now),
  );
  await db.batch(statements);
  return jsonResponse(request, 200, {
    message: "Website settings saved",
    settings: await stagingWebsiteSettings(db),
  });
}

async function stagingAdminBanners(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db);
  if (admin instanceof Response) return admin;
  if (request.method === "GET" || request.method === "HEAD") {
    const banners = await db.prepare(`SELECT id,title,description,image_name,
      button_label,button_url,position,visible,created_at,updated_at
      FROM catalog_banners ORDER BY position,id`).all();
    return jsonResponse(request, 200, { banners: banners.results });
  }
  const data = await readJson(request);
  if (data.image_base64 !== undefined) {
    throw new TypeError("Banner image upload is unavailable without a media storage provider");
  }
  const id = data.id === undefined ? 0 : Number(data.id);
  const position = data.position === undefined ? 100 : Number(data.position);
  const visible = data.visible === undefined ? 1 : Number(data.visible);
  const title = typeof data.title === "string" ? data.title.trim() : "";
  const description = typeof data.description === "string" ? data.description.trim() : "";
  const buttonLabel = typeof data.button_label === "string" ? data.button_label.trim() : "";
  const buttonUrl = typeof data.button_url === "string" ? data.button_url.trim() : "";
  if (!Number.isSafeInteger(id) || id < 0 ||
    title.length < 2 || title.length > 120 ||
    description.length > 500 ||
    buttonLabel.length < 1 || buttonLabel.length > 40 ||
    !Number.isSafeInteger(position) || position < 0 || position > 9999 ||
    (visible !== 0 && visible !== 1) ||
    !/^\/[a-zA-Z0-9_/?=&%#.-]{0,180}$/.test(buttonUrl) || buttonUrl.startsWith("//")) {
    throw new TypeError("Invalid banner data");
  }
  if (id > 0) {
    const existing = await db.prepare("SELECT id FROM catalog_banners WHERE id=?")
      .bind(id).first<{ id: number }>();
    if (!existing) return jsonResponse(request, 404, { error: "Banner not found" });
  }
  if (visible === 1) {
    const count = await db.prepare(`SELECT COUNT(*) AS count FROM catalog_banners
      WHERE visible=1 AND id!=?`).bind(id).first<{ count: number }>();
    if ((count?.count ?? 0) >= 8) {
      return jsonResponse(request, 409, { error: "Maximum 8 visible banners" });
    }
  }
  const now = new Date().toISOString();
  const write = id
    ? db.prepare(`UPDATE catalog_banners SET title=?,description=?,button_label=?,
        button_url=?,position=?,visible=?,updated_at=? WHERE id=?`)
      .bind(title, description, buttonLabel, buttonUrl, position, visible, now, id)
    : db.prepare(`INSERT INTO catalog_banners
        (title,description,button_label,button_url,position,visible,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?)`)
      .bind(title, description, buttonLabel, buttonUrl, position, visible, now, now);
  const audit = id
    ? db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'homepage_banner_updated','banner',?,? WHERE changes()=1`)
      .bind(admin.id, id, now)
    : db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'homepage_banner_created','banner',last_insert_rowid(),? WHERE changes()=1`)
      .bind(admin.id, now);
  const results = await db.batch([write, audit]);
  if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1) {
    throw new Error("Banner change could not be audited");
  }
  return jsonResponse(request, 200, {
    banner_id: id || results[0].meta.last_row_id,
    message: id ? "Banner updated" : "Banner created",
  });
}

async function stagingAdminBannerDelete(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const admin = await stagingAdminRequired(request, db);
  if (admin instanceof Response) return admin;
  const data = await readJson(request);
  const id = Number(data.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new TypeError("Invalid banner ID");
  const now = new Date().toISOString();
  const results = await db.batch([
    db.prepare("DELETE FROM catalog_banners WHERE id=?").bind(id),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'homepage_banner_deleted','banner',?,? WHERE changes()=1`)
      .bind(admin.id, id, now),
  ]);
  if (results[0].meta.changes !== 1) {
    return jsonResponse(request, 404, { error: "Banner not found" });
  }
  if (results[1].meta.changes !== 1) throw new Error("Banner deletion could not be audited");
  return jsonResponse(request, 200, { message: "Banner deleted" });
}

function stagingIdentityText(value: unknown, minimum: number, maximum: number): string {
  if (typeof value !== "string") throw new TypeError("Store details must be plain text");
  const text = value.trim();
  const length = Array.from(text).length;
  if (length < minimum || length > maximum || text.includes("<") || text.includes(">")) {
    throw new TypeError(`Use plain text, ${minimum}-${maximum} characters`);
  }
  return text;
}

function isStoreIdentity(value: unknown): value is { name: string; category: string; about: string } {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const identity = value as Record<string, unknown>;
  return typeof identity.name === "string" &&
    typeof identity.category === "string" &&
    typeof identity.about === "string";
}

async function stagingSellerStore(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const seller = await stagingSellerRequired(request, db);
  if (seller instanceof Response) return seller;
  if (request.method === "GET" || request.method === "HEAD") {
    const [store, pending] = await Promise.all([
      db.prepare(`SELECT id,name,category,about,created_at
        FROM catalog_stores WHERE id=?`)
        .bind(seller.store_id)
        .first(),
      db.prepare(`SELECT id,status,created_at FROM catalog_store_change_requests
        WHERE store_id=? AND status='pending'`)
        .bind(seller.store_id)
        .first(),
    ]);
    return jsonResponse(request, 200, { store, pending_request: pending ?? null });
  }
  const data = await readJson(request);
  const current = await db.prepare(`SELECT id,name,category,about
    FROM catalog_stores WHERE id=?`)
    .bind(seller.store_id)
    .first<{ id: number; name: string; category: string; about: string }>();
  if (!current) return jsonResponse(request, 404, { error: "Store not found" });
  const previous = {
    name: current.name,
    category: current.category,
    about: current.about,
  };
  const proposed = {
    name: stagingIdentityText(data.name, 2, 100),
    category: stagingIdentityText(data.category ?? current.category, 2, 90),
    about: stagingIdentityText(data.about ?? current.about, 10, 500),
  };
  const reason = stagingIdentityText(data.reason, 10, 500);
  if (JSON.stringify(proposed) === JSON.stringify(previous)) {
    throw new TypeError("No store identity changes to review");
  }
  if (proposed.category !== previous.category) {
    const categories = await listCategories(db);
    if (!categories.some((category) => category.name === proposed.category)) {
      throw new TypeError("Choose an approved visible category");
    }
  }
  const alreadyPending = await db.prepare(`SELECT id FROM catalog_store_change_requests
    WHERE store_id=? AND status='pending'`)
    .bind(seller.store_id)
    .first<{ id: number }>();
  if (alreadyPending) return jsonResponse(request, 409, { error: "Your store already has a pending request" });
  const now = new Date().toISOString();
  try {
    const results = await db.batch([
      db.prepare(`INSERT INTO catalog_store_change_requests
        (store_id,requester_id,previous_json,proposed_json,reason,created_at)
        VALUES(?,?,?,?,?,?)`)
        .bind(
          seller.store_id,
          seller.id,
          JSON.stringify(previous),
          JSON.stringify(proposed),
          reason,
          now,
        ),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'store_change_requested','store_change',last_insert_rowid(),? WHERE changes()=1`)
        .bind(seller.id, now),
    ]);
    if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1) {
      throw new Error("Store change request could not be audited");
    }
    return jsonResponse(request, 200, {
      request_id: results[0].meta.last_row_id,
      message: "Request submitted. Current store details remain visible until approval.",
    });
  } catch (error) {
    if (error instanceof Error &&
      /UNIQUE constraint failed: catalog_store_change_requests\.store_id/.test(error.message)) {
      return jsonResponse(request, 409, { error: "Your store already has a pending request" });
    }
    throw error;
  }
}

async function stagingStoreChanges(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  let sellerStoreId: number | null = null;
  if (user.role === "seller") {
    const seller = await stagingSellerRequired(request, db);
    if (seller instanceof Response) return seller;
    sellerStoreId = seller.store_id;
  } else if (user.role === "admin") {
    const admin = await stagingAdminRequired(request, db);
    if (admin instanceof Response) return admin;
  } else {
    return jsonResponse(request, 403, { error: "Store access required" });
  }
  const url = new URL(request.url);
  let hasUnknownFilter = false;
  url.searchParams.forEach((_value, key) => {
    if (!["summary", "page", "status", "q"].includes(key)) hasUnknownFilter = true;
  });
  if (hasUnknownFilter) {
    throw new TypeError("Unknown store request filter");
  }
  if (url.searchParams.getAll("page").length > 1 ||
    url.searchParams.getAll("status").length > 1 ||
    url.searchParams.getAll("q").length > 1 ||
    url.searchParams.getAll("summary").length > 1) {
    throw new TypeError("Duplicate store request filter");
  }
  const status = url.searchParams.get("status") ?? "";
  const term = url.searchParams.get("q")?.trim() ?? "";
  const rawPage = url.searchParams.get("page") ?? "1";
  if (!/^\d+$/.test(rawPage) || !Number.isSafeInteger(Number(rawPage)) ||
    Number(rawPage) < 1 || Number(rawPage) > 100000 ||
    !["", "pending", "approved", "rejected", "withdrawn"].includes(status) ||
    term.length > 100) {
    throw new TypeError("Invalid store request filters");
  }
  const page = Number(rawPage);
  const conditions: string[] = [];
  const values: Array<string | number> = [];
  if (sellerStoreId !== null) {
    conditions.push("r.store_id=?");
    values.push(sellerStoreId);
  }
  if (status) {
    conditions.push("r.status=?");
    values.push(status);
  }
  if (term) {
    const escaped = term.replace(/[\\%_]/g, "\\$&");
    conditions.push(`(s.name LIKE ? ESCAPE '\\' COLLATE NOCASE
      OR r.reason LIKE ? ESCAPE '\\' COLLATE NOCASE
      OR CAST(r.id AS TEXT)=?)`);
    values.push(`%${escaped}%`, `%${escaped}%`, term);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  if (url.searchParams.get("summary") === "1") {
    const result = await db.prepare(`SELECT COUNT(*) AS pending
      FROM catalog_store_change_requests r JOIN catalog_stores s ON s.id=r.store_id
      WHERE r.status='pending'${sellerStoreId === null ? "" : " AND r.store_id=?"}`)
      .bind(...(sellerStoreId === null ? [] : [sellerStoreId]))
      .first<{ pending: number }>();
    return jsonResponse(request, 200, { pending: result?.pending ?? 0 });
  }
  const total = await db.prepare(`SELECT COUNT(*) AS total
    FROM catalog_store_change_requests r
    JOIN catalog_stores s ON s.id=r.store_id ${where}`)
    .bind(...values)
    .first<{ total: number }>();
  const requests = await db.prepare(`SELECT r.*,s.name AS store_name,
      u.fullname AS requester_name,v.fullname AS reviewer_name
    FROM catalog_store_change_requests r
    JOIN catalog_stores s ON s.id=r.store_id
    JOIN staging_users u ON u.id=r.requester_id
    LEFT JOIN staging_users v ON v.id=r.reviewer_id
    ${where}
    ORDER BY CASE WHEN r.status='pending' THEN 0 ELSE 1 END,r.id DESC
    LIMIT 50 OFFSET ?`)
    .bind(...values, (page - 1) * 50)
    .all();
  const count = total?.total ?? 0;
  return jsonResponse(request, 200, {
    requests: requests.results,
    limit: 50,
    page,
    total: count,
    pages: Math.max(1, Math.ceil(count / 50)),
  });
}

async function stagingStoreChangeAction(
  request: Request,
  db: D1Database,
  action: "review" | "withdraw",
): Promise<Response> {
  const admin = action === "review" ? await stagingAdminRequired(request, db, "store_review") : null;
  if (admin instanceof Response) return admin;
  const seller = action === "withdraw" ? await stagingSellerRequired(request, db) : null;
  if (seller instanceof Response) return seller;
  const data = await readJson(request);
  const requestId = Number(data.request_id);
  if (!Number.isSafeInteger(requestId) || requestId <= 0) {
    throw new TypeError("Invalid store request ID");
  }
  const row = await db.prepare(`SELECT r.*,s.owner_user_id,s.name AS current_name,
      s.category AS current_category,s.about AS current_about
    FROM catalog_store_change_requests r
    JOIN catalog_stores s ON s.id=r.store_id WHERE r.id=?`)
    .bind(requestId)
    .first<{
      id: number;
      store_id: number;
      requester_id: number;
      previous_json: string;
      proposed_json: string;
      status: string;
      owner_user_id: number | null;
      current_name: string;
      current_category: string;
      current_about: string;
    }>();
  if (!row || (seller && row.owner_user_id !== seller.id)) {
    return jsonResponse(request, 404, { error: "Store request not found" });
  }
  if (row.status !== "pending") {
    return jsonResponse(request, 409, { error: "Store request is no longer pending" });
  }
  const now = new Date().toISOString();
  let results: D1Result[];
  if (action === "withdraw") {
    results = await db.batch([
      db.prepare(`UPDATE catalog_store_change_requests
        SET status='withdrawn',review_note='Withdrawn by seller',reviewed_at=?
        WHERE id=? AND status='pending' AND requester_id=?`)
        .bind(now, requestId, seller!.id),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'store_change_withdrawn','store_change',?,? WHERE changes()=1`)
        .bind(seller!.id, requestId, now),
    ]);
    if (results[0].meta.changes !== 1) {
      return jsonResponse(request, 409, { error: "Store request is no longer pending" });
    }
    if (results[1].meta.changes !== 1) throw new Error("Store withdrawal could not be audited");
    return jsonResponse(request, 200, { message: "Store request withdrawn" });
  }
  const decision = data.decision;
  if (decision !== "approved" && decision !== "rejected") {
    throw new TypeError("Choose approved or rejected");
  }
  const note = stagingIdentityText(data.note ?? "", decision === "rejected" ? 5 : 0, 500);
  if (decision === "approved") {
    let previousValue: unknown;
    let proposedValue: unknown;
    try {
      previousValue = JSON.parse(row.previous_json);
      proposedValue = JSON.parse(row.proposed_json);
    } catch (error) {
      console.error("Store change request contains invalid JSON", error);
      return jsonResponse(request, 409, { error: "Store request data is invalid" });
    }
    if (!isStoreIdentity(previousValue) || !isStoreIdentity(proposedValue)) {
      return jsonResponse(request, 409, { error: "Store request data is invalid" });
    }
    const previous = previousValue;
    const proposed = proposedValue;
    if (row.current_name !== previous.name ||
      row.current_category !== previous.category ||
      row.current_about !== previous.about) {
      return jsonResponse(request, 409, {
        error: "Store changed since submission. Reject and request a fresh application.",
      });
    }
    if (proposed.category !== row.current_category) {
      const categories = await listCategories(db);
      if (!categories.some((category) => category.name === proposed.category)) {
        return jsonResponse(request, 409, { error: "Requested category is no longer available" });
      }
    }
    results = await db.batch([
      db.prepare(`UPDATE catalog_stores SET name=?,category=?,about=?
        WHERE id=? AND name=? AND category=? AND about=?`)
        .bind(
          proposed.name,
          proposed.category,
          proposed.about,
          row.store_id,
          previous.name,
          previous.category,
          previous.about,
        ),
      db.prepare(`UPDATE catalog_store_change_requests
        SET status='approved',reviewer_id=?,review_note=?,reviewed_at=?
        WHERE id=? AND status='pending' AND changes()=1`)
        .bind(admin!.id, note, now, requestId),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'store_change_approved','store_change',?,? WHERE changes()=1`)
        .bind(admin!.id, requestId, now),
    ]);
  } else {
    results = await db.batch([
      db.prepare(`UPDATE catalog_store_change_requests
        SET status='rejected',reviewer_id=?,review_note=?,reviewed_at=?
        WHERE id=? AND status='pending'`)
        .bind(admin!.id, note, now, requestId),
      db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
        SELECT ?,'store_change_rejected','store_change',?,? WHERE changes()=1`)
        .bind(admin!.id, requestId, now),
    ]);
  }
  if (results[0].meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "Store request is no longer current" });
  }
  if (results[results.length - 1].meta.changes !== 1) {
    throw new Error("Store review could not be audited");
  }
  return jsonResponse(request, 200, { message: `Store request ${decision}` });
}

async function stagingSellerDashboard(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const seller = await stagingSellerRequired(request, db);
  if (seller instanceof Response) return seller;
  const [counts, ledger, payouts, pending] = await Promise.all([
    db.prepare(`SELECT COUNT(DISTINCT o.id) AS orders,
      SUM(CASE WHEN i.status IN ('placed','processing') THEN 1 ELSE 0 END) AS pending_items,
      SUM(CASE WHEN i.status='shipped' THEN 1 ELSE 0 END) AS shipped_items,
      SUM(CASE WHEN i.status='delivered' THEN 1 ELSE 0 END) AS delivered_items
      FROM staging_order_items i JOIN staging_orders o ON o.id=i.order_id
      WHERE i.store_id=?`)
      .bind(seller.store_id)
      .first<{ orders: number; pending_items: number; shipped_items: number; delivered_items: number }>(),
    db.prepare(`SELECT
      SUM(CASE WHEN kind='collection' THEN gross_paisa ELSE -gross_paisa END) AS gross_paisa,
      SUM(CASE WHEN kind='collection' THEN commission_paisa ELSE -commission_paisa END) AS commission_paisa,
      SUM(CASE WHEN kind='collection' THEN net_paisa ELSE -net_paisa END) AS net_paisa
      FROM staging_financial_entries WHERE store_id=?`)
      .bind(seller.store_id)
      .first<{ gross_paisa: number | null; commission_paisa: number | null; net_paisa: number | null }>(),
    db.prepare(`SELECT
      SUM(CASE WHEN status='paid' THEN amount_paisa ELSE 0 END) AS paid_paisa,
      SUM(CASE WHEN status IN ('requested','approved') THEN amount_paisa ELSE 0 END) AS reserved_paisa
      FROM staging_seller_payouts WHERE store_id=?`)
      .bind(seller.store_id)
      .first<{ paid_paisa: number | null; reserved_paisa: number | null }>(),
    db.prepare(`SELECT COALESCE(SUM(i.line_total_paisa),0) AS pending_cod_paisa
      FROM staging_order_items i
      WHERE i.store_id=? AND i.status='delivered'
        AND NOT EXISTS(SELECT 1 FROM staging_financial_entries f
          WHERE f.item_id=i.id AND f.kind='collection')`)
      .bind(seller.store_id)
      .first<{ pending_cod_paisa: number }>(),
  ]);
  const net = ledger?.net_paisa ?? 0;
  const paid = payouts?.paid_paisa ?? 0;
  const reserved = payouts?.reserved_paisa ?? 0;
  return jsonResponse(request, 200, {
    store: { id: seller.store_id, name: seller.store_name },
    orders: counts?.orders ?? 0,
    pending_items: counts?.pending_items ?? 0,
    shipped_items: counts?.shipped_items ?? 0,
    delivered_items: counts?.delivered_items ?? 0,
    pending_cod_paisa: pending?.pending_cod_paisa ?? 0,
    balance: {
      gross_paisa: ledger?.gross_paisa ?? 0,
      commission_paisa: ledger?.commission_paisa ?? 0,
      net_paisa: net,
      paid_paisa: paid,
      reserved_paisa: reserved,
      available_paisa: net - paid - reserved,
    },
    payments: "COD only; payouts are manual and no funds are transferred by this dashboard.",
  });
}

async function stagingSellerOrders(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const seller = await stagingSellerRequired(request, db);
  if (seller instanceof Response) return seller;
  const orders = await db.prepare(`SELECT i.id AS item_id,i.order_id,i.product_id,
    i.product_name,i.variant_label,i.quantity,i.unit_price_paisa,i.line_total_paisa,
    i.status,i.courier_name,i.tracking_number,o.customer_name,o.phone,
    o.delivery_address,o.delivery_zone,o.payment_method,o.created_at
    FROM staging_order_items i JOIN staging_orders o ON o.id=i.order_id
    WHERE i.store_id=? ORDER BY o.id DESC,i.id DESC LIMIT 100`)
    .bind(seller.store_id)
    .all();
  return jsonResponse(request, 200, { orders: orders.results });
}

async function stagingOrderItemStatus(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.active !== 1) return jsonResponse(request, 403, { error: "Account unavailable" });
  let storeId: number | null = null;
  if (user.role === "admin") {
    const admin = await stagingAdminRequired(request, db);
    if (admin instanceof Response) return admin;
  } else if (user.role === "seller") {
    const seller = await stagingSellerRequired(request, db);
    if (seller instanceof Response) return seller;
    storeId = seller.store_id;
  } else {
    return jsonResponse(request, 403, { error: "Seller or admin account required" });
  }
  const data = await readJson(request);
  const itemId = data.item_id;
  const status = data.status;
  if (!isSafeInteger(itemId) || itemId <= 0) {
    throw new TypeError("Invalid order item");
  }
  const transitions: Record<string, string[]> = {
    placed: ["processing", "cancelled"],
    processing: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: [],
  };
  if (typeof status !== "string" || !Object.values(transitions).some((values) => values.includes(status))) {
    throw new TypeError("Invalid order status");
  }
  const item = await db.prepare(`SELECT id,order_id,store_id,status
    FROM staging_order_items WHERE id=?`)
    .bind(itemId)
    .first<{ id: number; order_id: number; store_id: number; status: string }>();
  if (!item) return jsonResponse(request, 404, { error: "Order item not found" });
  if (storeId !== null && storeId !== item.store_id) {
    return jsonResponse(request, 403, { error: "Not your order item" });
  }
  if (!transitions[item.status]?.includes(status)) {
    return jsonResponse(request, 409, { error: "Invalid status transition" });
  }
  const now = new Date().toISOString();
  const results = await db.batch([
    db.prepare(`UPDATE staging_order_items SET status=?
      WHERE id=? AND store_id=? AND status=?`)
      .bind(status, item.id, item.store_id, item.status),
    status === "cancelled"
      ? db.prepare(`UPDATE staging_order_status_history SET actor_role=?
          WHERE id=(SELECT MAX(id) FROM staging_order_status_history
            WHERE order_item_id=? AND old_status=? AND new_status='cancelled')`)
        .bind(user.role, item.id, item.status)
      : db.prepare(`INSERT INTO staging_order_status_history
          (order_item_id,actor_role,old_status,new_status,created_at)
          SELECT ?,?,?,?,? WHERE changes()=1`)
        .bind(item.id, user.role, item.status, status, now),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?, 'order_status_' || ?, 'order_item', ?, ? WHERE changes()=1`)
      .bind(user.id, status, item.id, now),
  ]);
  if (results[0].meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "Order item changed; refresh and retry" });
  }
  return jsonResponse(request, 200, { message: "Order item updated" });
}

async function stagingOrderTracking(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.active !== 1) return jsonResponse(request, 403, { error: "Account unavailable" });
  let storeId: number | null = null;
  if (user.role === "admin") {
    const admin = await stagingAdminRequired(request, db);
    if (admin instanceof Response) return admin;
  } else if (user.role === "seller") {
    const seller = await stagingSellerRequired(request, db);
    if (seller instanceof Response) return seller;
    storeId = seller.store_id;
  } else {
    return jsonResponse(request, 403, { error: "Seller or admin account required" });
  }
  const data = await readJson(request);
  const itemId = data.item_id;
  const courier = typeof data.courier_name === "string" ? data.courier_name.trim() : "";
  const tracking = typeof data.tracking_number === "string" ? data.tracking_number.trim() : "";
  if (
    !isSafeInteger(itemId) ||
    itemId <= 0 ||
    courier.length > 100 ||
    tracking.length > 100 ||
    (tracking && !courier)
  ) {
    throw new TypeError("Invalid tracking details");
  }
  const item = await db.prepare(`SELECT id,store_id,status FROM staging_order_items
    WHERE id=?`)
    .bind(itemId)
    .first<{ id: number; store_id: number; status: string }>();
  if (!item) return jsonResponse(request, 404, { error: "Order item not found" });
  if (storeId !== null && storeId !== item.store_id) {
    return jsonResponse(request, 403, { error: "Not your order" });
  }
  if (item.status !== "shipped" && item.status !== "delivered") {
    return jsonResponse(request, 409, { error: "Tracking available after shipment" });
  }
  const now = new Date().toISOString();
  const results = await db.batch([
    db.prepare(`UPDATE staging_order_items SET courier_name=?,tracking_number=?
      WHERE id=? AND store_id=? AND status IN ('shipped','delivered')`)
      .bind(courier, tracking, item.id, item.store_id),
    db.prepare(`INSERT INTO staging_shipment_history
      (item_id,actor_id,courier_name,tracking_number,created_at)
      SELECT ?,?,?,?,? WHERE changes()=1`)
      .bind(item.id, user.id, courier, tracking, now),
    db.prepare(`INSERT INTO staging_audit_events(actor_id,event,target_type,target_id,created_at)
      SELECT ?,'shipment_tracking_updated','order_item',?,? WHERE changes()=1`)
      .bind(user.id, item.id, now),
  ]);
  if (results[0].meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "Order item changed; refresh and retry" });
  }
  return jsonResponse(request, 200, { message: "Tracking updated" });
}

async function stagingUser(request: Request, db: D1Database): Promise<StagingUser | null> {
  const token = bearerOrCookie(request);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  return db
    .prepare(`SELECT u.id,u.role,u.active,u.fullname,c.email
      FROM staging_sessions s
      JOIN staging_users u ON u.id=s.user_id
      JOIN staging_credentials c ON c.user_id=u.id
      WHERE s.id=? AND s.revoked_at IS NULL AND s.expires_at>?`)
    .bind(tokenHash, now)
    .first<StagingUser>();
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("Content-Type")?.toLowerCase().includes("application/json")) {
    throw new TypeError("Content-Type must be application/json");
  }
  const value = await request.json();
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("JSON object required");
  }
  return value as Record<string, unknown>;
}

async function listProducts(db: D1Database): Promise<CatalogProduct[]> {
  const result = await db
    .prepare(`${PRODUCT_SELECT} ORDER BY p.id DESC LIMIT 1000`)
    .all<CatalogProduct>();
  return result.results;
}

async function getProduct(
  db: D1Database,
  id: number,
): Promise<CatalogProduct | null> {
  return db
    .prepare(`${PRODUCT_SELECT} AND p.id = ?`)
    .bind(id)
    .first<CatalogProduct>();
}

function productSlug(name: string): string {
  const slug = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  const bounded = Array.from(slug).slice(0, 90).join("").replace(/-+$/g, "");
  return bounded || "product";
}

function renderSeoTemplate(
  template: string,
  values: Record<string, string>,
): string {
  return template.replace(
    /\{(name|category|brand|price|seller)\}/g,
    (_match, key: string) => values[key],
  );
}

async function getProductMetadata(
  db: D1Database,
  id: number,
  selectedVariantId?: number,
): Promise<ProductMetadata> {
  const product = await db
    .prepare(
      `SELECT p.id, p.name, p.category, p.description, p.price_paisa, p.stock,
        p.image_name, p.brand, p.slug, s.name AS store_name
       FROM catalog_products AS p
       JOIN catalog_stores AS s ON s.id = p.store_id
       WHERE p.id = ? AND p.status = 'approved' AND s.active = 1`,
    )
    .bind(id)
    .first<CatalogProductMetadata>();
  if (!product) throw new RangeError("Product not found");

  const [template, override, options, rating] = await Promise.all([
    db
      .prepare(
        `SELECT title, description FROM catalog_seo_templates WHERE id = 1`,
      )
      .first<CatalogSeoTemplate>(),
    db
      .prepare(
        `SELECT title, description FROM catalog_product_seo WHERE product_id = ?`,
      )
      .bind(id)
      .first<{ title: string; description: string }>(),
    productOptions(db, id),
    db
      .prepare(
        `SELECT COUNT(*) AS count, COALESCE(AVG(rating), 0) AS average
         FROM catalog_reviews
         WHERE target_type = 'product' AND target_id = ? AND deleted_at IS NULL`,
      )
      .bind(id)
      .first<{ count: number; average: number }>(),
  ]);
  const slug = product.slug || productSlug(product.name);
  const canonicalPath = `/p/${product.id}/${encodeURIComponent(slug)}`;
  const selectedVariant = selectedVariantId
    ? options.variants.find((variant) => variant.id === selectedVariantId)
    : undefined;
  if (selectedVariantId && !selectedVariant) {
    throw new RangeError("Variant not found");
  }
  const visiblePrice =
    selectedVariant?.price_paisa ??
    Math.min(
      product.price_paisa,
      ...options.variants.map((variant) => variant.price_paisa),
    );
  const templateValues = {
    name: product.name,
    category: product.category,
    brand: product.brand,
    price: (visiblePrice / 100).toFixed(2),
    seller: product.store_name,
  };
  const title =
    override?.title ||
    renderSeoTemplate(
      template?.title ?? "{name} | {category} | BongoraBD",
      templateValues,
    )
      .replace(/^[ |]+|[ |]+$/g, "")
      .slice(0, 160);
  const description =
    override?.description ||
    renderSeoTemplate(
      template?.description ??
        "Shop {name} in {category} on BongoraBD. Price: BDT {price}. Sold by {seller}.",
      templateValues,
    )
      .replace(/^[ |]+|[ |]+$/g, "")
      .slice(0, 300);
  const imagePaths = options.images.length
    ? options.images.map((image) => `/uploads/${encodeURIComponent(image.image_name)}`)
    : product.image_name
      ? [`/uploads/${encodeURIComponent(product.image_name)}`]
      : [];
  const offers: ProductOffer | ProductOffer[] = options.variants.length
    ? options.variants.map((variant) => ({
        "@type": "Offer",
        priceCurrency: "BDT",
        price: (variant.price_paisa / 100).toFixed(2),
        availability: variant.stock
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
        url: canonicalPath,
      }))
    : {
        "@type": "Offer",
        priceCurrency: "BDT",
        price: (product.price_paisa / 100).toFixed(2),
        availability: product.stock
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
        url: canonicalPath,
      };
  const structuredData: ProductStructuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${canonicalPath}#product`,
    url: canonicalPath,
    name: product.name,
    description: product.description,
    category: product.category,
    offers,
  };
  if (product.brand) {
    structuredData.brand = { "@type": "Brand", name: product.brand };
  }
  if (imagePaths.length) structuredData.image = imagePaths;
  if (rating?.count) {
    structuredData.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(rating.average.toFixed(2)),
      reviewCount: rating.count,
      bestRating: 5,
      worstRating: 1,
    };
  }

  return {
    canonical_path: canonicalPath,
    robots: "index,follow",
    title,
    description,
    open_graph: {
      type: "product",
      title,
      description,
      image_path: imagePaths[0] ?? null,
    },
    structured_data: structuredData,
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function catalogPageQuery(url: URL): CatalogFilters {
  const allowed = new Set([
    "q",
    "min",
    "max",
    "page",
    "sort",
    "stock",
    "cat",
    "brand",
    "color",
    "size",
    "reset",
  ]);
  validateSearchParams(
    url.searchParams,
    allowed,
    "Unknown or duplicate catalog filter",
  );
  const filters = catalogFilters(url);
  return filters;
}

function formatPrice(pricePaisa: number): string {
  return (pricePaisa / 100).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

async function renderCatalogPage(
  request: Request,
  db: D1Database,
  url: URL,
  categoryPage: boolean,
): Promise<Response> {
  const filters = catalogPageQuery(url);
  const [{ products, total, page, pages }, categories, facets] =
    await Promise.all([
      searchCatalog(db, filters),
      listCategories(db),
      listCatalogFacets(db),
    ]);

  const selectedCategory = filters.category
    ? categories.find((category) => category.name === filters.category)
    : undefined;
  const title = selectedCategory
    ? `${selectedCategory.name} products | BongoraBD`
    : categoryPage
      ? "Shop by category | BongoraBD"
      : "All products | BongoraBD";
  const description = selectedCategory
    ? `Browse approved ${selectedCategory.name} products on BongoraBD.`
    : categoryPage
      ? "Explore product categories and find something you love on BongoraBD."
      : "Browse approved products from BongoraBD marketplace sellers.";
  const canonicalPath = selectedCategory
    ? `/category.html?cat=${encodeURIComponent(selectedCategory.name)}`
    : categoryPage
      ? "/category.html"
      : "/products.html";
  const filtered =
    Boolean(filters.term || filters.minimum !== null || filters.maximum !== null) ||
    filters.stockOnly ||
    Boolean(
      filters.brand ||
        filters.color ||
        filters.size ||
        filters.page > 1 ||
        filters.sort !== "new",
    );
  const robots = filtered ? "noindex,follow" : "index,follow";
  const canonicalUrl = new URL(canonicalPath, url.origin).toString();
  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  const categoryLinks = categories
    .map(
      (category) =>
        `<a class="category-chip${category.id === selectedCategory?.id ? " selected" : ""}" href="/category.html?cat=${encodeURIComponent(category.name)}">${escapeHtml(category.icon)} ${escapeHtml(category.name)}</a>`,
    )
    .join("");
  const categoryOptions = categories
    .map(
      (category) =>
        `<option value="${escapeHtml(category.name)}"${filters.category === category.name ? " selected" : ""}>${escapeHtml(category.name)}</option>`,
    )
    .join("");
  const optionList = (
    key: "brand" | "color" | "size",
    values: string[],
    selected: string,
    label: string,
  ): string =>
    `<label>${label}<select name="${key}"><option value="">All</option>${values
      .map(
        (value) =>
          `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}>${escapeHtml(value)}</option>`,
      )
      .join("")}</select></label>`;
  const categoryFilter = categoryPage
    ? `<label>Category<select name="cat"><option value="">All categories</option>${categoryOptions}</select></label>`
    : filters.category
      ? `<input type="hidden" name="cat" value="${escapeHtml(filters.category)}">`
      : "";
  const productCards = products.length
    ? products
        .map((product) => {
          const slug = product.slug || productSlug(product.name);
          const productPath = `/p/${product.id}/${encodeURIComponent(slug)}`;
          const image = product.image_name
            ? `<img loading="lazy" src="/uploads/${encodeURIComponent(product.image_name)}" alt="${escapeHtml(product.name)}">`
            : `<span class="image-fallback" aria-hidden="true">◈</span>`;
          return `<article class="product-card"><a class="product-image" href="${escapeHtml(productPath)}">${image}</a><div class="product-copy"><p class="product-category">${escapeHtml(product.category)}</p><h2><a href="${escapeHtml(productPath)}">${escapeHtml(product.name)}</a></h2><p class="seller">Sold by ${escapeHtml(product.store_name)}</p><p class="price">৳${formatPrice(product.browse_price_paisa)}</p><p class="stock">${product.available_stock > 0 ? "In stock" : "Out of stock"}</p></div></article>`;
        })
        .join("")
    : `<p class="empty-state">No matching products found. Try adjusting your filters.</p>`;
  const pageLink = (nextPage: number): string => {
    const params = new URLSearchParams();
    if (filters.term) params.set("q", filters.term);
    if (filters.minimum !== null)
      params.set("min", (filters.minimum / 100).toFixed(2));
    if (filters.maximum !== null)
      params.set("max", (filters.maximum / 100).toFixed(2));
    if (filters.category) params.set("cat", filters.category);
    if (filters.brand) params.set("brand", filters.brand);
    if (filters.color) params.set("color", filters.color);
    if (filters.size) params.set("size", filters.size);
    if (filters.stockOnly) params.set("stock", "1");
    if (filters.sort !== "new") params.set("sort", filters.sort);
    params.set("page", String(nextPage));
    const pathname = categoryPage ? "/category.html" : "/products.html";
    return `${pathname}?${params.toString()}`;
  };
  const pagination =
    pages > 1
      ? `<nav class="pagination" aria-label="Product pages">${page > 1 ? `<a href="${escapeHtml(pageLink(page - 1))}">Previous</a>` : ""}<span aria-current="page">Page ${page} of ${pages}</span>${page < pages ? `<a href="${escapeHtml(pageLink(page + 1))}">Next</a>` : ""}</nav>`
      : "";
  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": categoryPage ? "CollectionPage" : "SearchResultsPage",
    name: title,
    url: canonicalUrl,
    numberOfItems: total,
    itemListElement: products.map((product, index) => ({
      "@type": "ListItem",
      position: (page - 1) * PAGE_SIZE + index + 1,
      url: new URL(
        `/p/${product.id}/${encodeURIComponent(product.slug || productSlug(product.name))}`,
        url.origin,
      ).toString(),
      name: product.name,
    })),
  }).replace(/</g, "\\u003c");
  const formAction = categoryPage ? "/category.html" : "/products.html";
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#123d32">
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDescription}">
  <meta name="robots" content="${robots}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="BongoraBD">
  <meta property="og:locale" content="bn_BD">
  <meta property="og:title" content="${safeTitle}">
  <meta property="og:description" content="${safeDescription}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${safeTitle}">
  <meta name="twitter:description" content="${safeDescription}">
  <script type="application/ld+json">${structuredData}</script>
  <style>
    :root{font-family:system-ui,sans-serif;color:#14251f;background:#f4f7f5}
    *{box-sizing:border-box}body{margin:0}a{color:#145c49}a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #e08b36;outline-offset:3px}
    header{background:#123d32;color:#fff;padding:1rem max(1rem,calc((100% - 76rem)/2));display:flex;justify-content:space-between;align-items:center;gap:1rem}
    header a{color:inherit;text-decoration:none;font-weight:700}header nav{display:flex;gap:1rem;flex-wrap:wrap}
    main{max-width:76rem;margin:auto;padding:clamp(1rem,4vw,2.5rem) 1rem 4rem}
    .intro{padding:1.5rem 0}.eyebrow,.product-category{color:#17644f;font-size:.8rem;font-weight:750;letter-spacing:.08em;text-transform:uppercase}
    h1{font-size:clamp(2rem,5vw,3.2rem);line-height:1.12;margin:.4rem 0}.intro p{color:#53655e;max-width:42rem}
    .category-list{display:flex;gap:.55rem;flex-wrap:wrap;margin:1.2rem 0 1.8rem}.category-chip{display:inline-flex;align-items:center;gap:.4rem;padding:.55rem .85rem;border:1px solid #cfddd5;border-radius:999px;background:#fff;text-decoration:none}
    .category-chip.selected{background:#123d32;color:#fff;border-color:#123d32}
    form{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:.8rem;padding:1rem;background:#fff;border:1px solid #dce7e1;border-radius:1rem;margin:1.2rem 0}
    label{display:grid;gap:.35rem;font-size:.86rem;font-weight:650}input,select,button{font:inherit;min-height:44px;border:1px solid #bdcec4;border-radius:.6rem;padding:.55rem .7rem;background:#fff;color:inherit}
    .check{display:flex;align-items:center;gap:.5rem}.check input{width:1.2rem;min-height:1.2rem}
    button{background:#17644f;color:#fff;border:0;font-weight:700;cursor:pointer}.reset{align-self:end;min-height:44px;display:grid;place-items:center}
    .summary{color:#53655e;font-size:.9rem}.products{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,225px),1fr));gap:1rem;margin:1rem 0}
    .product-card{overflow:hidden;background:#fff;border:1px solid #dce7e1;border-radius:1rem;box-shadow:0 .6rem 1.6rem #173d3208}
    .product-image{height:210px;display:grid;place-items:center;background:#edf2ef;text-decoration:none}.product-image img{width:100%;height:100%;object-fit:contain}
    .image-fallback{font-size:3rem;color:#79a090}.product-copy{padding:1rem}.product-copy h2{font-size:1.08rem;line-height:1.35;margin:.35rem 0}
    .product-copy h2 a{text-decoration:none}.seller,.stock{font-size:.85rem;color:#53655e}.price{font-size:1.15rem;font-weight:800;color:#123d32;margin:.55rem 0}
    .empty-state{grid-column:1/-1;background:#fff;border-radius:1rem;padding:2rem;text-align:center;color:#53655e}
    .pagination{display:flex;justify-content:center;align-items:center;gap:1rem;margin:2rem 0}.pagination a{padding:.65rem 1rem;border-radius:.65rem;background:#fff;border:1px solid #cfddd5;text-decoration:none}
    footer{background:#123d32;color:#e8f2ed;text-align:center;padding:1.5rem}
    @media(max-width:600px){header{align-items:flex-start;flex-direction:column}header nav{gap:.7rem}.product-image{height:180px}}
  </style>
</head>
<body>
  <header><a href="/">◈ BONGORABD</a><nav aria-label="Main navigation"><a href="/">Home</a><a href="/category.html">Categories</a><a href="/products.html">All products</a></nav></header>
  <main>
    <section class="intro"><span class="eyebrow">BONGORABD MARKETPLACE</span><h1>${safeTitle.replace(/ \| BongoraBD$/, "")}</h1><p>${safeDescription}</p></section>
    <nav class="category-list" aria-label="Product categories">${categoryLinks}</nav>
    <form action="${formAction}" method="get">
      <label>Search products<input type="search" name="q" maxlength="100" value="${escapeHtml(filters.term)}" placeholder="Product, category or seller"></label>
      <label>Minimum price (BDT)<input type="number" min="0" step="0.01" name="min" value="${filters.minimum === null ? "" : (filters.minimum / 100).toFixed(2)}"></label>
      <label>Maximum price (BDT)<input type="number" min="0" step="0.01" name="max" value="${filters.maximum === null ? "" : (filters.maximum / 100).toFixed(2)}"></label>
      <label>Sort by<select name="sort"><option value="new"${filters.sort === "new" ? " selected" : ""}>Newest first</option><option value="low"${filters.sort === "low" ? " selected" : ""}>Price: low to high</option><option value="high"${filters.sort === "high" ? " selected" : ""}>Price: high to low</option></select></label>
      <label class="check"><input type="checkbox" name="stock" value="1"${filters.stockOnly ? " checked" : ""}> In stock only</label>
      ${categoryFilter}
      ${optionList("brand", facets.brand, filters.brand, "Brand")}
      ${optionList("color", facets.color, filters.color, "Colour")}
      ${optionList("size", facets.size, filters.size, "Size")}
      <button type="submit">Apply filters</button><a class="reset" href="${formAction}${filters.category ? `?cat=${encodeURIComponent(filters.category)}` : ""}">Reset filters</a>
    </form>
    <p class="summary" role="status">${total} matching products · Page ${page} of ${pages}</p>
    <section class="products" aria-label="Products">${productCards}</section>
    ${pagination}
  </main>
  <footer>© BongoraBD · Read-only staging catalogue</footer>
</body>
</html>`;
  return htmlResponse(request, 200, html);
}

async function renderHomepage(
  request: Request,
  db: D1Database,
  url: URL,
  mediaEnabled: boolean,
): Promise<Response> {
  const filters: CatalogFilters = {
    term: "",
    minimum: null,
    maximum: null,
    page: 1,
    sort: "new",
    stockOnly: false,
    category: "",
    brand: "",
    color: "",
    size: "",
  };
  const settings = await stagingWebsiteSettings(db);
  const featuredIds = settings.featured_product_ids.split(",")
    .map((id) => Number(id.trim())).filter((id) => Number.isSafeInteger(id) && id > 0);
  const [{ products }, categoryRows, bannerRows] = await Promise.all([
    searchCatalog(db, { ...filters, productIds: featuredIds }),
    listCategories(db),
    db.prepare(`SELECT title,description,button_label,button_url
      FROM catalog_banners WHERE visible=1 ORDER BY position,id LIMIT 8`)
      .all<{ title: string; description: string; button_label: string; button_url: string }>(),
  ]);
  const canonicalUrl = new URL("/", url.origin).toString();
  const hiddenCategories = new Set(
    settings.hidden_categories.split(",").map((name) => name.trim().toLocaleLowerCase()).filter(Boolean),
  );
  const categoryOrder = settings.category_order.split(",")
    .map((name) => name.trim().toLocaleLowerCase()).filter(Boolean);
  const categoryRank = new Map(categoryOrder.map((name, index) => [name, index]));
  const categories = categoryRows
    .filter((category) => !hiddenCategories.has(category.name.toLocaleLowerCase()))
    .sort((left, right) =>
      (categoryRank.get(left.name.toLocaleLowerCase()) ?? 1000) -
        (categoryRank.get(right.name.toLocaleLowerCase()) ?? 1000) ||
      left.position - right.position || left.name.localeCompare(right.name),
    );
  const categoryCards = categories.length
    ? categories
        .map(
          (category) =>
            `<a class="category-card" href="/category.html?cat=${encodeURIComponent(category.name)}"><span aria-hidden="true">${escapeHtml(category.icon)}</span><strong>${escapeHtml(category.name)}</strong><small>${escapeHtml(category.description || "Browse products")}</small></a>`,
        )
        .join("")
    : `<p class="empty">ক্যাটাগরি শিগগিরই যোগ করা হবে।</p>`;
  const featuredProducts = featuredIds.length
    ? featuredIds.map((id) => products.find((product) => product.id === id))
      .filter((product): product is CatalogSearchProduct => product !== undefined)
    : [];
  const fallbackProducts = featuredIds.length && !featuredProducts.length
    ? (await searchCatalog(db, filters)).products.filter(
      (product) => !hiddenCategories.has(product.category.toLocaleLowerCase()),
    )
    : [];
  const homepageProducts = featuredProducts.length
    ? featuredProducts
    : featuredIds.length
      ? fallbackProducts
      : products.filter((product) => !hiddenCategories.has(product.category.toLocaleLowerCase()));
  const productCards = homepageProducts.length
    ? homepageProducts
        .map((product) => {
          const slug = product.slug || productSlug(product.name);
          const productPath = `/p/${product.id}/${encodeURIComponent(slug)}`;
          const image =
            mediaEnabled && product.image_name
              ? `<img loading="lazy" src="/uploads/${encodeURIComponent(product.image_name)}" alt="${escapeHtml(product.name)}">`
              : `<span class="image-fallback" aria-hidden="true">◈</span>`;
          return `<article class="product-card"><a class="product-image" href="${escapeHtml(productPath)}">${image}</a><div class="product-copy"><p class="product-category">${escapeHtml(product.category)}</p><h3><a href="${escapeHtml(productPath)}">${escapeHtml(product.name)}</a></h3><p class="seller">বিক্রেতা: <a href="/store.html?id=${product.store_id}">${escapeHtml(product.store_name)}</a></p><p class="price">৳${formatPrice(product.browse_price_paisa)}</p></div></article>`;
        })
        .join("")
    : `<p class="empty">এখনো কোনো অনুমোদিত পণ্য নেই। পরে আবার দেখুন।</p>`;
  const bannerCards = bannerRows.results.map((banner) =>
    `<article class="banner-card"><h2>${escapeHtml(banner.title)}</h2><p>${escapeHtml(banner.description)}</p><a class="all" href="${escapeHtml(banner.button_url)}">${escapeHtml(banner.button_label)} →</a></article>`,
  ).join("");
  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "BongoraBD",
    url: canonicalUrl,
    inLanguage: "bn-BD",
    potentialAction: {
      "@type": "SearchAction",
      target: `${new URL("/products.html", url.origin)}?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  }).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#102f2b">
  <title>${escapeHtml(settings.homepage_meta_title)}</title>
  <meta name="description" content="${escapeHtml(settings.homepage_meta_description)}">
  <meta name="robots" content="index,follow">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="BongoraBD">
  <meta property="og:locale" content="bn_BD">
  <meta property="og:title" content="${escapeHtml(settings.homepage_meta_title)}">
  <meta property="og:description" content="${escapeHtml(settings.homepage_meta_description)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${escapeHtml(settings.homepage_meta_title)}">
  <meta name="twitter:description" content="${escapeHtml(settings.homepage_meta_description)}">
  <script type="application/ld+json">${structuredData}</script>
  <style>
    :root{font-family:system-ui,-apple-system,"Noto Sans Bengali","Segoe UI",sans-serif;color:#15312e;background:#f7f9f7}
    *{box-sizing:border-box}body{margin:0}a{color:inherit;text-decoration:none}a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #e08b36;outline-offset:3px}
    .top{background:#102f2b;color:#dceee8;padding:.55rem max(1rem,calc((100% - 74rem)/2));font-size:.8rem}
    header{background:#fff;border-bottom:1px solid #e0e9e5}.head{max-width:74rem;min-height:72px;margin:auto;padding:.75rem 1rem;display:flex;align-items:center;gap:1.2rem;flex-wrap:wrap}
    .brand{font-size:1.5rem;font-weight:850;white-space:nowrap}.brand b{color:#087e70}
    form{display:flex;flex:1;min-width:min(100%,18rem);background:#f1f6f3;border:1px solid #e1ebe6;border-radius:.8rem;overflow:hidden}
    input,button{font:inherit;min-height:44px;border:0;padding:.65rem .8rem}input{flex:1;min-width:0;background:transparent}button{background:#087e70;color:#fff;font-weight:700;cursor:pointer}
    nav{display:flex;gap:1rem;flex-wrap:wrap;font-size:.9rem}main{max-width:74rem;margin:auto;padding:1.5rem 1rem 4rem}
    .hero{border-radius:1.5rem;background:linear-gradient(115deg,#d8eee5,#f2f7e7 65%,#f9efdb);padding:clamp(1.5rem,5vw,3.8rem);display:grid;grid-template-columns:1.3fr .7fr;align-items:center;gap:1rem;min-height:18rem}
    .eyebrow{display:inline-block;padding:.45rem .8rem;border-radius:999px;background:#ffffffa8;color:#176454;font-size:.8rem;font-weight:750}
    h1{font-size:clamp(2rem,5vw,3.5rem);line-height:1.2;margin:.8rem 0}.hero p{line-height:1.8;color:#4e6d63;max-width:38rem}
    .cta{display:inline-block;margin-top:.7rem;border-radius:.7rem;background:#15312e;color:white;padding:.8rem 1.2rem;font-weight:750}
    .hero-mark{justify-self:center;display:grid;place-items:center;width:clamp(8rem,22vw,14rem);aspect-ratio:1;border-radius:50%;background:#b6d8c8;font-size:5rem;font-weight:850;color:#087e70}
    section{padding-top:2.5rem}.section-head{display:flex;justify-content:space-between;align-items:end;gap:1rem;margin-bottom:1rem}.section-head h2{margin:0;font-size:1.55rem}.section-head p{margin:.35rem 0 0;color:#647773;font-size:.9rem}
    .all{color:#087e70;font-weight:750;font-size:.9rem}.categories{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,175px),1fr));gap:.8rem}
    .category-card{background:#fff;border:1px solid #e0e9e5;border-radius:1rem;padding:1rem;display:grid;gap:.45rem;min-height:8rem}.category-card:hover{border-color:#087e70}.category-card span{font-size:1.3rem}.category-card small{color:#647773;line-height:1.5}
    .products{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,210px),1fr));gap:1rem}
    .product-card{overflow:hidden;background:#fff;border:1px solid #e0e9e5;border-radius:1rem}.product-image{height:12rem;display:grid;place-items:center;background:#edf3ef}.product-image img{width:100%;height:100%;object-fit:cover}.image-fallback{font-size:3rem;color:#087e70}
    .product-copy{padding:1rem}.product-copy h3{margin:.4rem 0;line-height:1.35}.product-category{margin:0;color:#087e70;font-size:.8rem;font-weight:750}.seller{font-size:.83rem;color:#647773}.seller a{text-decoration:underline}.price{font-weight:850;font-size:1.1rem;margin:.5rem 0 0}
    .empty{color:#647773;padding:1rem;background:#fff;border-radius:.8rem}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}.join{margin-top:2.5rem;padding:1.5rem;border-radius:1rem;background:#e5f5ef;display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}.join h2{margin:0}.join p{margin:.4rem 0;color:#53655e}.banners{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:.8rem}.banner-card{background:#fff;border:1px solid #e0e9e5;border-radius:1rem;padding:1rem}.banner-card h2{margin:.1rem 0}.banner-card p{color:#647773;line-height:1.6}
    footer{border-top:1px solid #e0e9e5;color:#647773;text-align:center;padding:1.3rem}
    @media(max-width:680px){.hero{grid-template-columns:1fr}.hero-mark{display:none}.head{gap:.7rem}nav{width:100%;justify-content:space-between}.section-head{align-items:start}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition:none!important}}
  </style>
</head>
<body>
  <div class="top">${escapeHtml(settings.announcement)}</div>
  <header><div class="head"><a class="brand" href="/" aria-label="BongoraBD হোম">Bongo<b>raBD</b></a>
    <form action="/products.html" method="get" role="search"><label class="sr-only" for="q">পণ্য খুঁজুন</label><input id="q" name="q" type="search" placeholder="পণ্য, ক্যাটাগরি বা দোকান খুঁজুন..." maxlength="100"><button type="submit">খুঁজুন</button></form>
    <nav aria-label="প্রধান নেভিগেশন"><a href="/category.html">ক্যাটাগরি</a><a href="/products.html">সব পণ্য</a></nav>
  </div></header>
  <main>
    <section class="hero" aria-labelledby="hero-title"><div><span class="eyebrow">উদ্যোক্তাদের নিজস্ব অনলাইন বাজার</span><h1 id="hero-title">${escapeHtml(settings.hero_title)}</h1><p>${escapeHtml(settings.hero_description)}</p><a class="cta" href="/products.html">${escapeHtml(settings.hero_button_text)}</a></div><div class="hero-mark" aria-hidden="true">b.</div></section>
    ${bannerCards ? `<section class="banners" aria-label="বিশেষ ঘোষণা">${bannerCards}</section>` : ""}
    ${settings.show_categories === "1" ? `<section aria-labelledby="categories-title"><div class="section-head"><div><h2 id="categories-title">${escapeHtml(settings.category_section_title)}</h2><p>যা প্রয়োজন, সহজেই খুঁজে নিন</p></div><a class="all" href="/category.html">সব ক্যাটাগরি →</a></div><div class="categories">${categoryCards}</div></section>` : ""}
    ${settings.show_featured === "1" ? `<section aria-labelledby="products-title"><div class="section-head"><div><h2 id="products-title">${escapeHtml(settings.featured_title)}</h2><p>অনুমোদিত পণ্য ও উদ্যোক্তাদের পছন্দের জিনিস দেখুন</p></div><a class="all" href="/products.html">সব পণ্য →</a></div><div class="products">${productCards}</div></section>` : ""}
    <section class="join" aria-labelledby="join-title"><div><h2 id="join-title">আরও পণ্য আবিষ্কার করুন</h2><p>সৃজনশীল উদ্যোক্তাদের পছন্দের জিনিস এক জায়গায়।</p></div><a class="cta" href="/products.html">সব পণ্য দেখুন ↗</a></section>
  </main>
  <footer>বাংলাদেশের উদ্যোক্তাদের সঙ্গে 💚 · BongoraBD</footer>
</body>
</html>`;
  return htmlResponse(request, 200, html);
}

function renderInfoPage(
  request: Request,
  url: URL,
): Response {
  validateSearchParams(
    url.searchParams,
    new Set(["topic"]),
    "Unknown or duplicate information topic",
  );
  const requestedTopic = url.searchParams.get("topic");
  const topicName = requestedTopic === null ? "about" : requestedTopic;
  if (!Object.prototype.hasOwnProperty.call(INFO_TOPICS, topicName)) {
    return productPageError(request, 404, "Information topic not found");
  }
  const languageCookie = request.headers
    .get("Cookie")
    ?.split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("bongora_lang="))
    ?.slice("bongora_lang=".length);
  const language =
    languageCookie === "bn" ||
    languageCookie === "hi" ||
    languageCookie === "ar"
      ? languageCookie
      : "en";
  const topic = INFO_TOPICS[topicName];
  const paragraphs = topic[language];
  const title = INFO_TITLES[topicName];
  const descriptionText =
    topicName === "faq" && typeof paragraphs[0] !== "string"
      ? paragraphs[0]?.answer ?? ""
      : String(paragraphs[0] ?? "");
  const content = paragraphs
    .map((entry) =>
      typeof entry === "string"
        ? `<p>${escapeHtml(entry)}</p>`
        : `<details class="faq-item"><summary>${escapeHtml(entry.question)}</summary><p>${escapeHtml(entry.answer)}</p></details>`,
    )
    .join("");
  const canonicalUrl = new URL(
    `/info.html?topic=${encodeURIComponent(topicName)}`,
    url.origin,
  ).toString();
  const pageTitle = `${title} | BongoraBD`;
  const description = descriptionText.slice(0, 170);
  const structuredData =
    topicName === "faq"
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          name: title,
          url: canonicalUrl,
          description: descriptionText,
          mainEntity: paragraphs.map((entry) => {
            if (typeof entry === "string") {
              throw new TypeError("FAQ content is invalid");
            }
            return {
              "@type": "Question",
              name: entry.question,
              acceptedAnswer: {
                "@type": "Answer",
                text: entry.answer,
              },
            };
          }),
        }
      : {
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: title,
          url: canonicalUrl,
          description: descriptionText,
        };
  const structuredDataJson = JSON.stringify(structuredData).replace(
    /</g,
    "\\u003c",
  );
  const nav = Object.entries(INFO_TITLES)
    .map(
      ([name, label]) =>
        `<a href="/info.html?topic=${name}"${name === topicName ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a>`,
    )
    .join("");
  const direction = language === "ar" ? "rtl" : "ltr";
  const html = `<!doctype html>
<html lang="${language}" dir="${direction}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#123d32">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="robots" content="index,follow">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="BongoraBD">
  <meta property="og:locale" content="${language}_BD">
  <meta property="og:title" content="${escapeHtml(pageTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <script type="application/ld+json">${structuredDataJson}</script>
  <style>
    :root{font-family:system-ui,-apple-system,"Noto Sans Bengali","Segoe UI",sans-serif;color:#17352f;background:#f5f8f6}
    *{box-sizing:border-box}body{margin:0}a{color:#17644f}a:focus-visible{outline:3px solid #e08b36;outline-offset:3px}
    header{background:#123d32;color:#fff;padding:1rem max(1rem,calc((100% - 68rem)/2));display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap}
    header a{color:inherit;text-decoration:none;font-weight:750}header nav{display:flex;gap:.8rem;flex-wrap:wrap}header nav a{padding:.35rem .5rem;border-radius:.4rem}header nav a[aria-current="page"]{background:#ffffff24}
    main{max-width:68rem;margin:auto;padding:clamp(1rem,4vw,2.5rem) 1rem 4rem}.crumb{font-size:.85rem;color:#647773}.heading{display:flex;justify-content:space-between;align-items:end;gap:1rem;flex-wrap:wrap;margin:1rem 0 1.5rem}
    .eyebrow{font-size:.8rem;letter-spacing:.08em;color:#17644f;font-weight:750}h1{font-size:clamp(2rem,5vw,3rem);margin:.35rem 0}
    .layout{display:grid;grid-template-columns: minmax(12rem,.7fr) minmax(0,1.8fr);gap:1rem;align-items:start}.topics,.article{background:#fff;border:1px solid #dce7e1;border-radius:1rem;padding:1.2rem}
    .topics h2{font-size:1rem;margin:0 0 .7rem}.topics nav{display:grid;gap:.25rem}.topics a{padding:.5rem;border-radius:.45rem}.topics a[aria-current="page"]{background:#e5f5ef;font-weight:750}
    article{line-height:1.8}article p{margin:0 0 1rem;white-space:pre-line}.faq-item{border-bottom:1px solid #e0e9e5;padding:.8rem 0}.faq-item:last-child{border:0}.faq-item summary{font-weight:750;cursor:pointer}.faq-item p{margin:.5rem 0 0}
    footer{text-align:center;border-top:1px solid #e0e9e5;padding:1.3rem;color:#647773}
    @media(max-width:680px){.layout{grid-template-columns:1fr}header{align-items:flex-start;flex-direction:column}}
  </style>
</head>
<body>
  <header><a href="/">◈ BONGORABD</a><nav aria-label="Main navigation"><a href="/">Home</a><a href="/category.html">Categories</a><a href="/products.html">All products</a></nav></header>
  <main>
    <div class="crumb"><a href="/">Home</a> / Help &amp; Information</div>
    <div class="heading"><div><p class="eyebrow">BONGORABD / HELP &amp; INFORMATION</p><h1>${escapeHtml(title)}</h1></div><a href="/products.html">Browse products</a></div>
    <div class="layout"><aside class="topics"><h2>Browse help topics</h2><nav aria-label="Help topics">${nav}</nav></aside><article class="article">${content}</article></div>
  </main>
  <footer>© BongoraBD · Public information</footer>
</body>
</html>`;
  return htmlResponse(request, 200, html);
}

async function renderJournalIndex(
  request: Request,
  db: D1Database,
  url: URL,
): Promise<Response> {
  validateSearchParams(
    url.searchParams,
    new Set(["page"]),
    "Unknown or duplicate journal filter",
  );
  const rawPage = url.searchParams.get("page") ?? "1";
  if (!/^[1-9]\d*$/.test(rawPage)) throw new TypeError("Invalid page");
  const page = Number(rawPage);
  if (!Number.isSafeInteger(page)) throw new TypeError("Invalid page");
  const totalRow = await db
    .prepare("SELECT COUNT(*) AS count FROM catalog_articles")
    .first<{ count: number }>();
  if (!totalRow) throw new Error("Journal count unavailable");
  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(totalRow.count / pageSize));
  if (page > pages) throw new RangeError("Page not found");
  const articleRows = await db
    .prepare(
      `SELECT record_id, title, body, slug, published_at
       FROM catalog_articles ORDER BY record_id DESC LIMIT ? OFFSET ?`,
    )
    .bind(pageSize, (page - 1) * pageSize)
    .all<CatalogArticle>();
  const canonicalPath = `/journal.html${page > 1 ? `?page=${page}` : ""}`;
  const canonicalUrl = new URL(canonicalPath, url.origin).toString();
  const cards = articleRows.results.length
    ? articleRows.results
        .map((article) => {
          const articlePath = `/journal/${article.record_id}/${encodeURIComponent(article.slug)}`;
          return `<article class="article-card"><p class="date">${escapeHtml(article.published_at)}</p><h2><a href="${escapeHtml(articlePath)}">${escapeHtml(article.title)}</a></h2><p>${escapeHtml(article.body.slice(0, 180))}</p><a class="read" href="${escapeHtml(articlePath)}">Read article →</a></article>`;
        })
        .join("")
    : `<p class="empty">No published articles yet.</p>`;
  const pagination =
    pages > 1
      ? `<nav class="pagination" aria-label="Journal pages">${page > 1 ? `<a href="/journal.html?page=${page - 1}">Previous</a>` : ""}<span aria-current="page">Page ${page} of ${pages}</span>${page < pages ? `<a href="/journal.html?page=${page + 1}">Next</a>` : ""}</nav>`
      : "";
  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    headline: "BongoraBD Journal",
    url: canonicalUrl,
    publisher: {
      "@type": "Organization",
      name: "BongoraBD",
      url: url.origin,
    },
  }).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>BongoraBD Journal | Stories &amp; Guides</title>
<meta name="description" content="Stories, guides and marketplace news from BongoraBD.">
<meta name="robots" content="index,follow">
<link rel="canonical" href="${escapeHtml(canonicalUrl)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="BongoraBD">
<meta property="og:locale" content="bn_BD"><meta property="og:title" content="BongoraBD Journal | Stories &amp; Guides">
<meta property="og:description" content="Stories, guides and marketplace news from BongoraBD.">
<meta property="og:url" content="${escapeHtml(canonicalUrl)}">
<script type="application/ld+json">${structuredData}</script>
<style>
:root{font-family:system-ui,-apple-system,"Noto Sans Bengali","Segoe UI",sans-serif;color:#17352f;background:#f5f8f6}*{box-sizing:border-box}body{margin:0}a{color:#17644f}a:focus-visible{outline:3px solid #e08b36;outline-offset:3px}
header{background:#123d32;color:#fff;padding:1rem max(1rem,calc((100% - 68rem)/2))}header a{color:inherit;text-decoration:none;font-weight:800}main{max-width:68rem;margin:auto;padding:clamp(1rem,4vw,2.5rem) 1rem 4rem}
.eyebrow{font-size:.8rem;letter-spacing:.08em;color:#17644f;font-weight:750}h1{font-size:clamp(2rem,5vw,3rem);margin:.35rem 0}.lead{max-width:45rem;line-height:1.75;color:#53655e}
.articles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:1rem;margin:1.5rem 0}.article-card{padding:1.25rem;background:#fff;border:1px solid #dce7e1;border-radius:1rem}.article-card h2{line-height:1.3}.article-card h2 a{text-decoration:none}.date{font-size:.82rem;color:#647773}.read{font-weight:750}
.empty{padding:1.5rem;background:#fff;border-radius:.8rem;color:#53655e}.pagination{display:flex;justify-content:center;align-items:center;gap:1rem;margin:2rem 0}.pagination a{padding:.65rem 1rem;border-radius:.65rem;background:#fff;border:1px solid #cfddd5;text-decoration:none}
footer{text-align:center;border-top:1px solid #e0e9e5;padding:1.3rem;color:#647773}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
</style></head>
<body><header><a href="/">◈ BONGORABD</a><nav aria-label="Main navigation"><a href="/category.html">Categories</a> · <a href="/products.html">All products</a></nav></header>
<main><p class="eyebrow">BONGORABD / STORIES &amp; GUIDES</p><h1>BongoraBD Journal</h1><p class="lead">Stories, guides and marketplace news from BongoraBD.</p><section class="articles" aria-label="Published articles">${cards}</section>${pagination}</main>
<footer>© BongoraBD · Public journal</footer></body></html>`;
  return htmlResponse(request, 200, html);
}

async function renderJournalArticle(
  request: Request,
  db: D1Database,
  url: URL,
): Promise<Response> {
  if (url.search) throw new TypeError("Unknown article filter");
  const match = /^\/journal\/([1-9]\d{0,12})\/([^/]+)$/.exec(url.pathname);
  if (!match) return productPageError(request, 404, "Article not found");
  const recordId = boundedIdentifier(match[1]);
  if (!recordId) return productPageError(request, 404, "Article not found");
  let requestedSlug: string;
  try {
    requestedSlug = decodeURIComponent(match[2]);
  } catch {
    return productPageError(request, 400, "Invalid article URL");
  }
  const article = await db
    .prepare(
      `SELECT record_id, title, body, slug, published_at
       FROM catalog_articles WHERE record_id = ?`,
    )
    .bind(recordId)
    .first<CatalogArticle>();
  if (!article) return productPageError(request, 404, "Article not found");
  const canonicalPath = `/journal/${article.record_id}/${encodeURIComponent(article.slug)}`;
  if (url.pathname !== canonicalPath) {
    const historical = await db
      .prepare(
        `SELECT 1 FROM catalog_article_slug_history
         WHERE record_id = ? AND slug = ?`,
      )
      .bind(recordId, requestedSlug)
      .first<{ 1: number }>();
    if (requestedSlug !== article.slug && !historical) {
      return productPageError(request, 404, "Article not found");
    }
    return new Response(null, {
      status: 301,
      headers: {
        "Cache-Control": "no-store",
        Location: new URL(canonicalPath, url.origin).toString(),
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  const canonicalUrl = new URL(canonicalPath, url.origin).toString();
  const description = article.body.slice(0, 170);
  const paragraphs = article.body
    .split(/\r?\n/)
    .filter((paragraph) => paragraph.trim())
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("");
  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    url: canonicalUrl,
    datePublished: article.published_at,
    dateModified: article.published_at,
    articleBody: article.body,
    publisher: { "@type": "Organization", name: "BongoraBD", url: url.origin },
  }).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(article.title)} | BongoraBD</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="robots" content="index,follow"><link rel="canonical" href="${escapeHtml(canonicalUrl)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="BongoraBD">
<meta property="og:locale" content="bn_BD"><meta property="og:title" content="${escapeHtml(article.title)}">
<meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(canonicalUrl)}">
<script type="application/ld+json">${structuredData}</script>
<style>
:root{font-family:system-ui,-apple-system,"Noto Sans Bengali","Segoe UI",sans-serif;color:#17352f;background:#f5f8f6}*{box-sizing:border-box}body{margin:0}a{color:#17644f}a:focus-visible{outline:3px solid #e08b36;outline-offset:3px}
header{background:#123d32;color:#fff;padding:1rem max(1rem,calc((100% - 68rem)/2))}header a{color:inherit;text-decoration:none;font-weight:800}main{width:min(54rem,calc(100% - 2rem));margin:auto;padding:2rem 0 4rem}
.breadcrumb{font-size:.9rem}.article{margin-top:1.5rem;padding:clamp(1.25rem,4vw,2.5rem);border:1px solid #dce7e1;border-radius:1rem;background:#fff;line-height:1.85}.article h1{font-size:clamp(2rem,5vw,3rem);line-height:1.2}.article p{white-space:pre-line}.date{color:#647773;font-size:.88rem}
footer{text-align:center;border-top:1px solid #e0e9e5;padding:1.3rem;color:#647773}
</style></head>
<body><header><a href="/">◈ BONGORABD</a></header><main><nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/journal.html">Journal</a> / ${escapeHtml(article.title)}</nav>
<article class="article"><p class="date">${escapeHtml(article.published_at)}</p><h1>${escapeHtml(article.title)}</h1>${paragraphs}</article></main>
<footer><a href="/journal.html">Back to BongoraBD Journal</a></footer></body></html>`;
  return htmlResponse(request, 200, html);
}

function renderSupportCenter(request: Request): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#123d32">
  <title>Help &amp; Support | BongoraBD</title>
  <meta name="description" content="Find BongoraBD shopping, delivery, returns and privacy guidance.">
  <meta name="robots" content="index,follow">
  <link rel="canonical" href="${escapeHtml(new URL("/service-center.html", new URL(request.url).origin).toString())}">
  <style>
    :root{font-family:system-ui,-apple-system,"Noto Sans Bengali","Segoe UI",sans-serif;color:#17352f;background:#f5f8f6}
    *{box-sizing:border-box}body{margin:0}a{color:#17644f}a:focus-visible{outline:3px solid #e08b36;outline-offset:3px}
    header{background:#123d32;color:#fff;padding:1rem max(1rem,calc((100% - 68rem)/2))}header a{color:inherit;text-decoration:none;font-weight:800}
    main{max-width:68rem;margin:auto;padding:clamp(1rem,4vw,2.5rem) 1rem 4rem}.eyebrow{font-size:.8rem;letter-spacing:.08em;color:#17644f;font-weight:750}
    h1{font-size:clamp(2rem,5vw,3rem);margin:.35rem 0}.lead{max-width:45rem;line-height:1.75;color:#53655e}
    .notice{margin:1.4rem 0;padding:1rem 1.2rem;border:1px solid #e8c98d;border-radius:.85rem;background:#fff8e9;line-height:1.65}
    .topics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:.9rem;margin:1.5rem 0}
    .topic{display:block;padding:1.2rem;background:#fff;border:1px solid #dce7e1;border-radius:1rem;text-decoration:none}
    .topic:hover{border-color:#17644f}.topic strong{display:block;margin-bottom:.35rem}.topic span{font-size:.9rem;line-height:1.6;color:#53655e}
    .actions{display:flex;gap:.8rem;flex-wrap:wrap;margin-top:1.5rem}.actions a{display:inline-block;padding:.75rem 1rem;border-radius:.65rem;background:#123d32;color:#fff;text-decoration:none;font-weight:700}
    .actions a+a{background:#e5f5ef;color:#123d32}footer{text-align:center;border-top:1px solid #e0e9e5;padding:1.3rem;color:#647773}
  </style>
</head>
<body>
  <header><a href="/">◈ BONGORABD</a></header>
  <main>
    <p class="eyebrow">BONGORABD / SUPPORT</p>
    <h1>Help &amp; Support</h1>
    <p class="lead">Browse help articles for shopping, delivery, returns, privacy and marketplace policies.</p>
    <p class="notice" role="status"><strong>Staging notice:</strong> signed-in customers can create support, refund and dispute requests in the staging inbox. Email delivery and external messaging are not connected.</p>
    <section class="topics" aria-label="Help topics">
      <a class="topic" href="/info.html?topic=faq"><strong>Frequently Asked Questions</strong><span>Answers about orders, payments, cancellation and refunds.</span></a>
      <a class="topic" href="/info.html?topic=buy"><strong>How to buy</strong><span>Learn how browsing and ordering work in the existing marketplace.</span></a>
      <a class="topic" href="/info.html?topic=shipping"><strong>Shipping Policy</strong><span>Read delivery zones, charges and shipment guidance.</span></a>
      <a class="topic" href="/info.html?topic=returns"><strong>Returns &amp; Refunds</strong><span>Review current return, refund and dispute information.</span></a>
      <a class="topic" href="/info.html?topic=privacy"><strong>Privacy &amp; Data</strong><span>Understand account data and privacy practices.</span></a>
      <a class="topic" href="/info.html?topic=terms"><strong>Terms &amp; Policies</strong><span>Review current marketplace terms and policies.</span></a>
    </section>
    <div class="actions"><a href="/support-inbox-staging.html">Open support inbox</a><a href="/products.html">Browse products</a><a href="/">Return home</a></div>
  </main>
  <footer>© BongoraBD · Staging support inbox</footer>
</body>
</html>`;
  return htmlResponse(request, 200, html);
}

function xmlEscape(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&apos;",
    };
    return entities[character];
  });
}

function xmlResponse(request: Request, status: number, body: string): Response {
  return new Response(request.method === "HEAD" ? null : body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/xml; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function renderSitemap(
  request: Request,
  db: D1Database,
  url: URL,
): Promise<Response> {
  const pageValues = url.searchParams.getAll("page");
  let hasUnknownParameter = false;
  url.searchParams.forEach((_value, key) => {
    if (key !== "page") hasUnknownParameter = true;
  });
  if (
    hasUnknownParameter ||
    pageValues.length > 1 ||
    (url.pathname !== "/sitemap-products.xml" &&
      url.pathname !== "/sitemap-journal.xml" &&
      pageValues.length > 0) ||
    (pageValues.length === 1 && !/^[1-9]\d*$/.test(pageValues[0]))
  ) {
    return xmlResponse(
      request,
      404,
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
    );
  }
  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS count FROM catalog_products AS p
       JOIN catalog_stores AS s ON s.id = p.store_id
       WHERE p.status = 'approved' AND s.active = 1`,
    )
    .first<{ count: number }>();
  if (!countRow) throw new Error("Sitemap product count unavailable");
  const articleCountRow = await db
    .prepare("SELECT COUNT(*) AS count FROM catalog_articles")
    .first<{ count: number }>();
  if (!articleCountRow) throw new Error("Sitemap article count unavailable");
  const pageSize = 1000;
  const totalProductPages = Math.max(1, Math.ceil(countRow.count / pageSize));
  const totalJournalPages = Math.max(
    1,
    Math.ceil(articleCountRow.count / pageSize),
  );
  const page = pageValues.length ? Number(pageValues[0]) : 1;
  const productRoute =
    url.pathname === "/sitemap-products.xml" ||
    (url.pathname === "/sitemap.xml" &&
      articleCountRow.count === 0 &&
      countRow.count <= pageSize);
  const journalRoute = url.pathname === "/sitemap-journal.xml";
  if (
    (productRoute && page > totalProductPages) ||
    (journalRoute && (articleCountRow.count === 0 || page > totalJournalPages))
  ) {
    return xmlResponse(
      request,
      404,
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
    );
  }
  const xmlHeader = '<?xml version="1.0" encoding="UTF-8"?>';
  if (
    url.pathname === "/sitemap.xml" &&
    (countRow.count > pageSize || articleCountRow.count > 0)
  ) {
    const sitemapUrls = [
      `${url.origin}/sitemap-pages.xml`,
      ...(countRow.count > 0
        ? Array.from(
            { length: totalProductPages },
            (_value, index) =>
              `${url.origin}/sitemap-products.xml?page=${index + 1}`,
          )
        : []),
      ...Array.from(
        { length: articleCountRow.count === 0 ? 0 : totalJournalPages },
        (_value, index) =>
          `${url.origin}/sitemap-journal.xml?page=${index + 1}`,
      ),
    ];
    const body =
      xmlHeader +
      '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      sitemapUrls
        .map((item) => `<sitemap><loc>${xmlEscape(item)}</loc></sitemap>`)
        .join("") +
      "</sitemapindex>";
    return xmlResponse(request, 200, body);
  }

  const locations: string[] = [];
  if (
    (url.pathname === "/sitemap.xml" || url.pathname === "/sitemap-pages.xml")
  ) {
    locations.push(
      `${url.origin}/`,
      `${url.origin}/products.html`,
      `${url.origin}/category.html`,
      `${url.origin}/service-center.html`,
      `${url.origin}/journal.html`,
    );
    for (const topic of Object.keys(INFO_TOPICS)) {
      locations.push(
        `${url.origin}/info.html?topic=${encodeURIComponent(topic)}`,
      );
    }
    const categories = await listCategories(db);
    for (const category of categories) {
      locations.push(
        `${url.origin}/category.html?cat=${encodeURIComponent(category.name)}`,
      );
    }
  }
  if (productRoute) {
    const products = await db
      .prepare(
        `SELECT p.id, p.name, p.slug FROM catalog_products AS p
         JOIN catalog_stores AS s ON s.id = p.store_id
         WHERE p.status = 'approved' AND s.active = 1
         ORDER BY p.id LIMIT ? OFFSET ?`,
      )
      .bind(pageSize, (page - 1) * pageSize)
      .all<{ id: number; name: string; slug: string | null }>();
    for (const product of products.results) {
      const slug = product.slug || productSlug(product.name);
      locations.push(
        `${url.origin}/p/${product.id}/${encodeURIComponent(slug)}`,
      );
    }
  }
  if (journalRoute) {
    const articles = await db
      .prepare(
        `SELECT record_id, slug FROM catalog_articles
         ORDER BY record_id DESC LIMIT ? OFFSET ?`,
      )
      .bind(pageSize, (page - 1) * pageSize)
      .all<Pick<CatalogArticle, "record_id" | "slug">>();
    for (const article of articles.results) {
      locations.push(
        `${url.origin}/journal/${article.record_id}/${encodeURIComponent(article.slug)}`,
      );
    }
  }
  const body =
    xmlHeader +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    locations
      .map((item) => `<url><loc>${xmlEscape(item)}</loc></url>`)
      .join("") +
    "</urlset>";
  return xmlResponse(request, 200, body);
}

function renderRobots(request: Request, url: URL): Response {
  const body = `User-agent: *\nDisallow: /api/\nSitemap: ${url.origin}/sitemap.xml\n`;
  return new Response(request.method === "HEAD" ? null : body, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function htmlResponse(
  request: Request,
  status: number,
  body: string,
  headers = new Headers(),
): Response {
  headers.set("Cache-Control", "no-store");
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(request.method === "HEAD" ? null : body, {
    status,
    headers,
  });
}

function brandedNotFound(request: Request): Response {
  return htmlResponse(
    request,
    404,
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>Page not found | BongoraBD</title>
  <style>
    :root{font-family:system-ui,sans-serif;color:#17352f;background:#f5f8f6}*{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:flex;flex-direction:column}header,footer{padding:1.2rem max(1rem,calc((100% - 68rem)/2));background:#123d32;color:#fff}
    header a,footer a{color:inherit}main{width:min(42rem,calc(100% - 2rem));margin:auto;padding:2rem 0}.card{background:#fff;border:1px solid #dce7e1;border-radius:1.2rem;padding:clamp(1.5rem,5vw,3rem)}
    .code{font-size:4rem;font-weight:850;color:#087e70;margin:0}h1{font-size:clamp(1.8rem,5vw,2.6rem);margin:.5rem 0}p{line-height:1.7;color:#52655e}
    .actions{display:flex;gap:.8rem;flex-wrap:wrap;margin-top:1.5rem}.actions a{padding:.75rem 1rem;border-radius:.65rem;background:#123d32;color:#fff;text-decoration:none;font-weight:700}.actions a+ a{background:#e5f5ef;color:#123d32}
    a:focus-visible{outline:3px solid #e08b36;outline-offset:3px}
  </style>
</head>
<body>
  <header><a href="/" aria-label="BongoraBD home">bongorabd.</a></header>
  <main><section class="card" aria-labelledby="not-found-title">
    <p class="code" aria-hidden="true">404</p><p>BONGORABD / 404</p>
    <h1 id="not-found-title">This page wandered off.</h1>
    <p>The link may be incorrect or the page may have moved. Let's get you back to browsing.</p>
    <div class="actions"><a href="/">Home</a><a href="/products.html">Browse products</a></div>
  </section></main>
  <footer><a href="/info.html?topic=faq">Frequently Asked Questions</a></footer>
</body>
</html>`,
  );
}

function productPageError(
  request: Request,
  status: number,
  message: string,
): Response {
  return htmlResponse(
    request,
    status,
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>${status}</title><main><h1>${status}</h1><p>${escapeHtml(message)}</p></main></html>`,
  );
}

function productPageQuery(
  url: URL,
  variants: CatalogVariant[],
): { suffix: string; selectedVariant?: CatalogVariant } {
  const variantValues = url.searchParams.getAll("variant");
  if (variantValues.length > 1) throw new TypeError("Invalid variant");

  let selectedVariant: CatalogVariant | undefined;
  if (variantValues.length === 1) {
    const raw = variantValues[0];
    if (!/^[1-9]\d{0,12}$/.test(raw)) {
      throw new TypeError("Invalid variant");
    }
    const variantId = Number(raw);
    if (!Number.isSafeInteger(variantId)) {
      throw new TypeError("Invalid variant");
    }
    selectedVariant = variants.find((variant) => variant.id === variantId);
    if (!selectedVariant) throw new RangeError("Variant not found");
  }

  const safeQuery = new URLSearchParams();
  if (selectedVariant) safeQuery.set("variant", String(selectedVariant.id));
  for (const key of [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
  ]) {
    const values = url.searchParams.getAll(key);
    if (values.length > 1 || (values[0]?.length ?? 0) > 120) {
      throw new TypeError("Invalid campaign parameter");
    }
    if (values.length === 1) safeQuery.set(key, values[0]);
  }
  const query = safeQuery.toString();
  return { suffix: query ? `?${query}` : "", selectedVariant };
}

async function renderProductPage(
  request: Request,
  db: D1Database,
  url: URL,
  mediaEnabled: boolean,
): Promise<Response> {
  const match = /^\/p\/(\d+)\/([^/]+)$/.exec(url.pathname);
  if (!match) return productPageError(request, 404, "Product not found");
  const id = boundedIdentifier(match[1]);
  if (!id) return productPageError(request, 404, "Product not found");

  let requestedSlug: string;
  try {
    requestedSlug = decodeURIComponent(match[2]);
  } catch {
    return productPageError(request, 400, "Invalid product URL");
  }

  const product = await getProduct(db, id);
  if (!product) return productPageError(request, 404, "Product not found");
  const options = await productOptions(db, id);
  const query = productPageQuery(url, options.variants);
  const metadata = await getProductMetadata(
    db,
    id,
    query.selectedVariant?.id,
  );

  const canonicalUrl = new URL(metadata.canonical_path, url.origin).toString();
  const canonicalSlug = decodeURIComponent(
    metadata.canonical_path.slice(`/p/${id}/`.length),
  );
  if (requestedSlug !== canonicalSlug) {
    const oldSlug = await db
      .prepare(
        `SELECT 1 FROM catalog_slug_history WHERE product_id = ? AND slug = ?`,
      )
      .bind(id, requestedSlug)
      .first<{ 1: number }>();
    if (!oldSlug) return productPageError(request, 404, "Product not found");
    return new Response(null, {
      status: 301,
      headers: {
        Location: `${canonicalUrl}${query.suffix}`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const visiblePrice =
    query.selectedVariant?.price_paisa ??
    Math.min(
      product.price_paisa,
      ...options.variants.map((variant) => variant.price_paisa),
    );
  const visibleStock = query.selectedVariant?.stock ?? product.stock;
  const variantMarkup = options.variants.length
    ? `<section aria-labelledby="variant-heading"><h2 id="variant-heading">Options</h2><ul class="variants">${options.variants
        .map((variant) => {
          const label =
            [variant.size, variant.color, variant.model].filter(Boolean).join(" · ") ||
            variant.sku;
          const selected =
            query.selectedVariant?.id === variant.id ? " aria-current=\"true\"" : "";
          const variantUrl = `${metadata.canonical_path}?variant=${variant.id}`;
          return `<li${selected}><a href="${escapeHtml(variantUrl)}">${escapeHtml(label)}</a><strong>৳${(variant.price_paisa / 100).toFixed(2)}</strong><span>${variant.stock} available</span></li>`;
        })
        .join("")}</ul></section>`
    : "";
  const structuredData: ProductStructuredData = {
    ...metadata.structured_data,
    "@id": `${canonicalUrl}#product`,
    url: canonicalUrl,
    offers: Array.isArray(metadata.structured_data.offers)
      ? metadata.structured_data.offers.map((offer) => ({
          ...offer,
          url: canonicalUrl,
        } satisfies ProductOffer))
      : { ...metadata.structured_data.offers, url: canonicalUrl },
  };
  const imagePath = mediaEnabled ? metadata.open_graph.image_path : null;
  const imageUrl = imagePath
    ? new URL(imagePath, url.origin).toString()
    : null;
  if (imageUrl && structuredData.image) {
    structuredData.image = structuredData.image.map((path) =>
      new URL(path, url.origin).toString(),
    );
  } else {
    delete structuredData.image;
  }
  const jsonLd = JSON.stringify(structuredData).replace(/</g, "\\u003c");
  const escapedTitle = escapeHtml(metadata.title);
  const escapedDescription = escapeHtml(metadata.description);
  const escapedCanonicalUrl = escapeHtml(canonicalUrl);
  const productName = escapeHtml(product.name);
  const imageMarkup = imageUrl
    ? `<img class="product-image" src="${escapeHtml(imageUrl)}" alt="${productName}">`
    : `<div class="photo-placeholder" role="img" aria-label="Product image not available in staging">Product image pending media staging</div>`;
  const openGraphImage = imageUrl
    ? `<meta property="og:image" content="${escapeHtml(imageUrl)}"><meta property="og:image:alt" content="${productName}">`
    : "";
  const rating = metadata.structured_data.aggregateRating;
  const ratingMarkup = rating
    ? `<p class="muted">${rating.ratingValue.toFixed(2)} / 5 · ${rating.reviewCount} ${rating.reviewCount === 1 ? "review" : "reviews"}</p>`
    : "";
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapedTitle}</title>
  <meta name="description" content="${escapedDescription}">
  <meta name="robots" content="${metadata.robots}">
  <link rel="canonical" href="${escapedCanonicalUrl}">
  <meta property="og:type" content="product">
  <meta property="og:site_name" content="BongoraBD">
  <meta property="og:locale" content="bn_BD">
  <meta property="og:title" content="${escapedTitle}">
  <meta property="og:description" content="${escapedDescription}">
  <meta property="og:url" content="${escapedCanonicalUrl}">
  ${openGraphImage}
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${escapedTitle}">
  <meta name="twitter:description" content="${escapedDescription}">
  <script type="application/ld+json">${jsonLd}</script>
  <style>
    :root{font-family:system-ui,sans-serif;color:#14251f;background:#f4f7f5}
    *{box-sizing:border-box}body{margin:0}header{background:#123d32;color:#fff;padding:1rem max(1rem,calc((100% - 70rem)/2))}
    header a{color:inherit;text-decoration:none;font-weight:700;letter-spacing:.08em}
    main{max-width:70rem;margin:clamp(1rem,4vw,3rem) auto;padding:0 1rem}
    .card{background:#fff;border:1px solid #dce7e1;border-radius:1.25rem;padding:clamp(1.25rem,4vw,3rem);box-shadow:0 1rem 2.5rem #173d3210}
    .product-image{display:block;width:min(100%,32rem);height:auto;max-height:34rem;object-fit:contain;margin:0 auto 2rem;border-radius:.9rem}
    .photo-placeholder{display:grid;place-items:center;min-height:12rem;margin-bottom:1.5rem;border-radius:.9rem;background:#edf2ef;color:#53655e;text-align:center;padding:1rem}
    .eyebrow{color:#17644f;font-weight:700}.price{font-size:clamp(2rem,6vw,3.5rem);font-weight:800;margin:.5rem 0}
    .muted{color:#53655e}.availability{display:inline-block;padding:.35rem .7rem;border-radius:999px;background:#e7f4ed}
    .variants{list-style:none;padding:0;display:grid;gap:.65rem}.variants li{display:grid;grid-template-columns:1fr auto auto;gap:1rem;align-items:center;padding:.8rem;border:1px solid #dce7e1;border-radius:.75rem}
    a{color:#145c49}a:focus-visible{outline:3px solid #e08b36;outline-offset:3px}
    .notice{margin-top:2rem;padding:1rem;border-left:4px solid #b46a20;background:#fff7eb}
    @media(max-width:540px){.variants li{grid-template-columns:1fr auto}.variants li span{grid-column:1/-1}}
  </style>
</head>
<body>
  <header><a href="/">BONGORABD</a></header>
  <main>
    <article class="card">
      ${imageMarkup}
      <p class="eyebrow">${escapeHtml(product.category)}</p>
      <h1>${productName}</h1>
      ${ratingMarkup}
      <p class="muted">Sold by ${escapeHtml(product.store_name)}</p>
      <p class="price">৳${(visiblePrice / 100).toFixed(2)}</p>
      <p class="availability">${visibleStock > 0 ? "In stock" : "Out of stock"}</p>
      <p>${escapeHtml(product.description)}</p>
      ${variantMarkup}
      <p class="notice" role="note">Staging preview: checkout and product images are not enabled in this read-only migration.</p>
    </article>
  </main>
</body>
</html>`;
  return htmlResponse(request, 200, html);
}

async function productOptions(
  db: D1Database,
  productId: number,
): Promise<{ images: CatalogImage[]; variants: CatalogVariant[] }> {
  const [images, variants] = await Promise.all([
    db
      .prepare(
        `SELECT id, image_name, position, is_primary, alt
         FROM catalog_images WHERE product_id = ?
         ORDER BY is_primary DESC, position, id`,
      )
      .bind(productId)
      .all<CatalogImage>(),
    db
      .prepare(
        `SELECT id, sku, size, color, model, price_paisa, stock
         FROM catalog_variants WHERE product_id = ? AND active = 1
         ORDER BY id`,
      )
      .bind(productId)
      .all<CatalogVariant>(),
  ]);
  return { images: images.results, variants: variants.results };
}

function validateSearchParams(
  params: URLSearchParams,
  allowed: ReadonlySet<string>,
  message: string,
): void {
  const seen = new Set<string>();
  params.forEach((_value, key) => {
    if (!allowed.has(key) || seen.has(key)) {
      throw new TypeError(message);
    }
    seen.add(key);
  });
}

function catalogFilters(url: URL): CatalogFilters {
  const allowed = new Set([
    "q",
    "min",
    "max",
    "page",
    "sort",
    "stock",
    "cat",
    "brand",
    "color",
    "size",
    "reset",
  ]);
  validateSearchParams(
    url.searchParams,
    allowed,
    "Unknown or duplicate catalog filter",
  );

  if (url.searchParams.get("reset")) {
    return {
      term: "",
      minimum: null,
      maximum: null,
      page: 1,
      sort: "new",
      stockOnly: false,
      category: "",
      brand: "",
      color: "",
      size: "",
    };
  }

  const term = (url.searchParams.get("q") ?? "").trim();
  const category = url.searchParams.get("cat") ?? "";
  const brand = url.searchParams.get("brand") ?? "";
  const color = url.searchParams.get("color") ?? "";
  const size = url.searchParams.get("size") ?? "";
  if ([term, category, brand, color, size].some((value) => value.length > 100)) {
    throw new TypeError("Catalog filter is too long");
  }

  const parsePrice = (key: string): number | null => {
    const raw = url.searchParams.get(key);
    if (!raw) return null;
    if (!/^\d{1,11}(?:\.\d{1,2})?$/.test(raw)) {
      throw new TypeError("Invalid price filter");
    }
    const value = Number(raw) * 100;
    if (!Number.isSafeInteger(value) || value > 1_000_000_000_000) {
      throw new TypeError("Price filter is out of range");
    }
    return value;
  };

  const minimum = parsePrice("min");
  const maximum = parsePrice("max");
  if (minimum !== null && maximum !== null && minimum > maximum) {
    throw new TypeError("Maximum price must be at least the minimum price");
  }

  const rawPage = url.searchParams.get("page") ?? "1";
  if (!/^\d+$/.test(rawPage)) throw new TypeError("Invalid page");
  const page = Number(rawPage);
  if (!Number.isSafeInteger(page) || page < 1 || page > MAX_PAGE) {
    throw new TypeError("Invalid page");
  }

  const sort = url.searchParams.get("sort") ?? "new";
  if (sort !== "new" && sort !== "low" && sort !== "high") {
    throw new TypeError("Invalid sorting option");
  }

  return {
    term,
    minimum,
    maximum,
    page,
    sort,
    stockOnly: ["1", "on", "true"].includes(
      (url.searchParams.get("stock") ?? "").toLowerCase(),
    ),
    category,
    brand,
    color,
    size,
  };
}

async function listCategories(db: D1Database): Promise<CatalogCategory[]> {
  const result = await db
    .prepare(
      `SELECT id, name, description, icon, position, parent_id, image_name
       FROM catalog_categories
       WHERE visible = 1 ORDER BY position, name`,
    )
    .all<CatalogCategory>();
  const categories = result.results;
  const allowed = new Set(categories.map((category) => category.id));
  while (true) {
    const blocked = categories
      .filter(
        (category) =>
          allowed.has(category.id) &&
          category.parent_id !== null &&
          !allowed.has(category.parent_id),
      )
      .map((category) => category.id);
    if (blocked.length === 0) break;
    for (const id of blocked) allowed.delete(id);
  }
  return categories.filter((category) => allowed.has(category.id));
}

async function listCatalogFacets(
  db: D1Database,
): Promise<{ brand: string[]; color: string[]; size: string[] }> {
  const [brands, colors, sizes] = await Promise.all([
    db
      .prepare(
        `SELECT DISTINCT p.brand AS value
         FROM catalog_products AS p
         JOIN catalog_stores AS s ON s.id = p.store_id
         WHERE p.status = 'approved' AND p.brand <> '' AND s.active = 1
         ORDER BY p.brand LIMIT 100`,
      )
      .all<CatalogFacetRow>(),
    db
      .prepare(
        `SELECT DISTINCT v.color AS value
         FROM catalog_variants AS v
         JOIN catalog_products AS p ON p.id = v.product_id
         JOIN catalog_stores AS s ON s.id = p.store_id
         WHERE v.active = 1 AND v.color <> ''
           AND p.status = 'approved' AND s.active = 1
         ORDER BY v.color LIMIT 100`,
      )
      .all<CatalogFacetRow>(),
    db
      .prepare(
        `SELECT DISTINCT v.size AS value
         FROM catalog_variants AS v
         JOIN catalog_products AS p ON p.id = v.product_id
         JOIN catalog_stores AS s ON s.id = p.store_id
         WHERE v.active = 1 AND v.size <> ''
           AND p.status = 'approved' AND s.active = 1
         ORDER BY v.size LIMIT 100`,
      )
      .all<CatalogFacetRow>(),
  ]);
  return {
    brand: brands.results.map((row) => row.value),
    color: colors.results.map((row) => row.value),
    size: sizes.results.map((row) => row.value),
  };
}

async function searchCatalog(
  db: D1Database,
  filters: CatalogFilters,
): Promise<{
  products: CatalogSearchProduct[];
  total: number;
  page: number;
  pages: number;
}> {
  const where = ["p.status = 'approved'", "s.active = 1"];
  const values: Array<string | number> = [];
  const variantWhere = ["v.active = 1"];
  const variantValues: string[] = [];

  if (filters.color) {
    variantWhere.push("v.color = ? COLLATE NOCASE");
    variantValues.push(filters.color);
  }
  if (filters.size) {
    variantWhere.push("v.size = ? COLLATE NOCASE");
    variantValues.push(filters.size);
  }

  const from = `
    FROM catalog_products AS p
    JOIN catalog_stores AS s ON s.id = p.store_id
    LEFT JOIN (
      SELECT v.product_id, MIN(v.price_paisa) AS variant_price,
        SUM(v.stock) AS variant_stock, COUNT(*) AS variant_count
      FROM catalog_variants AS v
      WHERE ${variantWhere.join(" AND ")}
      GROUP BY v.product_id
    ) AS selected_variants ON selected_variants.product_id = p.id
  `;
  const hasVariants =
    "EXISTS (SELECT 1 FROM catalog_variants AS all_variants WHERE all_variants.product_id = p.id)";
  const price =
    `CASE WHEN ${hasVariants} THEN COALESCE(selected_variants.variant_price, p.price_paisa) ` +
    "ELSE p.price_paisa END";
  const availableStock =
    `CASE WHEN ${hasVariants} THEN COALESCE(selected_variants.variant_stock, 0) ` +
    "ELSE p.stock END";

  if (filters.term) {
    const escaped = filters.term.replace(/[\\%_]/g, "\\$&");
    const pattern = `%${escaped}%`;
    where.push(
      `(p.name LIKE ? ESCAPE '\\' COLLATE NOCASE
        OR p.description LIKE ? ESCAPE '\\' COLLATE NOCASE
        OR p.category LIKE ? ESCAPE '\\' COLLATE NOCASE
        OR s.name LIKE ? ESCAPE '\\' COLLATE NOCASE)`,
    );
    values.push(pattern, pattern, pattern, pattern);
  }

  if (filters.brand) {
    where.push("p.brand = ? COLLATE NOCASE");
    values.push(filters.brand);
  }

  if (filters.color || filters.size) {
    where.push("selected_variants.variant_count IS NOT NULL");
  }

  if (filters.category) {
    const categories = await listCategories(db);
    const selected = categories.find(
      (category) => category.name === filters.category,
    );
    if (!selected) throw new RangeError("Unknown category");

    const descendantIds = new Set([selected.id]);
    while (true) {
      const previousSize = descendantIds.size;
      for (const category of categories) {
        if (
          category.parent_id !== null &&
          descendantIds.has(category.parent_id)
        ) {
          descendantIds.add(category.id);
        }
      }
      if (descendantIds.size === previousSize) break;
    }
    const names = categories
      .filter((category) => descendantIds.has(category.id))
      .map((category) => category.name);
    if (names.length === 0) throw new RangeError("Unknown category");
    where.push(`p.category IN (${names.map(() => "?").join(", ")})`);
    values.push(...names);
  }

  if (filters.productIds?.length) {
    where.push(`p.id IN (${filters.productIds.map(() => "?").join(",")})`);
    values.push(...filters.productIds);
  }

  if (filters.minimum !== null) {
    where.push(`${price} >= ?`);
    values.push(filters.minimum);
  }
  if (filters.maximum !== null) {
    where.push(`${price} <= ?`);
    values.push(filters.maximum);
  }
  if (filters.stockOnly) where.push(`${availableStock} > 0`);

  const join = `${from} WHERE ${where.join(" AND ")}`;
  const boundValues = [...variantValues, ...values];
  const count = await db
    .prepare(`SELECT COUNT(*) AS total ${join}`)
    .bind(...boundValues)
    .first<{ total: number }>();
  const total = count?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (filters.page > pages) throw new RangeError("Page not found");

  const orderBy =
    filters.sort === "low"
      ? `${price} ASC, p.id DESC`
      : filters.sort === "high"
        ? `${price} DESC, p.id DESC`
        : "p.id DESC";
  const offset = (filters.page - 1) * PAGE_SIZE;
  const rows = await db
    .prepare(
      `SELECT p.id, p.product_code, p.name, p.category, p.description, p.slug,
        ${price} AS browse_price_paisa, ${availableStock} AS available_stock,
        p.price_paisa, p.stock, p.image_name,
        s.id AS store_id, s.name AS store_name, s.seller_code
       ${join}
       ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    )
    .bind(...boundValues, PAGE_SIZE, offset)
    .all<CatalogSearchProduct>();
  return { products: rows.results, total, page: filters.page, pages };
}

function boundedIdentifier(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

async function getStorefront(
  db: D1Database,
  url: URL,
): Promise<{
  store: CatalogStore;
  products: CatalogStorefrontProduct[];
  total: number;
  page: number;
  pages: number;
  categories: string[];
  reviews: { reviews: CatalogReview[]; count: number; average: number };
}> {
  const allowed = new Set(["id", "page", "q", "category", "sort"]);
  validateSearchParams(
    url.searchParams,
    allowed,
    "Unknown or duplicate store filter",
  );

  const storeId = boundedIdentifier(url.searchParams.get("id"));
  if (!storeId) throw new TypeError("Invalid store");
  const rawPage = url.searchParams.get("page") ?? "1";
  if (!/^\d+$/.test(rawPage)) throw new TypeError("Invalid page");
  const page = Math.max(1, Math.min(MAX_PAGE, Number(rawPage)));
  if (!Number.isSafeInteger(page)) throw new TypeError("Invalid page");

  const term = url.searchParams.get("q") ?? "";
  const category = url.searchParams.get("category") ?? "";
  if (term.length > 100 || category.length > 90) {
    throw new TypeError("Store filter is too long");
  }
  const requestedSort = url.searchParams.get("sort") ?? "new";
  if (
    requestedSort !== "new" &&
    requestedSort !== "low" &&
    requestedSort !== "high"
  ) {
    throw new TypeError("Invalid sorting option");
  }
  const sort = requestedSort;

  const store = await db
    .prepare(
      `SELECT id, name, seller_code, category, about, created_at, avatar, banner
       FROM catalog_stores WHERE id = ? AND active = 1`,
    )
    .bind(storeId)
    .first<CatalogStore>();
  if (!store) throw new RangeError("Store not found");

  const where = ["p.store_id = ?", "p.status = 'approved'", "s.active = 1"];
  const values: Array<string | number> = [storeId];
  if (term) {
    const pattern = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
    where.push(
      `(p.name LIKE ? ESCAPE '\\' COLLATE NOCASE
        OR p.description LIKE ? ESCAPE '\\' COLLATE NOCASE)`,
    );
    values.push(pattern, pattern);
  }
  if (category) {
    where.push("p.category = ? COLLATE NOCASE");
    values.push(category);
  }

  const from = `FROM catalog_products AS p
    JOIN catalog_stores AS s ON s.id = p.store_id
    WHERE ${where.join(" AND ")}`;
  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS total ${from}`)
    .bind(...values)
    .first<{ total: number }>();
  const total = totalRow?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const orderBy =
    sort === "low"
      ? "p.price_paisa ASC, p.id"
      : sort === "high"
        ? "p.price_paisa DESC, p.id"
        : "p.id DESC";
  const productRows = await db
    .prepare(
      `SELECT p.id, p.product_code, p.name, p.category, p.price_paisa, p.slug,
        p.stock, p.image_name, s.id AS store_id, s.name AS store_name,
        s.seller_code
       ${from}
       ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    )
    .bind(...values, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all<CatalogStorefrontProduct>();

  const categoryRows = await db
    .prepare(
      `SELECT DISTINCT category FROM catalog_products
       WHERE store_id = ? AND status = 'approved' ORDER BY category`,
    )
    .bind(storeId)
    .all<{ category: string }>();

  const [reviews, stats] = await Promise.all([
    db
      .prepare(
        `SELECT id, fullname, rating, body, created_at, 0 AS can_delete
         FROM catalog_reviews
         WHERE target_type = 'seller' AND target_id = ? AND deleted_at IS NULL
         ORDER BY id DESC LIMIT 100`,
      )
      .bind(storeId)
      .all<CatalogReview>(),
    db
      .prepare(
        `SELECT COUNT(*) AS count, COALESCE(AVG(rating), 0) AS average
         FROM catalog_reviews
         WHERE target_type = 'seller' AND target_id = ? AND deleted_at IS NULL`,
      )
      .bind(storeId)
      .first<{ count: number; average: number }>(),
  ]);
  return {
    store,
    products: productRows.results,
    total,
    page,
    pages,
    categories: categoryRows.results.map((row) => row.category),
    reviews: {
      reviews: reviews.results.map((review) => ({
        ...review,
        can_delete: false,
      })),
      count: stats?.count ?? 0,
      average: stats?.average ?? 0,
    },
  };
}

async function renderStorefrontPage(
  request: Request,
  db: D1Database,
  url: URL,
  mediaEnabled: boolean,
): Promise<Response> {
  const data = await getStorefront(db, url);
  const storePath = `/store.html?id=${data.store.id}`;
  const canonicalUrl = new URL(storePath, url.origin).toString();
  const filtered = Boolean(
    url.searchParams.get("q") ||
      url.searchParams.get("category") ||
      Number(url.searchParams.get("page") ?? "1") > 1 ||
      (url.searchParams.get("sort") ?? "new") !== "new",
  );
  const title = `${data.store.name} | BongoraBD`;
  const description =
    data.store.about.slice(0, 280) ||
    `Browse approved products from ${data.store.name} on BongoraBD.`;
  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  const products = data.products.length
    ? data.products
        .map((product) => {
          const slug = product.slug || productSlug(product.name);
          const productPath = `/p/${product.id}/${encodeURIComponent(slug)}`;
          const image =
            mediaEnabled && product.image_name
              ? `<img loading="lazy" src="/uploads/${encodeURIComponent(product.image_name)}" alt="${escapeHtml(product.name)}">`
              : `<span class="placeholder" aria-hidden="true">◈</span>`;
          return `<article class="product"><a class="image" href="${escapeHtml(productPath)}">${image}</a><div class="copy"><p class="category">${escapeHtml(product.category)}</p><h2><a href="${escapeHtml(productPath)}">${escapeHtml(product.name)}</a></h2><p class="price">৳${formatPrice(product.price_paisa)}</p><p>${product.stock > 0 ? "In stock" : "Out of stock"}</p></div></article>`;
        })
        .join("")
    : `<p class="empty">No matching products found.</p>`;
  const categories = data.categories
    .map(
      (category) =>
        `<a class="chip${url.searchParams.get("category") === category ? " selected" : ""}" href="${escapeHtml(`${storePath}&category=${encodeURIComponent(category)}`)}">${escapeHtml(category)}</a>`,
    )
    .join("");
  const reviews = data.reviews.reviews.length
    ? data.reviews.reviews
        .map(
          (review) =>
            `<article class="review"><p class="stars" aria-label="${review.rating} out of 5 stars">${"★".repeat(review.rating)}${"☆".repeat(5 - review.rating)}</p><p>${escapeHtml(review.body)}</p><p class="reviewer">${escapeHtml(review.fullname)} · ${escapeHtml(review.created_at.slice(0, 10))}</p></article>`,
        )
        .join("")
    : `<p class="empty">No reviews yet.</p>`;
  const pageLink = (page: number): string => {
    const params = new URLSearchParams({ id: String(data.store.id) });
    const query = url.searchParams.get("q");
    const category = url.searchParams.get("category");
    const sort = url.searchParams.get("sort");
    if (query) params.set("q", query);
    if (category) params.set("category", category);
    if (sort) params.set("sort", sort);
    params.set("page", String(page));
    return `/store.html?${params}`;
  };
  const pagination =
    data.pages > 1
      ? `<nav class="pagination" aria-label="Store products">${data.page > 1 ? `<a href="${escapeHtml(pageLink(data.page - 1))}">Previous</a>` : ""}<span aria-current="page">Page ${data.page} of ${data.pages}</span>${data.page < data.pages ? `<a href="${escapeHtml(pageLink(data.page + 1))}">Next</a>` : ""}</nav>`
      : "";
  const avatar =
    mediaEnabled && data.store.avatar
      ? `<img src="/uploads/${encodeURIComponent(data.store.avatar)}" alt="">`
      : `<span aria-hidden="true">◈</span>`;
  const banner =
    mediaEnabled && data.store.banner
      ? `<img class="banner" src="/uploads/${encodeURIComponent(data.store.banner)}" alt="">`
      : "";
  const schema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Store",
    name: data.store.name,
    description,
    url: canonicalUrl,
    aggregateRating:
      data.reviews.count > 0
        ? {
            "@type": "AggregateRating",
            ratingValue: Number(data.reviews.average.toFixed(2)),
            reviewCount: data.reviews.count,
            bestRating: 5,
            worstRating: 1,
          }
        : undefined,
  }).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#123d32"><title>${safeTitle}</title>
<meta name="description" content="${safeDescription}">
<meta name="robots" content="${filtered ? "noindex,follow" : "index,follow"}">
<link rel="canonical" href="${escapeHtml(canonicalUrl)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="BongoraBD">
<meta property="og:title" content="${safeTitle}"><meta property="og:description" content="${safeDescription}">
<meta property="og:url" content="${escapeHtml(canonicalUrl)}">
<script type="application/ld+json">${schema}</script>
<style>
:root{font-family:system-ui,sans-serif;color:#14251f;background:#f4f7f5}*{box-sizing:border-box}body{margin:0}a{color:#145c49}a:focus-visible,input:focus-visible,button:focus-visible{outline:3px solid #e08b36;outline-offset:3px}
header{background:#123d32;color:#fff;padding:1rem max(1rem,calc((100% - 74rem)/2))}header a{color:inherit;text-decoration:none;font-weight:750}
main{max-width:74rem;margin:0 auto;padding:1.5rem 1rem 4rem}.banner{width:100%;height:clamp(120px,24vw,280px);object-fit:cover;border-radius:1.25rem;background:#dfeae3}
.identity{display:flex;align-items:center;gap:1rem;margin-top:-2rem;padding:0 1rem;position:relative}.avatar{display:grid;place-items:center;flex:none;width:5.5rem;height:5.5rem;border:4px solid #fff;border-radius:50%;background:#e2efe7;color:#17644f;font-size:2rem;overflow:hidden}.avatar img{width:100%;height:100%;object-fit:cover}
h1{font-size:clamp(1.8rem,5vw,2.7rem);margin:.6rem 0}.about{max-width:55rem;color:#53655e;white-space:pre-line}.stats{color:#53655e}.chips{display:flex;flex-wrap:wrap;gap:.55rem;margin:1.2rem 0}.chip{padding:.55rem .85rem;border:1px solid #cfddd5;border-radius:999px;background:#fff;text-decoration:none}.chip.selected{background:#123d32;color:#fff}
form{display:flex;gap:.7rem;max-width:45rem;margin:1.2rem 0}input,button{font:inherit;min-height:44px;border:1px solid #bdcec4;border-radius:.65rem;padding:.55rem .8rem}input{flex:1;min-width:0}button{background:#17644f;color:#fff;border:0;font-weight:700}
.products{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr));gap:1rem;margin:1rem 0}.product{overflow:hidden;background:#fff;border:1px solid #dce7e1;border-radius:1rem}.image{height:200px;display:grid;place-items:center;background:#edf2ef}.image img{width:100%;height:100%;object-fit:contain}.placeholder{font-size:3rem;color:#79a090}.copy{padding:1rem}.copy h2{font-size:1.05rem;margin:.4rem 0}.copy h2 a{text-decoration:none}.category,.reviewer{font-size:.82rem;color:#53655e}.price{font-weight:800;color:#123d32}.empty{padding:1.5rem;background:#fff;border-radius:.8rem;color:#53655e}
section{margin-block:2rem}.reviews{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:.8rem}.review{background:#fff;border:1px solid #dce7e1;border-radius:.85rem;padding:1rem}.stars{color:#a96013}.pagination{display:flex;justify-content:center;align-items:center;gap:1rem;margin:2rem}.pagination a{padding:.65rem 1rem;background:#fff;border:1px solid #cfddd5;border-radius:.65rem}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media(max-width:600px){form{flex-direction:column}.image{height:175px}}
</style></head>
<body><header><a href="/">◈ BONGORABD</a></header><main>
${banner}
<section class="identity"><div class="avatar">${avatar}</div><div><h1>${escapeHtml(data.store.name)}</h1><p class="stats">${data.total} products · ${data.reviews.count} ${data.reviews.count === 1 ? "review" : "reviews"}${data.reviews.count ? ` · ${data.reviews.average.toFixed(2)} / 5` : ""}</p></div></section>
${data.store.category ? `<p class="category">${escapeHtml(data.store.category)}</p>` : ""}
${data.store.about ? `<p class="about">${escapeHtml(data.store.about)}</p>` : ""}
<section aria-label="Store product filters"><div class="chips">${categories}</div><form action="/store.html" method="get"><input type="hidden" name="id" value="${data.store.id}"><label class="sr-only" for="store-search">Search products in this store</label><input id="store-search" type="search" name="q" maxlength="100" value="${escapeHtml(url.searchParams.get("q") ?? "")}" placeholder="Search this store"><button type="submit">Search</button></form></section>
<section><h2>Products</h2><div class="products">${products}</div>${pagination}</section>
<section><h2>Customer reviews</h2><div class="reviews">${reviews}</div></section>
</main></body></html>`;
  return htmlResponse(request, 200, html);
}

async function getPublicReviews(
  db: D1Database,
  url: URL,
  viewerId: number | null,
): Promise<{ reviews: CatalogReview[]; count: number; average: number }> {
  const allowed = new Set(["id", "type"]);
  validateSearchParams(
    url.searchParams,
    allowed,
    "Unknown or duplicate review filter",
  );
  const targetId = boundedIdentifier(url.searchParams.get("id"));
  const targetType = url.searchParams.get("type") ?? "product";
  if (!targetId || (targetType !== "product" && targetType !== "seller")) {
    throw new TypeError("Invalid review target");
  }

  const table =
    targetType === "product" ? "catalog_products" : "catalog_stores";
  const eligibility =
    targetType === "product"
      ? "p.id = ? AND p.status = 'approved' AND s.active = 1"
      : "s.id = ? AND s.active = 1";
  const targetExists = await db
    .prepare(
      targetType === "product"
        ? `SELECT p.id FROM catalog_products AS p
           JOIN catalog_stores AS s ON s.id = p.store_id WHERE ${eligibility}`
        : `SELECT s.id FROM ${table} AS s WHERE ${eligibility}`,
    )
    .bind(targetId)
    .first<{ id: number }>();
  if (!targetExists) throw new RangeError("Review target not found");

  const [reviews, stats] = await Promise.all([
    db
      .prepare(
        `SELECT r.id,COALESCE(u.fullname,r.fullname) AS fullname,r.rating,r.body,
          r.created_at,CASE WHEN r.author_id=? THEN 1 ELSE 0 END AS can_delete
         FROM catalog_reviews r
         LEFT JOIN staging_users u ON u.id=r.author_id
         WHERE r.target_type=? AND r.target_id=? AND r.deleted_at IS NULL
         ORDER BY r.id DESC LIMIT 100`,
      )
      .bind(viewerId, targetType, targetId)
      .all<{
        id: number;
        fullname: string;
        rating: number;
        body: string;
        created_at: string;
        can_delete: number;
      }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS count, COALESCE(AVG(rating), 0) AS average
         FROM catalog_reviews
         WHERE target_type = ? AND target_id = ? AND deleted_at IS NULL`,
      )
      .bind(targetType, targetId)
      .first<{ count: number; average: number }>(),
  ]);
  return {
    reviews: reviews.results.map((review) => ({
      id: review.id,
      fullname: review.fullname,
      rating: review.rating,
      body: review.body,
      created_at: review.created_at,
      can_delete: review.can_delete === 1,
    })),
    count: stats?.count ?? 0,
    average: stats?.average ?? 0,
  };
}

async function servePublicMedia(
  request: Request,
  db: D1Database,
  bucket: R2Bucket | undefined,
  url: URL,
): Promise<Response> {
  const name = url.pathname.slice("/uploads/".length);
  if (!/^[a-f0-9]{32}\.(?:png|jpg|webp)$/.test(name)) {
    return new Response("Not found", { status: 404 });
  }

  const reference = await db
    .prepare(
      `WITH RECURSIVE visible_categories(id) AS (
         SELECT id FROM catalog_categories
         WHERE parent_id IS NULL AND visible = 1
         UNION
         SELECT child.id FROM catalog_categories AS child
         JOIN visible_categories AS parent ON child.parent_id = parent.id
         WHERE child.visible = 1
       )
       SELECT media.content_type
       FROM catalog_public_media AS media
       WHERE media.name = ?
         AND (
           (media.owner_type = 'product' AND EXISTS (
             SELECT 1 FROM catalog_products AS p
             JOIN catalog_stores AS s ON s.id = p.store_id
             WHERE p.id = media.owner_id AND p.status = 'approved'
               AND s.active = 1
               AND (p.image_name = media.name OR EXISTS (
                 SELECT 1 FROM catalog_images AS i
                 WHERE i.product_id = p.id AND i.image_name = media.name
               ))
           ))
           OR
           (media.owner_type = 'store' AND EXISTS (
             SELECT 1 FROM catalog_stores AS s
             WHERE s.id = media.owner_id AND s.active = 1
               AND (s.avatar = media.name OR s.banner = media.name)
           ))
           OR
           (media.owner_type = 'category' AND EXISTS (
             SELECT 1 FROM visible_categories
             JOIN catalog_categories AS c ON c.id = visible_categories.id
             WHERE c.id = media.owner_id AND c.image_name = media.name
           ))
         )
       LIMIT 1`,
    )
    .bind(name)
    .first<CatalogPublicMedia>();
  if (!reference) return new Response("Not found", { status: 404 });
  if (!bucket) {
    return new Response("Public media is not configured", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  let objectSize: number;
  let entityTag: string;
  let lastModified: string;
  let body: ReadableStream | null = null;
  if (request.method === "HEAD") {
    const object = await bucket.head(name);
    if (!object) return new Response("Not found", { status: 404 });
    objectSize = object.size;
    entityTag = object.httpEtag;
    lastModified = object.uploaded.toUTCString();
  } else {
    const object = await bucket.get(name);
    if (!object) return new Response("Not found", { status: 404 });
    objectSize = object.size;
    entityTag = object.httpEtag;
    lastModified = object.uploaded.toUTCString();
    body = object.body;
  }

  const headers = new Headers({
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Length": String(objectSize),
    "Content-Type": reference.content_type,
    "X-Content-Type-Options": "nosniff",
  });
  headers.set("ETag", entityTag);
  headers.set("Last-Modified", lastModified);
  return new Response(body, {
    status: 200,
    headers,
  });
}

function validateNormalizedCart(value: unknown): Array<{ id: number; quantity: number; variant_id: number | null }> {
  if (!Array.isArray(value) || value.length > 30) throw new TypeError("Cart must contain 0-30 products");
  const normalized: Array<{ id: number; quantity: number; variant_id: number | null }> = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") throw new TypeError("Invalid cart item");
    const id = (item as Record<string, unknown>).id;
    const quantity = (item as Record<string, unknown>).quantity;
    const variantId = (item as Record<string, unknown>).variant_id;
    if (!Number.isInteger(id) || Number(id) <= 0 || !Number.isInteger(quantity) ||
        Number(quantity) < 1 || Number(quantity) > 20 ||
        (variantId !== null && variantId !== undefined &&
          (!Number.isInteger(variantId) || Number(variantId) <= 0))) {
      throw new TypeError("Invalid cart item");
    }
    const vid = typeof variantId === "number" ? variantId : null;
    const key = `${Number(id)}:${vid ?? 0}`;
    if (seen.has(key)) throw new TypeError("Duplicate product variant");
    seen.add(key);
    normalized.push({ id: Number(id), quantity: Number(quantity), variant_id: vid });
  }
  return normalized;
}

async function stagingLogin(
  request: Request,
  db: D1Database,
  expectedRole?: "customer" | "seller" | "admin" | "employee",
  mfaKey?: string,
): Promise<Response> {
  const data = await readJson(request);
  const email = typeof data.email === "string" ? data.email.trim().toLowerCase().slice(0, 254) : "";
  const password = typeof data.password === "string" ? data.password : "";
  const now = Math.floor(Date.now() / 1000);
  const authAttempt = await stagingAuthAllowed(
    db,
    email,
    (request.headers.get("CF-Connecting-IP") ?? "unknown").slice(0, 128),
    now,
  );
  if (!authAttempt.allowed) {
    const response = jsonResponse(request, 429, { error: "Too many sign-in attempts" });
    response.headers.set("Retry-After", "900");
    return response;
  }
  const credential = await db
    .prepare(`SELECT c.user_id,c.password_hash,u.role,u.active,u.fullname
      FROM staging_credentials c JOIN staging_users u ON u.id=c.user_id
      WHERE c.email=?`)
    .bind(email)
    .first<{
      user_id: number;
      password_hash: string;
      role: StagingUser["role"];
      active: number;
      fullname: string;
    }>();
  const dummyHash = `pbkdf2_sha256$600000$${"00".repeat(16)}$${"00".repeat(32)}`;
  const validPassword = await verifyStagingPassword(
    password,
    credential?.password_hash ?? dummyHash,
  );
  if (!credential || !validPassword) {
    return jsonResponse(request, 401, { error: "Invalid staging credentials" });
  }
  if (credential.active !== 1) return jsonResponse(request, 403, { error: "Account unavailable" });
  const roleMatches = !expectedRole ||
    (expectedRole === "seller"
      ? credential.role === "seller" || credential.role === "seller_pending"
      : expectedRole === "admin"
        ? credential.role === "admin" || credential.role === "employee"
        : credential.role === expectedRole);
  if (!roleMatches) {
    return jsonResponse(request, 403, { error: "Use the sign-in page for your account type" });
  }
  if (expectedRole === "admin") {
    const factor = await db.prepare(`SELECT enabled FROM staging_admin_mfa
      WHERE user_id=?`)
      .bind(credential.user_id)
      .first<{ enabled: number }>();
    if (
      factor?.enabled === 1 &&
      !(await verifyStagingAdminCode(db, credential.user_id, data.otp, false, mfaKey))
    ) {
      return jsonResponse(request, 401, {
        error: "Authenticator or recovery code required",
        mfa_required: true,
      });
    }
  }
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(tokenBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const tokenHash = await sha256Hex(token);
  await db.prepare(`INSERT INTO staging_sessions(id,user_id,expires_at,revoked_at,device)
    VALUES(?,?,?,NULL,?)`)
    .bind(tokenHash, credential.user_id, now + 7 * 24 * 60 * 60,
      (request.headers.get("User-Agent") ?? "Unknown").slice(0, 160))
    .run();
  await db.prepare("DELETE FROM staging_auth_attempts WHERE subject_hash IN (?,?)")
    .bind(...authAttempt.subjectHashes)
    .run();
  const response = jsonResponse(request, 200, {
    message: "Sign in successful",
    user_id: credential.user_id,
    fullname: credential.fullname,
    role: credential.role,
  });
  response.headers.set("Set-Cookie",
    `bongora_staging_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800`);
  return response;
}

async function stagingLogout(request: Request, db: D1Database): Promise<Response> {
  const token = bearerOrCookie(request);
  if (/^[a-f0-9]{64}$/.test(token)) {
    await db.prepare("UPDATE staging_sessions SET revoked_at=? WHERE id=?")
      .bind(Math.floor(Date.now() / 1000), await sha256Hex(token))
      .run();
  }
  const response = jsonResponse(request, 200, { message: "Signed out" });
  response.headers.set("Set-Cookie",
    "bongora_staging_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");
  return response;
}

async function stagingCart(request: Request, db: D1Database): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.active !== 1) return jsonResponse(request, 403, { error: "Account unavailable" });
  if (user.role !== "customer") return jsonResponse(request, 403, { error: "Customer login required" });
  if (request.method === "GET") {
    const row = await db.prepare(
      "SELECT payload,revision,updated_at FROM staging_customer_carts WHERE user_id=?",
    ).bind(user.id).first<{ payload: string; revision: number; updated_at: number }>();
    let items: unknown = [];
    try { items = row ? JSON.parse(row.payload) : []; } catch { items = []; }
    return jsonResponse(request, 200, {
      items,
      revision: row?.revision ?? 0,
      updated_at: row?.updated_at ?? 0,
    });
  }
  const data = await readJson(request);
  const items = validateNormalizedCart(data.items);
  const row = await db.prepare("SELECT revision FROM staging_customer_carts WHERE user_id=?")
    .bind(user.id).first<{ revision: number }>();
  const revision = (row?.revision ?? 0) + 1;
  const updatedAt = Math.floor(Date.now() / 1000);
  await db.prepare(`INSERT INTO staging_customer_carts(user_id,payload,revision,updated_at)
    VALUES(?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET payload=excluded.payload,
    revision=excluded.revision,updated_at=excluded.updated_at`)
    .bind(user.id, JSON.stringify(items), revision, updatedAt)
    .run();
  return jsonResponse(request, 200, { items, revision, updated_at: updatedAt });
}

async function stagingCustomerProfile(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer login required" });
  }
  if (request.method === "GET") {
    const stored = await db.prepare(`SELECT phone,delivery_address,delivery_zone
      FROM staging_customer_profiles WHERE user_id=?`)
      .bind(user.id)
      .first<{ phone: string; delivery_address: string; delivery_zone: string }>();
    return jsonResponse(request, 200, {
      profile: {
        fullname: user.fullname,
        email: user.email,
        phone: stored?.phone ?? "",
        delivery_address: stored?.delivery_address ?? "",
        delivery_zone: stored?.delivery_zone ?? "outside",
      },
    });
  }
  const data = await readJson(request);
  const fullname = typeof data.fullname === "string" ? data.fullname.trim() : "";
  const phone = typeof data.phone === "string" ? data.phone.trim() : "";
  const address = typeof data.delivery_address === "string"
    ? data.delivery_address.trim()
    : "";
  const zone = data.delivery_zone ?? "outside";
  if (
    fullname.length < 2 ||
    fullname.length > 100 ||
    (phone !== "" && !/^\+?[0-9]{10,15}$/.test(phone)) ||
    address.length > 400 ||
    (zone !== "dhaka" && zone !== "outside")
  ) {
    throw new TypeError("Invalid profile details");
  }
  const savedAt = new Date().toISOString();
  const results = await db.batch([
    db.prepare(`UPDATE staging_users
      SET fullname=?,revision=revision+1
      WHERE id=? AND role='customer' AND active=1`)
      .bind(fullname, user.id),
    db.prepare(`INSERT INTO staging_customer_profiles
      (user_id,phone,delivery_address,delivery_zone,updated_at)
      SELECT ?,?,?,?,? FROM staging_users
      WHERE id=? AND role='customer' AND active=1
      ON CONFLICT(user_id) DO UPDATE SET
        phone=excluded.phone,
        delivery_address=excluded.delivery_address,
        delivery_zone=excluded.delivery_zone,
        updated_at=excluded.updated_at`)
      .bind(user.id, phone, address, zone, savedAt, user.id),
  ]);
  if ((results[0] as D1Result | undefined)?.meta?.changes !== 1) {
    return jsonResponse(request, 403, { error: "Account unavailable" });
  }
  return jsonResponse(request, 200, { message: "Profile saved" });
}

async function stagingExperienceProfile(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer profile required" });
  }
  const [storedProfile, addresses, counts] = await Promise.all([
    db.prepare(`SELECT phone,delivery_address,delivery_zone
      FROM staging_customer_profiles WHERE user_id=?`)
      .bind(user.id)
      .first<{ phone: string; delivery_address: string; delivery_zone: string }>(),
    db.prepare(`SELECT id,user_id,label,recipient,phone,address,zone,is_default
      FROM staging_customer_addresses WHERE user_id=?
      ORDER BY is_default DESC,id DESC`)
      .bind(user.id)
      .all(),
    db.prepare(`SELECT
        (SELECT COUNT(*) FROM staging_orders WHERE customer_id=?) AS orders,
        (SELECT COUNT(*) FROM staging_wishlists WHERE customer_id=?) AS wishlist`)
      .bind(user.id, user.id)
      .first<{ orders: number; wishlist: number }>(),
  ]);
  const reviews = await db.prepare(`SELECT id,target_type,target_id,rating,body,created_at
    FROM catalog_reviews WHERE author_id=? AND deleted_at IS NULL
    ORDER BY id DESC LIMIT 50`)
    .bind(user.id)
    .all();
  return jsonResponse(request, 200, {
    profile: {
      fullname: user.fullname,
      email: user.email,
      phone: storedProfile?.phone ?? "",
      delivery_address: storedProfile?.delivery_address ?? "",
      delivery_zone: storedProfile?.delivery_zone ?? "outside",
      avatar: "",
      cover: "",
    },
    addresses: addresses.results,
    reviews: reviews.results,
    counts: { orders: counts?.orders ?? 0, wishlist: counts?.wishlist ?? 0 },
  });
}

async function stagingCustomerAddressSave(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer profile required" });
  }
  const data = await readJson(request);
  const id = data.id;
  const label = typeof data.label === "string" ? data.label.trim() : "";
  const recipient = typeof data.recipient === "string" ? data.recipient.trim() : "";
  const phone = typeof data.phone === "string" ? data.phone.trim() : "";
  const address = typeof data.address === "string" ? data.address.trim() : "";
  const zone = data.zone;
  const requestedDefault = data.is_default ?? false;
  if (
    (id !== undefined && (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0)) ||
    label.length < 1 ||
    label.length > 40 ||
    recipient.length < 2 ||
    recipient.length > 100 ||
    !/^\+?[0-9]{10,15}$/.test(phone) ||
    address.length < 10 ||
    address.length > 400 ||
    (zone !== "dhaka" && zone !== "outside") ||
    typeof requestedDefault !== "boolean"
  ) {
    throw new TypeError("Invalid delivery details");
  }
  const existing = id === undefined
    ? null
    : await db.prepare(`SELECT id,is_default FROM staging_customer_addresses
        WHERE id=? AND user_id=?`)
      .bind(id, user.id)
      .first<{ id: number; is_default: number }>();
  if (id !== undefined && !existing) {
    return jsonResponse(request, 404, { error: "Address not found" });
  }
  if (id === undefined) {
    const count = await db.prepare(`SELECT COUNT(*) AS count
      FROM staging_customer_addresses WHERE user_id=?`)
      .bind(user.id)
      .first<{ count: number }>();
    if ((count?.count ?? 0) >= 20) {
      return jsonResponse(request, 409, { error: "Maximum 20 addresses" });
    }
  }
  const addressCount = await db.prepare(`SELECT COUNT(*) AS count
    FROM staging_customer_addresses WHERE user_id=?`)
    .bind(user.id)
    .first<{ count: number }>();
  const isDefault = requestedDefault || existing?.is_default === 1 ||
    (id === undefined && (addressCount?.count ?? 0) === 0);
  const statements: D1PreparedStatement[] = [];
  if (isDefault) {
    statements.push(db.prepare(`UPDATE staging_customer_addresses SET is_default=0
      WHERE user_id=? AND (? IS NULL OR id<>?)`)
      .bind(user.id, id ?? null, id ?? null));
  }
  const addressStatementIndex = statements.length;
  if (id === undefined) {
    statements.push(db.prepare(`INSERT INTO staging_customer_addresses
      (user_id,label,recipient,phone,address,zone,is_default)
      VALUES(?,?,?,?,?,?,?)`)
      .bind(user.id, label, recipient, phone, address, zone, Number(isDefault)));
  } else {
    statements.push(db.prepare(`UPDATE staging_customer_addresses
      SET label=?,recipient=?,phone=?,address=?,zone=?,is_default=?
      WHERE id=? AND user_id=?`)
      .bind(label, recipient, phone, address, zone, Number(isDefault), id, user.id));
  }
  if (isDefault) {
    const updatedAt = new Date().toISOString();
    statements.push(db.prepare(`INSERT INTO staging_customer_profiles
      (user_id,phone,delivery_address,delivery_zone,updated_at)
      SELECT ?,phone,address,zone,? FROM staging_customer_addresses
      WHERE user_id=? AND is_default=1
      ON CONFLICT(user_id) DO UPDATE SET
        phone=excluded.phone,
        delivery_address=excluded.delivery_address,
        delivery_zone=excluded.delivery_zone,
        updated_at=excluded.updated_at`)
      .bind(user.id, updatedAt, user.id));
  }
  const result = await db.batch(statements);
  if (id !== undefined && result[addressStatementIndex]?.meta?.changes !== 1) {
    return jsonResponse(request, 404, { error: "Address not found" });
  }
  return jsonResponse(request, 200, { message: "Saved successfully" });
}

async function stagingCustomerAddressDelete(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer profile required" });
  }
  const data = await readJson(request);
  const id = data.id;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) {
    throw new TypeError("Address required");
  }
  const old = await db.prepare(`SELECT id,is_default,phone
    FROM staging_customer_addresses WHERE id=? AND user_id=?`)
    .bind(id, user.id)
    .first<{ id: number; is_default: number; phone: string }>();
  if (!old) return jsonResponse(request, 404, { error: "Address not found" });
  const following = old.is_default
    ? await db.prepare(`SELECT id,phone,address,zone
        FROM staging_customer_addresses WHERE user_id=? AND id<>?
        ORDER BY id LIMIT 1`)
      .bind(user.id, id)
      .first<{ id: number; phone: string; address: string; zone: string }>()
    : null;
  const statements: D1PreparedStatement[] = [
    db.prepare("DELETE FROM staging_customer_addresses WHERE id=? AND user_id=?")
      .bind(id, user.id),
  ];
  if (old.is_default === 1) {
    if (following) {
      statements.push(db.prepare(`UPDATE staging_customer_addresses SET is_default=1
        WHERE id=? AND user_id=?`).bind(following.id, user.id));
      statements.push(db.prepare(`INSERT INTO staging_customer_profiles
        (user_id,phone,delivery_address,delivery_zone,updated_at)
        VALUES(?,?,?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET
          phone=excluded.phone,
          delivery_address=excluded.delivery_address,
          delivery_zone=excluded.delivery_zone,
          updated_at=excluded.updated_at`)
        .bind(user.id, following.phone, following.address, following.zone, new Date().toISOString()));
    } else {
      statements.push(db.prepare(`INSERT INTO staging_customer_profiles
        (user_id,phone,delivery_address,delivery_zone,updated_at)
        VALUES(?,?,?,'outside',?)
        ON CONFLICT(user_id) DO UPDATE SET
          phone=excluded.phone,
          delivery_address=excluded.delivery_address,
          delivery_zone=excluded.delivery_zone,
          updated_at=excluded.updated_at`)
        .bind(user.id, old.phone, "", new Date().toISOString()));
    }
  }
  await db.batch(statements);
  return jsonResponse(request, 200, { message: "Address deleted" });
}

async function stagingCustomerReviewSave(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer account required" });
  }
  const data = await readJson(request);
  const targetId = data.target_id;
  const targetType = data.target_type;
  const rating = data.rating;
  const body = typeof data.body === "string" ? data.body.trim() : "";
  if (
    typeof targetId !== "number" ||
    !Number.isSafeInteger(targetId) ||
    targetId <= 0 ||
    (targetType !== "product" && targetType !== "seller") ||
    typeof rating !== "number" ||
    !Number.isSafeInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    body.length < 5 ||
    body.length > 2000
  ) {
    throw new TypeError("Invalid review details");
  }
  const target = targetType === "product"
    ? await db.prepare(`SELECT p.id FROM catalog_products p
        JOIN catalog_stores s ON s.id=p.store_id
        WHERE p.id=? AND p.status='approved' AND s.active=1`)
      .bind(targetId)
      .first<{ id: number }>()
    : await db.prepare("SELECT id FROM catalog_stores WHERE id=? AND active=1")
      .bind(targetId)
      .first<{ id: number }>();
  if (!target) return jsonResponse(request, 404, { error: "Review target not found" });
  const verifiedPurchase = targetType === "product"
    ? await db.prepare(`SELECT i.id FROM staging_order_items i
        JOIN staging_orders o ON o.id=i.order_id
        WHERE o.customer_id=? AND i.product_id=? AND i.status='delivered' LIMIT 1`)
      .bind(user.id, targetId)
      .first<{ id: number }>()
    : await db.prepare(`SELECT i.id FROM staging_order_items i
        JOIN staging_orders o ON o.id=i.order_id
        WHERE o.customer_id=? AND i.store_id=? AND i.status='delivered' LIMIT 1`)
      .bind(user.id, targetId)
      .first<{ id: number }>();
  if (!verifiedPurchase) {
    return jsonResponse(request, 403, {
      error: "A delivered purchase is required to review",
    });
  }
  const now = new Date().toISOString();
  const result = await db.prepare(`INSERT INTO catalog_reviews
    (target_type,target_id,fullname,rating,body,created_at,author_id,updated_at)
    VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(author_id,target_type,target_id) WHERE author_id IS NOT NULL
    DO UPDATE SET fullname=excluded.fullname,rating=excluded.rating,
      body=excluded.body,updated_at=excluded.updated_at
    WHERE catalog_reviews.deleted_at IS NULL`)
    .bind(targetType, targetId, user.fullname, rating, body, now, user.id, now)
    .run();
  if (result.meta.changes !== 1) {
    return jsonResponse(request, 409, {
      error: "A removed review cannot be republished; contact support",
    });
  }
  return jsonResponse(request, 200, { message: "Saved successfully" });
}

async function stagingCustomerReviewDelete(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer account required" });
  }
  const data = await readJson(request);
  const reviewId = data.review_id;
  if (typeof reviewId !== "number" || !Number.isSafeInteger(reviewId) || reviewId <= 0) {
    throw new TypeError("Invalid review");
  }
  const result = await db.prepare(`UPDATE catalog_reviews
    SET deleted_at=COALESCE(deleted_at,?)
    WHERE id=? AND author_id=?`)
    .bind(new Date().toISOString(), reviewId, user.id)
    .run();
  if (result.meta.changes !== 1) {
    return jsonResponse(request, 404, { error: "Review not found" });
  }
  return jsonResponse(request, 200, { message: "Review removed" });
}

async function stagingWishlistStatus(
  request: Request,
  db: D1Database,
  url: URL,
): Promise<Response> {
  validateSearchParams(url.searchParams, new Set(["ids"]), "Invalid wishlist product IDs");
  const idValues = url.searchParams.get("ids")?.split(",") ?? [];
  const productIds = idValues.map(Number);
  if (
    productIds.length < 1 ||
    productIds.length > 100 ||
    idValues.some((value, index) =>
      !/^\d{1,13}$/.test(value) ||
      !Number.isSafeInteger(productIds[index]) ||
      productIds[index] <= 0 ||
      productIds[index] > 1_000_000_000_000
    )
  ) {
    return jsonResponse(request, 400, { error: "Provide 1-100 valid product IDs" });
  }
  const user = await stagingUser(request, db);
  const role = user?.active === 1 ? user.role : null;
  if (!user || role !== "customer") {
    return jsonResponse(request, 200, { role, saved_ids: [] });
  }
  const distinctIds = [...new Set(productIds)];
  const placeholders = distinctIds.map(() => "?").join(",");
  const result = await db.prepare(`SELECT product_id AS id FROM staging_wishlists
    WHERE customer_id=? AND product_id IN (${placeholders})`)
    .bind(user.id, ...distinctIds)
    .all<{ id: number }>();
  return jsonResponse(request, 200, {
    role,
    saved_ids: result.results.map((row) => row.id),
  });
}

async function stagingWishlist(request: Request, db: D1Database): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Customer login required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer login required" });
  }
  const result = await db.prepare(`SELECT p.id,p.name,p.category,p.price_paisa,p.stock,
      p.image_name,s.name AS store_name
    FROM staging_wishlists w
    JOIN catalog_products p ON p.id=w.product_id
    JOIN catalog_stores s ON s.id=p.store_id
    WHERE w.customer_id=? AND p.status='approved' AND s.active=1
    ORDER BY w.created_at DESC,p.id DESC LIMIT 200`)
    .bind(user.id)
    .all();
  return jsonResponse(request, 200, { products: result.results });
}

async function stagingWishlistSave(request: Request, db: D1Database): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Customer login required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer login required" });
  }
  const data = await readJson(request);
  const productId = data.product_id;
  const saved = data.saved;
  if (
    typeof productId !== "number" ||
    !Number.isSafeInteger(productId) ||
    productId <= 0 ||
    productId > 1_000_000_000_000 ||
    typeof saved !== "boolean"
  ) {
    throw new TypeError("Invalid wishlist state");
  }
  if (saved) {
    const product = await db.prepare(`SELECT p.id FROM catalog_products p
      JOIN catalog_stores s ON s.id=p.store_id
      WHERE p.id=? AND p.status='approved' AND s.active=1`)
      .bind(productId)
      .first<{ id: number }>();
    if (!product) return jsonResponse(request, 404, { error: "Approved product not found" });
    await db.prepare(`INSERT OR IGNORE INTO staging_wishlists
      (customer_id,product_id,created_at) VALUES(?,?,?)`)
      .bind(user.id, productId, new Date().toISOString())
      .run();
    return jsonResponse(request, 200, { saved: true });
  }
  await db.prepare("DELETE FROM staging_wishlists WHERE customer_id=? AND product_id=?")
    .bind(user.id, productId)
    .run();
  return jsonResponse(request, 200, { saved: false });
}

async function stagingNotificationUser(
  request: Request,
  db: D1Database,
): Promise<StagingUser | Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer login required" });
  }
  return user;
}

async function stagingNotifications(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingNotificationUser(request, db);
  if (user instanceof Response) return user;
  const now = new Date().toISOString();
  await db.prepare(`INSERT OR IGNORE INTO staging_notifications
    (user_id,event_key,title,url,created_at)
    SELECT ?, 'order-' || i.id || '-' || i.status,
      'Order #' || o.id || ' · ' || i.status, '/orders.html', ?
    FROM staging_order_items i JOIN staging_orders o ON o.id=i.order_id
    WHERE o.customer_id=? ORDER BY i.id DESC LIMIT 100`)
    .bind(user.id, now, user.id)
    .run();

  const preferences = await db.prepare(`SELECT product_alerts,marketing_opt_in
    FROM staging_notification_preferences WHERE user_id=?`)
    .bind(user.id)
    .first<{ product_alerts: number; marketing_opt_in: number }>();
  if (preferences?.product_alerts === 1) {
    const watches = await db.prepare(`SELECT w.product_id,w.last_price,w.last_stock,
        p.name,p.price_paisa,p.stock,
        (SELECT MIN(v.price_paisa) FROM catalog_variants v
          WHERE v.product_id=p.id AND v.active=1) AS variant_price
      FROM staging_product_watches w
      JOIN catalog_products p ON p.id=w.product_id
      JOIN catalog_stores s ON s.id=p.store_id
      WHERE w.user_id=? AND p.status='approved' AND s.active=1
      ORDER BY w.product_id LIMIT 100`)
      .bind(user.id)
      .all<{
        product_id: number;
        last_price: number;
        last_stock: number;
        name: string;
        price_paisa: number;
        stock: number;
        variant_price: number | null;
      }>();
    for (let offset = 0; offset < watches.results.length; offset += 50) {
      const statements: D1PreparedStatement[] = [];
      for (const watch of watches.results.slice(offset, offset + 50)) {
        const price = watch.variant_price ?? watch.price_paisa;
        let title = "";
        if (price < watch.last_price) title = `Price decreased: ${watch.name}`;
        if (watch.stock > 0 && watch.last_stock === 0) {
          title = `Back in stock: ${watch.name}`;
        }
        if (title) {
          statements.push(db.prepare(`INSERT OR IGNORE INTO staging_notifications
            (user_id,event_key,title,url,created_at) VALUES(?,?,?,?,?)`)
            .bind(
              user.id,
              `watch-${watch.product_id}-${now}`,
              title,
              `/product.html?id=${watch.product_id}`,
              now,
            ));
        }
        statements.push(db.prepare(`UPDATE staging_product_watches
          SET last_price=?,last_stock=? WHERE user_id=? AND product_id=?`)
          .bind(price, watch.stock, user.id, watch.product_id));
      }
      if (statements.length) await db.batch(statements);
    }
  }

  const [notifications, unread, watchRows] = await Promise.all([
    db.prepare(`SELECT id,event_key,title,url,created_at,read_at
      FROM staging_notifications WHERE user_id=? ORDER BY id DESC LIMIT 100`)
      .bind(user.id)
      .all(),
    db.prepare(`SELECT COUNT(*) AS count FROM staging_notifications
      WHERE user_id=? AND read_at IS NULL`)
      .bind(user.id)
      .first<{ count: number }>(),
    db.prepare(`SELECT w.product_id,p.name FROM staging_product_watches w
      JOIN catalog_products p ON p.id=w.product_id
      JOIN catalog_stores s ON s.id=p.store_id
      WHERE w.user_id=? AND p.status='approved' AND s.active=1
      ORDER BY w.product_id LIMIT 100`)
      .bind(user.id)
      .all(),
  ]);
  return jsonResponse(request, 200, {
    notifications: notifications.results,
    unread: unread?.count ?? 0,
    preferences: preferences ?? { product_alerts: 0, marketing_opt_in: 0 },
    watches: watchRows.results,
    scope: "In-site customer notifications only; evaluated when you open or refresh this page. The latest 100 order items and 100 watched approved products are checked. Price alerts compare the lowest active-variant price or standard product price; scheduled flash discounts are not included. Email/SMS: Not Connected.",
  });
}

async function stagingNotificationPreferences(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingNotificationUser(request, db);
  if (user instanceof Response) return user;
  const data = await readJson(request);
  if (typeof data.product_alerts !== "boolean" || typeof data.marketing_opt_in !== "boolean") {
    throw new TypeError("Explicit preference choices required");
  }
  const now = new Date().toISOString();
  await db.batch([
    db.prepare(`INSERT INTO staging_notification_preferences
      (user_id,product_alerts,marketing_opt_in,updated_at) VALUES(?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET
        product_alerts=excluded.product_alerts,
        marketing_opt_in=excluded.marketing_opt_in,
        updated_at=excluded.updated_at`)
      .bind(user.id, Number(data.product_alerts), Number(data.marketing_opt_in), now),
    db.prepare(`INSERT INTO staging_notification_consent_history
      (user_id,product_alerts,marketing_opt_in,created_at) VALUES(?,?,?,?)`)
      .bind(user.id, Number(data.product_alerts), Number(data.marketing_opt_in), now),
  ]);
  return jsonResponse(request, 200, {
    message: "Preferences saved. No external messages sent.",
  });
}

async function stagingNotificationWatch(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingNotificationUser(request, db);
  if (user instanceof Response) return user;
  const data = await readJson(request);
  const productId = data.product_id;
  if (
    typeof productId !== "number" ||
    !Number.isSafeInteger(productId) ||
    productId <= 0 ||
    productId > 1_000_000_000_000 ||
    typeof data.enabled !== "boolean"
  ) {
    throw new TypeError("Explicit product alert choice required");
  }
  if (!data.enabled) {
    await db.prepare("DELETE FROM staging_product_watches WHERE user_id=? AND product_id=?")
      .bind(user.id, productId)
      .run();
    return jsonResponse(request, 200, {
      message: "Product alert preference saved. Enable product alerts in notification preferences to receive in-site updates.",
    });
  }
  const product = await db.prepare(`SELECT p.id,p.price_paisa,p.stock
    FROM catalog_products p
    JOIN catalog_stores s ON s.id=p.store_id
    JOIN staging_wishlists w ON w.product_id=p.id AND w.customer_id=?
    WHERE p.id=? AND p.status='approved' AND s.active=1`)
    .bind(user.id, productId)
    .first<{ id: number; price_paisa: number; stock: number }>();
  if (!product) {
    return jsonResponse(request, 409, {
      error: "Save this approved product to your wishlist first",
    });
  }
  const existing = await db.prepare(`SELECT 1 AS found FROM staging_product_watches
    WHERE user_id=? AND product_id=?`)
    .bind(user.id, productId)
    .first<{ found: number }>();
  if (!existing) {
    const count = await db.prepare(`SELECT COUNT(*) AS count
      FROM staging_product_watches WHERE user_id=?`)
      .bind(user.id)
      .first<{ count: number }>();
    if ((count?.count ?? 0) >= 100) {
      return jsonResponse(request, 409, { error: "Maximum 100 watches" });
    }
    const variantPrice = await db.prepare(`SELECT MIN(price_paisa) AS price
      FROM catalog_variants WHERE product_id=? AND active=1`)
      .bind(productId)
      .first<{ price: number | null }>();
    await db.prepare(`INSERT OR IGNORE INTO staging_product_watches
      (user_id,product_id,last_price,last_stock) VALUES(?,?,?,?)`)
      .bind(user.id, productId, variantPrice?.price ?? product.price_paisa, product.stock)
      .run();
  }
  return jsonResponse(request, 200, {
    message: "Product alert preference saved. Enable product alerts in notification preferences to receive in-site updates.",
  });
}

async function stagingNotificationRead(
  request: Request,
  db: D1Database,
): Promise<Response> {
  const user = await stagingNotificationUser(request, db);
  if (user instanceof Response) return user;
  const data = await readJson(request);
  const notificationId = data.id;
  if (
    typeof notificationId !== "number" ||
    !Number.isSafeInteger(notificationId) ||
    notificationId <= 0
  ) {
    throw new TypeError("Invalid notification");
  }
  await db.prepare(`UPDATE staging_notifications
    SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=?`)
    .bind(new Date().toISOString(), notificationId, user.id)
    .run();
  return jsonResponse(request, 200, { message: "Marked as read" });
}

async function stagingOrders(request: Request, db: D1Database): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer login required" });
  }
  const result = await db.prepare(`WITH recent_orders AS (
      SELECT id,customer_id,subtotal_paisa,shipping_paisa,discount_paisa,total_paisa,coupon_code,created_at
      FROM staging_orders WHERE customer_id=? ORDER BY id DESC LIMIT 100
    )
    SELECT o.id,o.subtotal_paisa,o.shipping_paisa,o.discount_paisa,o.total_paisa,
      o.coupon_code,o.created_at,
      i.id AS item_id,i.product_id,i.store_id,i.product_name,i.variant_id,
      i.variant_label,i.quantity,i.unit_price_paisa,i.line_total_paisa,i.status,
      i.courier_name,i.tracking_number
    FROM recent_orders o
    LEFT JOIN staging_order_items i ON i.order_id=o.id
    ORDER BY o.id DESC,i.id`)
    .bind(user.id)
    .all<{
      id: number;
      subtotal_paisa: number;
      shipping_paisa: number;
      discount_paisa: number;
      total_paisa: number;
      coupon_code: string;
      created_at: string;
      item_id: number | null;
      product_id: number | null;
      store_id: number | null;
      product_name: string | null;
      variant_id: number | null;
      variant_label: string | null;
      quantity: number | null;
      unit_price_paisa: number | null;
      line_total_paisa: number | null;
      status: string | null;
      courier_name: string | null;
      tracking_number: string | null;
    }>();
  const orders = new Map<number, {
    id: number;
    subtotal_paisa: number;
    shipping_paisa: number;
    discount_paisa: number;
    total_paisa: number;
    coupon_code: string;
    created_at: string;
    status: string;
    items: Array<Record<string, string | number | null>>;
  }>();
  for (const row of result.results) {
    let order = orders.get(row.id);
    if (!order) {
      order = {
        id: row.id,
        subtotal_paisa: row.subtotal_paisa,
        shipping_paisa: row.shipping_paisa,
        discount_paisa: row.discount_paisa,
        total_paisa: row.total_paisa,
        coupon_code: row.coupon_code,
        created_at: row.created_at,
        status: "placed",
        items: [],
      };
      orders.set(row.id, order);
    }
    if (row.item_id !== null) {
      order.items.push({
        id: row.item_id,
        product_id: row.product_id,
        store_id: row.store_id,
        product_name: row.product_name,
        variant_id: row.variant_id,
        variant_label: row.variant_label,
        quantity: row.quantity,
        unit_price_paisa: row.unit_price_paisa,
        line_total_paisa: row.line_total_paisa,
        status: row.status,
        courier_name: row.courier_name,
        tracking_number: row.tracking_number,
      });
    }
  }
  for (const order of orders.values()) {
    const statuses = order.items.map((item) => item.status);
    order.status = statuses.length && statuses.every((status) => status === "cancelled")
      ? "cancelled"
      : statuses.length && statuses.every((status) => status === "delivered" || status === "cancelled")
        ? "delivered"
        : statuses.some((status) => status === "shipped" || status === "delivered")
          ? "shipped"
          : statuses.some((status) => status === "processing")
            ? "processing"
            : "placed";
  }
  return jsonResponse(request, 200, { orders: Array.from(orders.values()) });
}

async function stagingOrderHistory(
  request: Request,
  db: D1Database,
  url: URL,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer login required" });
  }
  const keys: string[] = [];
  url.searchParams.forEach((_value, key) => keys.push(key));
  const itemValues = url.searchParams.getAll("item_id");
  if (keys.length !== 1 || keys[0] !== "item_id" || itemValues.length !== 1) {
    return jsonResponse(request, 400, { error: "Invalid order item" });
  }
  const itemId = Number(itemValues[0]);
  if (!Number.isSafeInteger(itemId) || itemId <= 0) {
    return jsonResponse(request, 400, { error: "Invalid order item" });
  }
  const item = await db.prepare(`SELECT i.id FROM staging_order_items i
    JOIN staging_orders o ON o.id=i.order_id
    WHERE i.id=? AND o.customer_id=?`)
    .bind(itemId, user.id)
    .first<{ id: number }>();
  if (!item) return jsonResponse(request, 404, { error: "Order item not found" });
  const result = await db.prepare(`SELECT actor_role,old_status,new_status,created_at
    FROM staging_order_status_history WHERE order_item_id=?
    ORDER BY id LIMIT 200`)
    .bind(itemId)
    .all();
  const shipments = await db.prepare(`SELECT courier_name,tracking_number,created_at
    FROM staging_shipment_history WHERE item_id=? ORDER BY id LIMIT 100`)
    .bind(item.id)
    .all();
  return jsonResponse(request, 200, { history: result.results, shipments: shipments.results });
}

async function stagingCancelOrder(request: Request, db: D1Database): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer login required" });
  }
  const data = await readJson(request);
  const itemId = data.item_id;
  if (!Number.isSafeInteger(itemId) || Number(itemId) <= 0) {
    throw new TypeError("Invalid order item");
  }
  const item = await db.prepare(`SELECT i.id,i.order_id,i.status
    FROM staging_order_items i JOIN staging_orders o ON o.id=i.order_id
    WHERE i.id=? AND o.customer_id=?`)
    .bind(itemId, user.id)
    .first<{ id: number; order_id: number; status: string }>();
  if (!item) return jsonResponse(request, 404, { error: "Order item not found" });
  if (item.status !== "placed" && item.status !== "processing") {
    return jsonResponse(request, 409, {
      error: "Shipped, delivered or cancelled items cannot be cancelled",
    });
  }
  const result = await db.prepare(`UPDATE staging_order_items SET status='cancelled'
    WHERE id=? AND order_id=? AND status IN ('placed','processing')`)
    .bind(item.id, item.order_id)
    .run();
  if (result.meta.changes !== 1) {
    return jsonResponse(request, 409, { error: "Order item can no longer be cancelled" });
  }
  return jsonResponse(request, 200, { message: "Item cancelled; stock restored" });
}

async function stagingQuote(
  request: Request,
  db: D1Database,
  suppliedData?: Record<string, unknown>,
): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer login required" });
  }
  const data = suppliedData ?? await readJson(request);
  const items = validateNormalizedCart(data.items);
  if (!items.length) throw new TypeError("Cart must contain at least one product");
  if (data.delivery_zone !== "dhaka" && data.delivery_zone !== "outside") {
    throw new TypeError("Choose a delivery zone");
  }
  let subtotal = 0;
  const quote: unknown[] = [];
  for (const item of items) {
    const product = await db.prepare(`SELECT p.id,p.store_id,p.name,p.price_paisa,p.stock,p.status,
      s.active AS store_active FROM catalog_products p JOIN catalog_stores s ON s.id=p.store_id
      WHERE p.id=?`)
      .bind(item.id).first<{ id: number; store_id: number; name: string; price_paisa: number; stock: number; status: string; store_active: number }>();
    if (!product || product.status !== "approved" || product.store_active !== 1) {
      throw new RangeError(`Product #${item.id} unavailable`);
    }
    let unitPrice = product.price_paisa;
    let available = product.stock;
    let variantId: number | null = null;
    let variantLabel = "";
    if (item.variant_id !== null) {
      const variant = await db.prepare(`SELECT id,sku,size,color,model,price_paisa,stock,active
        FROM catalog_variants WHERE id=? AND product_id=?`)
        .bind(item.variant_id, item.id).first<{ id: number; size: string; color: string; model: string; price_paisa: number; stock: number; active: number }>();
      if (!variant || variant.active !== 1) throw new RangeError("Select a valid product variant");
      if (variant.stock < item.quantity) throw new RangeError("Selected variant is unavailable or insufficient stock");
      unitPrice = variant.price_paisa;
      available = variant.stock;
      variantId = variant.id;
      variantLabel = [variant.size, variant.color, variant.model].filter(Boolean).join(" · ");
    } else if (product.stock < item.quantity) {
      throw new RangeError("Insufficient stock");
    }
    const lineTotal = unitPrice * item.quantity;
    subtotal += lineTotal;
    quote.push({
      id: item.id,
      variant_id: variantId,
      variant_label: variantLabel,
      store_id: product.store_id,
      name: product.name,
      quantity: item.quantity,
      unit_price_paisa: unitPrice,
      line_total_paisa: lineTotal,
      stock: available,
    });
  }
  let discount = 0;
  let couponCode = typeof data.coupon_code === "string" ? data.coupon_code.trim().slice(0, 40).toUpperCase() : "";
  if (couponCode) {
    const coupon = await db.prepare(`SELECT code,discount_paisa,minimum_paisa,per_customer_limit
      FROM staging_checkout_coupons WHERE code=? AND active=1`).bind(couponCode)
      .first<{ code: string; discount_paisa: number; minimum_paisa: number; per_customer_limit: number }>();
    if (!coupon || subtotal < coupon.minimum_paisa) throw new RangeError("Coupon is unavailable");
    const used = await db.prepare(`SELECT COUNT(*) AS count FROM staging_coupon_redemptions
      WHERE coupon_code=? AND customer_id=?`).bind(couponCode, user.id)
      .first<{ count: number }>();
    if ((used?.count ?? 0) >= coupon.per_customer_limit) throw new RangeError("Coupon use limit reached");
    discount = Math.min(coupon.discount_paisa, subtotal);
  } else {
    couponCode = "";
  }
  const websiteSettings = await stagingWebsiteSettings(db);
  const shipping = Number(
    websiteSettings[data.delivery_zone === "dhaka"
      ? "shipping_dhaka_paisa"
      : "shipping_outside_paisa"],
  );
  return jsonResponse(request, 200, {
    items: quote,
    subtotal_paisa: subtotal,
    shipping_paisa: shipping,
    discount_paisa: discount,
    total_paisa: Math.max(0, subtotal + shipping - discount),
    coupon_code: couponCode,
    delivery_zone: data.delivery_zone,
  });
}

async function stagingPlaceOrder(request: Request, db: D1Database): Promise<Response> {
  const user = await stagingUser(request, db);
  if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
  if (user.role !== "customer" || user.active !== 1) {
    return jsonResponse(request, 403, { error: "Customer login required" });
  }
  const data = await readJson(request);
  if (data.delivery_confirmed !== true) throw new TypeError("Confirm delivery address and contact information");
  const name = typeof data.customer_name === "string" ? data.customer_name.trim() : "";
  const phone = typeof data.phone === "string" ? data.phone.trim() : "";
  const address = typeof data.delivery_address === "string" ? data.delivery_address.trim() : "";
  if (name.length < 2 || name.length > 100 || !/^\+?[0-9]{10,15}$/.test(phone) ||
      address.length < 10 || address.length > 400) {
    throw new TypeError("Enter valid name, phone and delivery address");
  }
  if (data.delivery_zone !== "dhaka" && data.delivery_zone !== "outside") {
    throw new TypeError("Choose a delivery zone");
  }
  if (data.payment_method !== "cod") throw new TypeError("Only COD is supported");
  const requestKey = typeof data.request_key === "string" ? data.request_key : "";
  if (!/^[a-zA-Z0-9_-]{16,100}$/.test(requestKey)) throw new TypeError("Invalid order request key");
  const items = validateNormalizedCart(data.items);
  if (!items.length) throw new TypeError("Cart must contain at least one product");
  const couponCode = typeof data.coupon_code === "string"
    ? data.coupon_code.trim().slice(0, 40).toUpperCase()
    : "";
  const payloadHash = await sha256Hex(JSON.stringify({
    items: items.map((item) => [item.id, item.variant_id ?? 0, item.quantity]).sort(),
    name, phone, address, zone: data.delivery_zone, payment: "cod",
    coupon: couponCode,
  }));
  const previous = await db.prepare(`SELECT order_id,payload_hash FROM staging_order_request_keys
    WHERE customer_id=? AND request_key=?`).bind(user.id, requestKey)
    .first<{ order_id: number; payload_hash: string }>();
  if (previous) {
    if (previous.payload_hash !== payloadHash) return jsonResponse(request, 409, {
      error: "Checkout key was already used for different order details",
    });
    const existing = await db.prepare(`SELECT subtotal_paisa,shipping_paisa,total_paisa
      FROM staging_orders WHERE id=? AND customer_id=?`)
      .bind(previous.order_id, user.id)
      .first<{ subtotal_paisa: number; shipping_paisa: number; total_paisa: number }>();
    if (existing) return jsonResponse(request, 200, {
      message: "Order already placed",
      order_id: previous.order_id,
      ...existing,
      already_placed: true,
    });
  }
  const quote = await stagingQuote(request, db, data);
  if (quote.status !== 200) return quote;
  const quoteBody = await quote.json() as {
    items: Array<{ id: number; variant_id: number | null; variant_label: string; store_id: number;
      name: string; quantity: number; unit_price_paisa: number; line_total_paisa: number }>;
    subtotal_paisa: number; shipping_paisa: number; discount_paisa: number;
    total_paisa: number; coupon_code: string;
  };
  const createdAt = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    db.prepare(`UPDATE staging_order_sequences SET value=value+1 WHERE name='orders'`),
    db.prepare(`INSERT INTO staging_orders
      (id,customer_id,customer_name,phone,delivery_address,delivery_zone,payment_method,
       subtotal_paisa,shipping_paisa,discount_paisa,total_paisa,status,coupon_code,created_at)
      SELECT value,?,?,?,?,?,?,?,?,?,?,?,?,?
      FROM staging_order_sequences WHERE name='orders'`)
      .bind(user.id, name, phone, address, data.delivery_zone, "cod",
        quoteBody.subtotal_paisa, quoteBody.shipping_paisa, quoteBody.discount_paisa,
        quoteBody.total_paisa, "placed", quoteBody.coupon_code, createdAt),
  ];
  for (const item of quoteBody.items) {
    statements.push(
      db.prepare(`INSERT INTO staging_order_items
        (order_id,product_id,store_id,product_name,variant_id,variant_label,quantity,
         unit_price_paisa,line_total_paisa,status)
        SELECT value,?,?,?,?,?,?,?,?,? FROM staging_order_sequences WHERE name='orders'`)
        .bind(item.id, item.store_id, item.name, item.variant_id,
          item.variant_label, item.quantity, item.unit_price_paisa,
          item.line_total_paisa, "placed"),
      item.variant_id
        ? db.prepare(`UPDATE catalog_variants SET stock=stock-?
            WHERE id=? AND product_id=? AND EXISTS (
              SELECT 1 FROM staging_orders
              WHERE id=(SELECT value FROM staging_order_sequences WHERE name='orders')
                AND customer_id=? AND status='placed'
            )`).bind(item.quantity, item.variant_id, item.id, user.id)
        : db.prepare(`UPDATE catalog_products SET stock=stock-?
            WHERE id=? AND EXISTS (
              SELECT 1 FROM staging_orders
              WHERE id=(SELECT value FROM staging_order_sequences WHERE name='orders')
                AND customer_id=? AND status='placed'
            )`).bind(item.quantity, item.id, user.id),
    );
  }
  statements.push(
    db.prepare(`INSERT INTO staging_order_request_keys
      (customer_id,request_key,order_id,payload_hash,created_at)
      SELECT ?,?,value,?,? FROM staging_order_sequences WHERE name='orders'`)
      .bind(user.id, requestKey, payloadHash, createdAt),
  );
  if (quoteBody.coupon_code) {
    statements.push(
      db.prepare(`INSERT INTO staging_coupon_redemptions
        (coupon_code,customer_id,order_id,discount_paisa,redeemed_at)
        SELECT ?,?,value,?,? FROM staging_order_sequences WHERE name='orders'`)
        .bind(quoteBody.coupon_code, user.id, quoteBody.discount_paisa, createdAt),
    );
  }
  try {
    const results = await db.batch(statements);
    if ((results[0] as D1Result | undefined)?.meta?.changes !== 1) {
      throw new Error("Order sequence could not be advanced");
    }
  } catch (error) {
    const replay = await db.prepare(`SELECT order_id,payload_hash FROM staging_order_request_keys
      WHERE customer_id=? AND request_key=?`).bind(user.id, requestKey)
      .first<{ order_id: number; payload_hash: string }>();
    if (replay) {
      if (replay.payload_hash !== payloadHash) return jsonResponse(request, 409, {
        error: "Checkout key was already used for different order details",
      });
      const existing = await db.prepare(`SELECT subtotal_paisa,shipping_paisa,total_paisa
        FROM staging_orders WHERE id=? AND customer_id=?`)
        .bind(replay.order_id, user.id)
        .first<{ subtotal_paisa: number; shipping_paisa: number; total_paisa: number }>();
      if (existing) return jsonResponse(request, 200, {
        message: "Order already placed",
        order_id: replay.order_id,
        ...existing,
        already_placed: true,
      });
    }
    throw error;
  }
  const order = await db.prepare(`SELECT o.id,o.subtotal_paisa,o.shipping_paisa,
      o.discount_paisa,o.total_paisa
    FROM staging_orders o
    JOIN staging_order_request_keys k ON k.order_id=o.id
    WHERE k.customer_id=? AND k.request_key=? AND k.payload_hash=?`)
    .bind(user.id, requestKey, payloadHash)
    .first<{ id: number; subtotal_paisa: number; shipping_paisa: number;
      discount_paisa: number; total_paisa: number }>();
  if (!order) throw new Error("Committed order could not be read");
  return jsonResponse(request, 201, {
    message: "COD order placed",
    order_id: order.id,
    subtotal_paisa: order.subtotal_paisa,
    shipping_paisa: order.shipping_paisa,
    discount_paisa: order.discount_paisa,
    total_paisa: order.total_paisa,
  });
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const stagingMutationRoutes = new Set([
      "/api/admin/first-setup",
      "/api/admin/review",
      "/api/admin/product-review",
      "/api/admin/categories/save",
      "/api/admin/categories/delete",
      "/api/admin/website-settings",
      "/api/admin/banners/save",
      "/api/admin/banners/delete",
      "/api/seller/store",
      "/api/store-changes/review",
      "/api/store-changes/withdraw",
      "/api/admin/accounts",
      "/api/admin-signin",
      "/api/employee-signin",
      "/api/team/create",
      "/api/team/update",
      "/api/team/reset-password",
      "/api/team/revoke",
      "/api/team/profile",
      "/api/account/change-password",
      "/api/admin-mfa/setup",
      "/api/admin-mfa/enable",
      "/api/admin-mfa/disable",
      "/api/account/reset-request",
      "/api/account/reset",
      "/api/account/reset-issue",
      "/api/tickets/create",
      "/api/tickets/reply",
      "/api/tickets/status",
      "/api/finance/collect",
      "/api/finance/payout-request",
      "/api/finance/payout-status",
      "/api/financial-approvals/policy",
      "/api/financial-approvals/review",
      "/api/orders/item-status",
      "/api/orders/tracking",
      "/api/staging/login",
      "/api/staging/logout",
      "/api/signup",
      "/api/seller/product-create",
      "/api/seller/product-update",
      "/api/seller/product-delete",
      "/api/seller/product-variants",
      "/api/seller-register",
      "/api/seller-signin",
      "/api/signin",
      "/api/signout",
      "/api/customer/cart",
      "/api/customer/profile",
      "/api/experience/address",
      "/api/experience/address-delete",
      "/api/orders/cancel",
      "/api/wishlist/save",
      "/api/notifications/preferences",
      "/api/notifications/watch",
      "/api/notifications/read",
      "/api/reviews/save",
      "/api/reviews/delete",
      "/api/cart/quote",
      "/api/orders/place",
    ]);
    const isHomepage = url.pathname === "/" || url.pathname === "/index.html";
    const isInfoPage = url.pathname === "/info.html";
    const isSupportCenter = url.pathname === "/service-center.html";
    const isJournalIndex = url.pathname === "/journal.html";
    const isJournalArticle = url.pathname.startsWith("/journal/");
    const isSitemap = [
      "/sitemap.xml",
      "/sitemap-pages.xml",
      "/sitemap-products.xml",
      "/sitemap-journal.xml",
    ].includes(url.pathname);
    const isRobots = url.pathname === "/robots.txt";
    const isProductPage = url.pathname.startsWith("/p/");
    const isPublicMedia = url.pathname.startsWith("/uploads/");
    const isCatalogPage =
      url.pathname === "/products.html" || url.pathname === "/category.html";
    const isStorefrontPage = url.pathname === "/store.html";
    if (
      request.method !== "GET" &&
      request.method !== "HEAD" &&
      !stagingMutationRoutes.has(url.pathname)
    ) {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: {
          Allow: "GET, HEAD, POST",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (url.pathname === "/healthz") {
      return jsonResponse(request, 200, { status: "ok" });
    }

    if (url.pathname === "/seller.html") {
      const user = await stagingUser(request, env.CATALOG);
      const destination = user?.role === "seller" && user.active === 1
        ? "/seller-dashboard.html"
        : user?.role === "seller_pending" && user.active === 1
          ? "/seller-pending.html"
          : "/seller-signin.html";
      return new Response(null, {
        status: 302,
        headers: {
          Location: new URL(destination, url).toString(),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (url.pathname === "/admin.html") {
      const user = await stagingUser(request, env.CATALOG);
      return new Response(null, {
        status: 302,
        headers: {
          Location: new URL(
            user?.role === "admin" && user.active === 1
              ? "/admin-dashboard.html"
              : "/admin-login.html",
            url,
          ).toString(),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (url.pathname === "/api/admin/setup-status") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingAdminSetupStatus(
          request,
          env.CATALOG,
          Boolean(env.ADMIN_BOOTSTRAP_TOKEN),
        );
      } catch (error) {
        console.error("Admin setup status failed", error);
        return jsonResponse(request, 503, { error: "Admin setup status temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/admin/first-setup") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingAdminFirstSetup(
          request,
          env.CATALOG,
          env.ADMIN_BOOTSTRAP_TOKEN,
        );
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Admin first setup failed", error);
        return jsonResponse(request, 503, { error: "Admin setup temporarily unavailable" });
      }
    }

    if (url.pathname.startsWith("/api/admin-mfa/")) {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingAdminMfa(request, env.CATALOG, env.ADMIN_MFA_KEY);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging admin MFA failed", error);
        return jsonResponse(request, 503, { error: "Admin MFA temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/staging/login") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingLogin(request, env.CATALOG, "customer", env.ADMIN_MFA_KEY);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging login failed", error);
        return jsonResponse(request, 503, { error: "Staging login temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/signin") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingLogin(request, env.CATALOG, "customer", env.ADMIN_MFA_KEY);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Customer sign-in failed", error);
        return jsonResponse(request, 503, { error: "Customer sign-in temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/signup") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingSignup(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Customer signup failed", error);
        return jsonResponse(request, 503, { error: "Customer signup temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/seller-signin") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingLogin(request, env.CATALOG, "seller", env.ADMIN_MFA_KEY);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Seller sign-in failed", error);
        return jsonResponse(request, 503, { error: "Seller sign-in temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/admin-signin") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingLogin(request, env.CATALOG, "admin", env.ADMIN_MFA_KEY);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging admin sign-in failed", error);
        return jsonResponse(request, 503, { error: "Admin sign-in temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/employee-signin") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingLogin(request, env.CATALOG, "employee", env.ADMIN_MFA_KEY);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Employee sign-in failed", error);
        return jsonResponse(request, 503, { error: "Employee sign-in temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/account/change-password") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        const user = await stagingUser(request, env.CATALOG);
        if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
        if (user.role !== "employee" || user.active !== 1) {
          return jsonResponse(request, 403, { error: "Employee account required" });
        }
        const data = await readJson(request);
        const currentPassword = typeof data.current_password === "string" ? data.current_password : "";
        const newPassword = typeof data.new_password === "string" ? data.new_password : "";
        if (newPassword.length < 8 || newPassword.length > 128) {
          throw new TypeError("New password must be 8-128 characters");
        }
        const credential = await env.CATALOG.prepare(
          "SELECT password_hash FROM staging_credentials WHERE user_id=?",
        ).bind(user.id).first<{ password_hash: string }>();
        if (!credential || !(await verifyStagingPassword(currentPassword, credential.password_hash))) {
          return jsonResponse(request, 403, { error: "Current password is incorrect" });
        }
        const hash = await makeStagingPassword(newPassword);
        const now = Math.floor(Date.now()/1000);
        await env.CATALOG.batch([
          env.CATALOG.prepare("UPDATE staging_credentials SET password_hash=?,updated_at=? WHERE user_id=?")
            .bind(hash, new Date().toISOString(), user.id),
          env.CATALOG.prepare("UPDATE staging_employees SET must_change_password=0,updated_at=? WHERE user_id=?")
            .bind(new Date().toISOString(), user.id),
          env.CATALOG.prepare("UPDATE staging_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL")
            .bind(now, user.id),
          env.CATALOG.prepare(`INSERT INTO staging_team_audit(actor_id,target_id,action,details,created_at)
            VALUES(?,?,?,?,?)`).bind(user.id, user.id, "password_changed", "{}", new Date().toISOString()),
        ]);
        return jsonResponse(request, 200, { message: "Password changed. Sign in again." });
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Employee password change failed", error);
        return jsonResponse(request, 503, { error: "Password could not be changed" });
      }
    }

    if (url.pathname.startsWith("/api/team/")) {
      try {
        return await stagingTeamApi(request, env.CATALOG, url);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Team management failed", error);
        return jsonResponse(request, 503, { error: "Team management temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/seller-register") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingSellerRegister(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Seller registration failed", error);
        return jsonResponse(request, 503, { error: "Seller registration temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/staging/logout" || url.pathname === "/api/signout") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingLogout(request, env.CATALOG);
      } catch (error) {
        console.error("Staging logout failed", error);
        return jsonResponse(request, 503, { error: "Staging logout temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/me") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      const user = await stagingUser(request, env.CATALOG);
      return jsonResponse(request, 200, {
        user: user
          ? {
              id: user.id,
              fullname: user.fullname,
              email: user.email,
              role: user.role,
            }
          : null,
        staff: null,
      });
    }

    if (url.pathname === "/api/seller-status") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        const user = await stagingUser(request, env.CATALOG);
        if (!user) return jsonResponse(request, 401, { error: "Sign in required" });
        if (user.role !== "seller_pending" && user.role !== "seller") {
          return jsonResponse(request, 403, { error: "Seller account required" });
        }
        const application = await env.CATALOG.prepare(`SELECT id,shop,status,submitted_at
          FROM staging_seller_applications WHERE user_id=?`)
          .bind(user.id)
          .first<{ id: number; shop: string; status: string; submitted_at: string }>();
        return jsonResponse(request, 200, { application: application ?? null });
      } catch (error) {
        console.error("Seller application status failed", error);
        return jsonResponse(request, 503, { error: "Seller application status temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/seller/dashboard") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingSellerDashboard(request, env.CATALOG);
      } catch (error) {
        console.error("Seller dashboard failed", error);
        return jsonResponse(request, 503, { error: "Seller dashboard temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/seller/products") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingSellerProducts(request, env.CATALOG);
      } catch (error) {
        console.error("Seller product request failed", error);
        return jsonResponse(request, 503, { error: "Seller products temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/seller/product-create") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingSellerProductCreate(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Seller product submission failed", error);
        return jsonResponse(request, 503, { error: "Product submission temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/seller/product-update") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingSellerProductUpdate(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Seller product update failed", error);
        return jsonResponse(request, 503, { error: "Product update temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/seller/product-delete") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingSellerProductDelete(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Seller product removal failed", error);
        return jsonResponse(request, 503, { error: "Product removal temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/seller/product-options") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingSellerProductOptions(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Seller product options failed", error);
        return jsonResponse(request, 503, { error: "Product options temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/seller/product-variants") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingSellerProductVariants(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Seller product variant request failed", error);
        return jsonResponse(request, 503, { error: "Product variants temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/seller/orders") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingSellerOrders(request, env.CATALOG);
      } catch (error) {
        console.error("Seller order list failed", error);
        return jsonResponse(request, 503, { error: "Seller orders temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/admin/applications") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        const user = await stagingAdminRequired(request, env.CATALOG, "sellers_read");
        if (user instanceof Response) return user;
        const applications = await env.CATALOG.prepare(`SELECT a.id,a.user_id,a.shop,
          a.phone,a.category,a.about,a.status,a.submitted_at,a.reviewed_at,
          u.fullname,c.email
          FROM staging_seller_applications a
          JOIN staging_users u ON u.id=a.user_id
          JOIN staging_credentials c ON c.user_id=u.id
          ORDER BY CASE a.status WHEN 'pending' THEN 0 ELSE 1 END,a.id DESC
          LIMIT 100`)
          .all<{
            id: number;
            user_id: number;
            shop: string;
            phone: string;
            category: string;
            about: string;
            status: string;
            submitted_at: string;
            reviewed_at: string | null;
            fullname: string;
            email: string;
          }>();
        return jsonResponse(request, 200, { applications: applications.results });
      } catch (error) {
        console.error("Admin seller application list failed", error);
        return jsonResponse(request, 503, { error: "Seller applications temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/admin/products") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingAdminProducts(request, env.CATALOG);
      } catch (error) {
        console.error("Admin product queue failed", error);
        return jsonResponse(request, 503, { error: "Product queue temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/admin/categories") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingAdminCategories(request, env.CATALOG);
      } catch (error) {
        console.error("Admin category list failed", error);
        return jsonResponse(request, 503, { error: "Categories temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/admin/categories/save") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingAdminCategorySave(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Admin category save failed", error);
        return jsonResponse(request, 503, { error: "Category could not be saved" });
      }
    }

    if (url.pathname === "/api/admin/categories/delete") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingAdminCategoryDelete(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Admin category delete failed", error);
        return jsonResponse(request, 503, { error: "Category could not be deleted" });
      }
    }

    if (url.pathname === "/api/admin/website-settings") {
      if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "POST") {
        return jsonResponse(request, 405, { error: "Use GET, HEAD or POST" });
      }
      try {
        return await stagingAdminWebsiteSettings(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Admin website settings failed", error);
        return jsonResponse(request, 503, { error: "Website settings temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/admin/banners") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingAdminBanners(request, env.CATALOG);
      } catch (error) {
        console.error("Admin banner list failed", error);
        return jsonResponse(request, 503, { error: "Banners temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/admin/banners/save") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingAdminBanners(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Admin banner save failed", error);
        return jsonResponse(request, 503, { error: "Banner could not be saved" });
      }
    }

    if (url.pathname === "/api/admin/banners/delete") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingAdminBannerDelete(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Admin banner delete failed", error);
        return jsonResponse(request, 503, { error: "Banner could not be deleted" });
      }
    }

    if (url.pathname === "/api/seller/store") {
      if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "POST") {
        return jsonResponse(request, 405, { error: "Use GET, HEAD or POST" });
      }
      try {
        return await stagingSellerStore(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Seller store settings failed", error);
        return jsonResponse(request, 503, { error: "Store settings temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/store-changes") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingStoreChanges(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Store change list failed", error);
        return jsonResponse(request, 503, { error: "Store requests temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/store-changes/review" || url.pathname === "/api/store-changes/withdraw") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        const action = url.pathname.endsWith("/review") ? "review" : "withdraw";
        return await stagingStoreChangeAction(request, env.CATALOG, action);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Store change action failed", error);
        return jsonResponse(request, 503, { error: "Store request could not be updated" });
      }
    }

    if (url.pathname === "/api/admin/accounts") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingAdminCreateAccount(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Admin account creation failed", error);
        return jsonResponse(request, 503, { error: "Admin account could not be created" });
      }
    }

    if (url.pathname === "/api/admin/review") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        const user = await stagingAdminRequired(request, env.CATALOG, "sellers_manage");
        if (user instanceof Response) return user;
        const data = await readJson(request);
        const applicationId = Number(data.application_id);
        const decision = data.decision;
        if (!Number.isSafeInteger(applicationId) || applicationId <= 0) {
          throw new TypeError("Invalid application ID");
        }
        if (decision !== "approved" && decision !== "rejected") {
          throw new TypeError("Choose approved or rejected");
        }
        const now = new Date().toISOString();
        const results = await env.CATALOG.batch([
          env.CATALOG.prepare(`UPDATE staging_seller_applications
            SET status=?,reviewed_at=?
            WHERE id=? AND status='pending'
              AND EXISTS(SELECT 1 FROM staging_users
                WHERE id=staging_seller_applications.user_id AND role='seller_pending')`)
            .bind(decision, now, applicationId),
          env.CATALOG.prepare(`UPDATE staging_users SET role='seller',revision=revision+1
            WHERE role='seller_pending' AND ?='approved'
              AND EXISTS(SELECT 1 FROM staging_seller_applications
                WHERE id=? AND status='approved' AND user_id=staging_users.id)`)
            .bind(decision, applicationId),
          env.CATALOG.prepare(`INSERT INTO catalog_stores
            (owner_user_id,name,active,category,about,created_at)
            SELECT a.user_id,a.shop,1,a.category,a.about,?
            FROM staging_seller_applications a
            JOIN staging_users u ON u.id=a.user_id
            WHERE a.id=? AND a.status='approved' AND u.role='seller'
              AND NOT EXISTS(SELECT 1 FROM catalog_stores s
                WHERE s.owner_user_id=a.user_id)`)
            .bind(now, applicationId),
          env.CATALOG.prepare(`INSERT INTO staging_audit_events
            (actor_id,event,target_type,target_id,created_at)
            SELECT ?,'seller_application_' || ?, 'seller_application', ?, ?
            WHERE EXISTS(SELECT 1 FROM staging_seller_applications
              WHERE id=? AND status=? AND reviewed_at=?)
              AND NOT EXISTS(SELECT 1 FROM staging_audit_events
                WHERE actor_id=? AND event='seller_application_' || ?
                  AND target_type='seller_application' AND target_id=? AND created_at=?)`)
            .bind(
              user.id,
              decision,
              applicationId,
              now,
              applicationId,
              decision,
              now,
              user.id,
              decision,
              applicationId,
              now,
            ),
        ]);
        if (results[0].meta.changes !== 1) {
          return jsonResponse(request, 409, { error: "Application not found, already reviewed, or not eligible" });
        }
        if (decision === "approved" && results[2].meta.changes !== 1) {
          return jsonResponse(request, 409, { error: "Seller store could not be created" });
        }
        return jsonResponse(request, 200, { message: `Application ${decision}` });
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Admin seller application review failed", error);
        return jsonResponse(request, 503, { error: "Seller application review temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/admin/product-review") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingAdminProductReview(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Admin product review failed", error);
        return jsonResponse(request, 503, { error: "Product review temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/account/recovery-requests") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingRecoveryRequests(request, env.CATALOG, url);
      } catch (error) {
        console.error("Owner recovery request list failed", error);
        return jsonResponse(request, 503, { error: "Recovery requests temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/account/reset-request") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingRecoveryRequest(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Account recovery request failed", error);
        return jsonResponse(request, 503, { error: "Recovery request temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/account/reset-issue") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingRecoveryIssue(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Owner recovery token issue failed", error);
        return jsonResponse(request, 503, { error: "Recovery token could not be issued" });
      }
    }

    if (url.pathname === "/api/account/reset") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingRecoveryReset(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Account password reset failed", error);
        return jsonResponse(request, 503, { error: "Password reset temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/tickets") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        if (url.search) return jsonResponse(request, 400, { error: "Unknown ticket filter" });
        return await stagingTicketList(request, env.CATALOG);
      } catch (error) {
        console.error("Support ticket list failed", error);
        return jsonResponse(request, 503, { error: "Support tickets temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/tickets/create") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingTicketCreate(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Support ticket creation failed", error);
        return jsonResponse(request, 503, { error: "Support request could not be created" });
      }
    }

    if (url.pathname === "/api/tickets/reply") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingTicketReply(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Support ticket reply failed", error);
        return jsonResponse(request, 503, { error: "Ticket reply could not be saved" });
      }
    }

    if (url.pathname === "/api/tickets/status") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingTicketStatus(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Support ticket status update failed", error);
        return jsonResponse(request, 503, { error: "Ticket status could not be updated" });
      }
    }

    if (url.pathname === "/api/finance") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingFinance(request, env.CATALOG);
      } catch (error) {
        console.error("Staging finance read failed", error);
        return jsonResponse(request, 503, { error: "Financial data temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/finance/collect") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingFinanceCollect(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        if (error instanceof Error && /UNIQUE constraint failed/.test(error.message)) {
          return jsonResponse(request, 409, { error: "COD collection already recorded" });
        }
        console.error("Manual COD collection failed", error);
        return jsonResponse(request, 503, { error: "COD collection could not be recorded" });
      }
    }

    if (url.pathname === "/api/finance/payout-request") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingPayoutRequest(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        if (error instanceof Error && /UNIQUE constraint failed/.test(error.message)) {
          return jsonResponse(request, 409, { error: "Duplicate payout request; refresh your balance" });
        }
        console.error("Seller payout request failed", error);
        return jsonResponse(request, 503, { error: "Payout request could not be recorded" });
      }
    }

    if (url.pathname === "/api/finance/payout-status") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingPayoutStatus(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Payout review failed", error);
        return jsonResponse(request, 503, { error: "Payout status could not be updated" });
      }
    }

    if (url.pathname.startsWith("/api/financial-approvals/")) {
      try {
        return await stagingFinancialApprovalApi(request, env.CATALOG, url);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Financial approval workflow failed", error);
        return jsonResponse(request, 503, { error: "Financial approval service temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/customer/cart") {
      try {
        if (request.method !== "GET" && request.method !== "POST") {
          return jsonResponse(request, 405, { error: "Use GET or POST" });
        }
        return await stagingCart(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging cart failed", error);
        return jsonResponse(request, 503, { error: "Staging cart temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/customer/profile") {
      if (request.method !== "GET" && request.method !== "POST") {
        return jsonResponse(request, 405, { error: "Use GET or POST" });
      }
      try {
        return await stagingCustomerProfile(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging customer profile failed", error);
        return jsonResponse(request, 503, { error: "Customer profile temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/experience/profile") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        if (url.search) return jsonResponse(request, 400, { error: "Unknown profile filter" });
        return await stagingExperienceProfile(request, env.CATALOG);
      } catch (error) {
        console.error("Staging customer profile view failed", error);
        return jsonResponse(request, 503, { error: "Customer profile temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/experience/address") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingCustomerAddressSave(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging customer address save failed", error);
        return jsonResponse(request, 503, { error: "Address could not be saved" });
      }
    }

    if (url.pathname === "/api/experience/address-delete") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingCustomerAddressDelete(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging customer address delete failed", error);
        return jsonResponse(request, 503, { error: "Address could not be deleted" });
      }
    }

    if (url.pathname === "/api/wishlist/status") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingWishlistStatus(request, env.CATALOG, url);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging wishlist status failed", error);
        return jsonResponse(request, 503, { error: "Wishlist status temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/wishlist") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        if (url.search) return jsonResponse(request, 400, { error: "Unknown wishlist filter" });
        return await stagingWishlist(request, env.CATALOG);
      } catch (error) {
        console.error("Staging wishlist read failed", error);
        return jsonResponse(request, 503, { error: "Wishlist temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/wishlist/save") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingWishlistSave(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging wishlist save failed", error);
        return jsonResponse(request, 503, { error: "Wishlist could not be saved" });
      }
    }

    if (url.pathname === "/api/notifications") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        if (url.search) return jsonResponse(request, 400, { error: "Unknown notification filter" });
        return await stagingNotifications(request, env.CATALOG);
      } catch (error) {
        console.error("Staging notifications failed", error);
        return jsonResponse(request, 503, { error: "Notifications temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/notifications/preferences") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingNotificationPreferences(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging notification preferences failed", error);
        return jsonResponse(request, 503, { error: "Preferences could not be saved" });
      }
    }

    if (url.pathname === "/api/notifications/watch") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingNotificationWatch(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging product alert update failed", error);
        return jsonResponse(request, 503, { error: "Product alert could not be saved" });
      }
    }

    if (url.pathname === "/api/notifications/read") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingNotificationRead(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging notification read failed", error);
        return jsonResponse(request, 503, { error: "Notification could not be updated" });
      }
    }

    if (url.pathname === "/api/orders") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        if (url.search) return jsonResponse(request, 400, { error: "Unknown order filter" });
        return await stagingOrders(request, env.CATALOG);
      } catch (error) {
        console.error("Staging order history failed", error);
        return jsonResponse(request, 503, { error: "Order history temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/orders/cancel") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingCancelOrder(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Staging order cancellation failed", error);
        return jsonResponse(request, 503, { error: "Order item could not be cancelled" });
      }
    }

    if (url.pathname === "/api/orders/item-status") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingOrderItemStatus(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Seller order status update failed", error);
        return jsonResponse(request, 503, { error: "Order status update temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/orders/tracking") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingOrderTracking(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        console.error("Seller tracking update failed", error);
        return jsonResponse(request, 503, { error: "Tracking update temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/cart/quote") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingQuote(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        if (error instanceof RangeError) return jsonResponse(request, 409, { error: error.message });
        console.error("Staging quote failed", error);
        return jsonResponse(request, 503, { error: "Staging quote temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/orders/place") {
      if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
      try {
        return await stagingPlaceOrder(request, env.CATALOG);
      } catch (error) {
        if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
        if (error instanceof RangeError) return jsonResponse(request, 409, { error: error.message });
        console.error("Staging order placement failed", error);
        return jsonResponse(request, 503, { error: "Order could not be placed" });
      }
    }

    if (url.pathname === "/api/orders/history") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(request, 405, { error: "Use GET" });
      }
      try {
        return await stagingOrderHistory(request, env.CATALOG, url);
      } catch (error) {
        console.error("Staging order status history failed", error);
        return jsonResponse(request, 503, { error: "Order status history temporarily unavailable" });
      }
    }

    if (url.pathname === "/api/staging/status") {
      validateSearchParams(url.searchParams, new Set(), "Unknown staging status filter");
      const migration10 = await env.CATALOG
        .prepare(
          "SELECT version FROM staging_migrations WHERE version = ?",
        )
        .bind("0010_staging_transaction_projection")
        .first<{ version: string }>();
      const migration11 = await env.CATALOG
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='staging_credentials'",
        )
        .first<{ name: string }>();
      const migration12 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0012_atomic_staging_checkout")
        .first<{ version: string }>();
      const migration13 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0013_customer_session_api")
        .first<{ version: string }>();
      const migration14 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0014_staging_auth_limits")
        .first<{ version: string }>();
      const migration15 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0015_staging_customer_profile")
        .first<{ version: string }>();
      const migration16 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0016_staging_order_history_and_cancel")
        .first<{ version: string }>();
      const migration17 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0017_staging_customer_wishlist")
        .first<{ version: string }>();
      const migration18 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0018_staging_customer_notifications")
        .first<{ version: string }>();
      const migration19 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0019_staging_customer_addresses")
        .first<{ version: string }>();
      const migration20 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0020_staging_verified_customer_reviews")
        .first<{ version: string }>();
      const migration21 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0021_staging_seller_applications")
        .first<{ version: string }>();
      const migration22 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0022_staging_admin_mfa")
        .first<{ version: string }>();
      const migration23 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0023_staging_recovery_support_finance")
        .first<{ version: string }>();
      const migration24 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0024_catalog_product_moderation")
        .first<{ version: string }>();
      const migration25 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0025_staging_homepage_content")
        .first<{ version: string }>();
      const migration26 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0026_store_identity_change_requests")
        .first<{ version: string }>();
      const migration27 = await env.CATALOG
        .prepare("SELECT version FROM staging_migrations WHERE version = ?")
        .bind("0027_staging_employee_management")
        .first<{ version: string }>();
      const complete = Boolean(
        migration10?.version === "0010_staging_transaction_projection" &&
        migration11?.name === "staging_credentials" &&
        migration12?.version === "0012_atomic_staging_checkout" &&
        migration13?.version === "0013_customer_session_api" &&
        migration14?.version === "0014_staging_auth_limits" &&
        migration15?.version === "0015_staging_customer_profile" &&
        migration16?.version === "0016_staging_order_history_and_cancel" &&
        migration17?.version === "0017_staging_customer_wishlist" &&
        migration18?.version === "0018_staging_customer_notifications" &&
        migration19?.version === "0019_staging_customer_addresses" &&
        migration20?.version === "0020_staging_verified_customer_reviews" &&
        migration21?.version === "0021_staging_seller_applications" &&
        migration22?.version === "0022_staging_admin_mfa" &&
        migration23?.version === "0023_staging_recovery_support_finance" &&
        migration24?.version === "0024_catalog_product_moderation" &&
        migration25?.version === "0025_staging_homepage_content" &&
        migration26?.version === "0026_store_identity_change_requests" &&
        migration27?.version === "0027_staging_employee_management",
      );
      return jsonResponse(request, 200, {
        migration_complete: complete,
        production_cutover: false,
        live_d1: false,
        live_r2: false,
        live_dns: false,
        write_routes: "staging_only",
        completed: [
          "public_catalog",
          "staging_identity",
          "customer_signup",
          "seller_application_submission",
          "seller_application_review_api",
          "admin_auth_mfa",
          "admin_category_management",
          "admin_homepage_settings_and_text_banners",
          "seller_store_identity_change_approval",
          "seller_dashboard_and_manual_delivery",
          "seller_product_submission_and_admin_moderation",
          "customer_session_read_api",
          "staging_auth_rate_limits",
          "staging_cart",
          "staging_customer_profile",
          "staging_customer_order_history",
          "staging_customer_item_cancellation",
          "staging_customer_wishlist",
          "staging_customer_notifications",
          "staging_customer_address_book",
          "staging_verified_customer_reviews",
          "customer_frontend_assets",
          "atomic_staging_cod_checkout",
          "owner_assisted_account_recovery",
          "customer_support_tickets",
          "manual_refund_workflow",
          "manual_cod_collection_ledger",
          "seller_payout_workflow",
          "independent_financial_approvals",
          "financial_audit_trail",
          "private_media_metadata_schema",
        ],
        unavailable: [
          "live_import",
          "live_checkout",
          "automated_account_recovery_delivery",
          "employee_and_seller_team_permissions",
          "automated_payment_refunds",
          "payment_integrations",
          "courier_integrations",
          "private_media_delivery",
          "production_deploy",
        ],
      });
    }

    const privateCustomerPages = new Set([
      "/cart.html",
      "/profile.html",
      "/orders.html",
      "/wishlist.html",
      "/notifications.html",
    ]);
    const privateSellerPages = new Set(["/seller-pending.html"]);
    const privateApprovedSellerPages = new Set(["/seller-dashboard.html"]);
    const privateAdminPages = new Set(["/admin-dashboard.html", "/team.html"]);
    const publicAuthPages = new Set([
      "/signin.html",
      "/signup.html",
      "/become-seller.html",
      "/seller-signin.html",
      "/admin-login.html",
      "/admin-setup.html",
      "/account-recovery.html",
    ]);
    const privateSupportPages = new Set(["/support-inbox-staging.html"]);
    const isStaticAsset = /\.(?:css|js|mjs|png|jpe?g|webp|svg|ico|woff2?|ttf|json)$/i
      .test(url.pathname);
    if (
      env.ASSETS &&
      !url.pathname.startsWith("/api/") &&
      (privateCustomerPages.has(url.pathname) ||
        privateSellerPages.has(url.pathname) ||
      privateApprovedSellerPages.has(url.pathname) ||
      privateAdminPages.has(url.pathname) ||
      privateSupportPages.has(url.pathname) ||
        publicAuthPages.has(url.pathname) ||
        isStaticAsset)
    ) {
      if (privateCustomerPages.has(url.pathname)) {
        const user = await stagingUser(request, env.CATALOG);
        if (!user || user.role !== "customer" || user.active !== 1) {
          const signIn = new URL("/signin.html", url);
          signIn.searchParams.set("next", `${url.pathname}${url.search}`);
          return new Response(null, {
            status: 302,
            headers: {
              Location: signIn.toString(),
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          });
        }
      }
      if (privateSellerPages.has(url.pathname)) {
        const user = await stagingUser(request, env.CATALOG);
        if (!user || (user.role !== "seller_pending" && user.role !== "seller")) {
          const signIn = new URL("/seller-signin.html", url);
          signIn.searchParams.set("next", `${url.pathname}${url.search}`);
          return new Response(null, {
            status: 302,
            headers: {
              Location: signIn.toString(),
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          });
        }
      }
      if (privateApprovedSellerPages.has(url.pathname)) {
        const user = await stagingUser(request, env.CATALOG);
        if (!user || user.role !== "seller" || user.active !== 1) {
          const signIn = new URL("/seller-signin.html", url);
          signIn.searchParams.set("next", "/seller-dashboard.html");
          return new Response(null, {
            status: 302,
            headers: {
              Location: signIn.toString(),
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          });
        }
      }
      if (privateAdminPages.has(url.pathname)) {
        const user = await stagingUser(request, env.CATALOG);
        if (!user || user.active !== 1 ||
          (url.pathname === "/team.html"
            ? !["admin", "employee"].includes(user.role)
            : user.role !== "admin")) {
          const signIn = new URL("/admin-login.html", url);
          signIn.searchParams.set("next", "/admin-dashboard.html");
          return new Response(null, {
            status: 302,
            headers: {
              Location: signIn.toString(),
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          });
        }
      }
      if (privateSupportPages.has(url.pathname)) {
        const user = await stagingUser(request, env.CATALOG);
        if (
          !user ||
          user.active !== 1 ||
          !["customer", "seller", "admin"].includes(user.role)
        ) {
          const signIn = new URL("/signin.html", url);
          signIn.searchParams.set("next", "/support-inbox-staging.html");
          return new Response(null, {
            status: 302,
            headers: {
              Location: signIn.toString(),
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          });
        }
      }
      const asset = await env.ASSETS.fetch(request);
      if (
        !privateCustomerPages.has(url.pathname) &&
        !privateSellerPages.has(url.pathname) &&
        !privateApprovedSellerPages.has(url.pathname) &&
        !privateAdminPages.has(url.pathname) &&
        !privateSupportPages.has(url.pathname) &&
        !publicAuthPages.has(url.pathname)
      ) {
        return asset;
      }
      const headers = new Headers(asset.headers);
      headers.set("Cache-Control", "private, no-store");
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(asset.body, {
        status: asset.status,
        statusText: asset.statusText,
        headers,
      });
    }

    if (
      url.pathname !== "/api/products" &&
      url.pathname !== "/api/product" &&
      url.pathname !== "/api/product/metadata" &&
      url.pathname !== "/api/categories" &&
      url.pathname !== "/api/catalog/facets" &&
      url.pathname !== "/api/catalog/search" &&
      url.pathname !== "/api/business/storefront" &&
      url.pathname !== "/api/reviews" &&
      url.pathname !== "/api/staging/status" &&
      url.pathname !== "/api/me" &&
      url.pathname !== "/api/seller-status" &&
      url.pathname !== "/api/customer/profile" &&
      url.pathname !== "/api/experience/profile" &&
      url.pathname !== "/api/experience/address" &&
      url.pathname !== "/api/experience/address-delete" &&
      url.pathname !== "/api/orders" &&
      url.pathname !== "/api/orders/cancel" &&
      url.pathname !== "/api/orders/history" &&
      url.pathname !== "/api/wishlist" &&
      url.pathname !== "/api/wishlist/status" &&
      url.pathname !== "/api/wishlist/save" &&
      url.pathname !== "/api/notifications" &&
      url.pathname !== "/api/notifications/preferences" &&
      url.pathname !== "/api/notifications/watch" &&
      url.pathname !== "/api/notifications/read" &&
      url.pathname !== "/api/reviews/save" &&
      url.pathname !== "/api/reviews/delete" &&
      !isSitemap &&
      !isRobots &&
      !isInfoPage &&
      !isSupportCenter &&
      !isJournalIndex &&
      !isJournalArticle &&
      !isHomepage &&
      !isProductPage &&
      !isPublicMedia &&
      !isCatalogPage &&
      !isStorefrontPage
    ) {
      const acceptsHtml =
        request.headers.get("Accept")?.toLowerCase().includes("text/html") ??
        false;
      const isAssetPath =
        /\.(?:css|js|mjs|png|jpe?g|webp|svg|ico|woff2?|ttf|map)$/i.test(
          url.pathname,
        );
      if (acceptsHtml && !url.pathname.startsWith("/api/") && !isAssetPath) {
        return brandedNotFound(request);
      }
      return jsonResponse(request, 404, { error: "Not found" });
    }

    try {
      if (isPublicMedia) {
        return await servePublicMedia(
          request,
          env.CATALOG,
          env.PUBLIC_MEDIA,
          url,
        );
      }

      if (isRobots) return renderRobots(request, url);

      if (isSitemap) return await renderSitemap(request, env.CATALOG, url);

      if (isInfoPage) return renderInfoPage(request, url);

      if (isSupportCenter) return renderSupportCenter(request);

      if (isJournalIndex) {
        return await renderJournalIndex(request, env.CATALOG, url);
      }

      if (isJournalArticle) {
        return await renderJournalArticle(request, env.CATALOG, url);
      }

      if (isHomepage) {
        return await renderHomepage(
          request,
          env.CATALOG,
          url,
          Boolean(env.PUBLIC_MEDIA),
        );
      }

      if (isProductPage) {
        return await renderProductPage(
          request,
          env.CATALOG,
          url,
          Boolean(env.PUBLIC_MEDIA),
        );
      }

      if (isCatalogPage) {
        return await renderCatalogPage(
          request,
          env.CATALOG,
          url,
          url.pathname === "/category.html",
        );
      }
      if (isStorefrontPage) {
        return await renderStorefrontPage(
          request,
          env.CATALOG,
          url,
          Boolean(env.PUBLIC_MEDIA),
        );
      }

      if (url.pathname === "/api/categories") {
        return jsonResponse(request, 200, {
          categories: await listCategories(env.CATALOG),
        });
      }

      if (url.pathname === "/api/catalog/facets") {
        validateSearchParams(
          url.searchParams,
          new Set(),
          "Catalog facets do not accept filters",
        );
        return jsonResponse(request, 200, await listCatalogFacets(env.CATALOG));
      }

      if (url.pathname === "/api/catalog/search") {
        const filters = catalogFilters(url);
        return jsonResponse(
          request,
          200,
          await searchCatalog(env.CATALOG, filters),
        );
      }

      if (url.pathname === "/api/product/metadata") {
        validateSearchParams(
          url.searchParams,
          new Set(["id"]),
          "Unknown or duplicate product metadata filter",
        );
        const id = boundedIdentifier(url.searchParams.get("id"));
        if (!id) throw new TypeError("Invalid product ID");
        return jsonResponse(
          request,
          200,
          await getProductMetadata(env.CATALOG, id),
        );
      }

      if (url.pathname === "/api/business/storefront") {
        return jsonResponse(
          request,
          200,
          await getStorefront(env.CATALOG, url),
        );
      }

      if (url.pathname === "/api/reviews/save") {
        if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
        try {
          return await stagingCustomerReviewSave(request, env.CATALOG);
        } catch (error) {
          if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
          console.error("Staging review save failed", error);
          return jsonResponse(request, 503, { error: "Review could not be saved" });
        }
      }

      if (url.pathname === "/api/reviews/delete") {
        if (request.method !== "POST") return jsonResponse(request, 405, { error: "Use POST" });
        try {
          return await stagingCustomerReviewDelete(request, env.CATALOG);
        } catch (error) {
          if (error instanceof TypeError) return jsonResponse(request, 400, { error: error.message });
          console.error("Staging review delete failed", error);
          return jsonResponse(request, 503, { error: "Review could not be removed" });
        }
      }

      if (url.pathname === "/api/reviews") {
        const viewer = await stagingUser(request, env.CATALOG);
        return jsonResponse(
          request,
          200,
          await getPublicReviews(
            env.CATALOG,
            url,
            viewer?.role === "customer" && viewer.active === 1 ? viewer.id : null,
          ),
        );
      }

      if (url.pathname === "/api/products") {
        return jsonResponse(request, 200, {
          products: await listProducts(env.CATALOG),
        });
      }

      const rawId = url.searchParams.get("id");
      if (!rawId || !/^-?\d+$/.test(rawId)) {
        return jsonResponse(request, 400, { error: "Invalid product ID" });
      }
      const id = Number(rawId);
      if (!Number.isSafeInteger(id)) {
        return jsonResponse(request, 200, { product: null });
      }

      const product = await getProduct(env.CATALOG, id);
      if (!product) return jsonResponse(request, 200, { product: null });
      return jsonResponse(request, 200, {
        product: { ...product, ...(await productOptions(env.CATALOG, id)) },
      });
    } catch (error) {
      if (isJournalIndex) {
        if (error instanceof TypeError) {
          return productPageError(request, 400, error.message);
        }
        if (error instanceof RangeError) {
          return productPageError(request, 404, error.message);
        }
        console.error("Staging journal index failed", error);
        return productPageError(
          request,
          503,
          "Journal temporarily unavailable",
        );
      }
      if (isJournalArticle) {
        if (error instanceof TypeError) {
          return productPageError(request, 400, error.message);
        }
        if (error instanceof RangeError) {
          return productPageError(request, 404, error.message);
        }
        console.error("Staging journal article failed", error);
        return productPageError(
          request,
          503,
          "Article temporarily unavailable",
        );
      }
      if (isStorefrontPage) {
        if (error instanceof TypeError) {
          return productPageError(request, 400, error.message);
        }
        if (error instanceof RangeError) {
          const status = error.message === "Store not found" ? 404 : 400;
          return productPageError(request, status, error.message);
        }
        console.error("Staging store page failed", error);
        return productPageError(
          request,
          503,
          "Store page temporarily unavailable",
        );
      }
      if (isCatalogPage) {
        if (error instanceof TypeError) {
          return productPageError(request, 400, error.message);
        }
        if (error instanceof RangeError) {
          const status = error.message === "Page not found" ? 404 : 400;
          return productPageError(request, status, error.message);
        }
        console.error("Staging catalog page failed", error);
        return productPageError(
          request,
          503,
          "Catalogue temporarily unavailable",
        );
      }
      if (isProductPage) {
        if (error instanceof TypeError) {
          return productPageError(request, 400, error.message);
        }
        if (error instanceof RangeError) {
          return productPageError(request, 404, error.message);
        }
        console.error("Staging product page failed", error);
        return productPageError(
          request,
          503,
          "Product page temporarily unavailable",
        );
      }
      if (isInfoPage && error instanceof TypeError) {
        return productPageError(request, 400, error.message);
      }
      if (error instanceof TypeError) {
        return jsonResponse(request, 400, { error: error.message });
      }
      if (error instanceof RangeError) {
        const status =
          error.message === "Page not found" ||
          error.message === "Product not found" ||
          error.message === "Store not found" ||
          error.message === "Review target not found"
            ? 404
            : 400;
        return jsonResponse(request, status, { error: error.message });
      }
      if (isInfoPage) {
        console.error("Staging information page failed", error);
        return productPageError(
          request,
          503,
          "Information page temporarily unavailable",
        );
      }
      if (isHomepage) {
        console.error("Staging homepage failed", error);
        return productPageError(
          request,
          503,
          "Homepage temporarily unavailable",
        );
      }
      console.error("Staging catalog query failed", error);
      return jsonResponse(request, 503, {
        error: "Catalog temporarily unavailable",
      });
    }
  },
} satisfies ExportedHandler<Env>;

export default worker;
