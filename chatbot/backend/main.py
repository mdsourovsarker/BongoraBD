from datetime import datetime
from pathlib import Path
from uuid import uuid4
import re
import time
from collections import defaultdict, deque
import logging

from fastapi import FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator
from mysql.connector.errors import Error

from .config import settings
from .chat_repository import ChatRepository
from .database import create_connection_pool
from .ai_brain import AIBrain, AIResult
from .marketplace_client import CatalogUnavailable, MarketplaceCatalog
from secrets import compare_digest
import json
from .rule_repository import RuleRepository

app = FastAPI(title=f"{settings.brand_name} Chatbot")

logger = logging.getLogger("bongorabd")

rate_windows: dict[str, deque[float]] = defaultdict(deque)
RATE_LIMIT_REQUESTS = 60
RATE_LIMIT_WINDOW_SECONDS = 60
MAX_RATE_LIMIT_CLIENTS = 10000


@app.middleware("http")
async def security_headers(request: Request, call_next):
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    for tracked_ip, tracked_window in list(rate_windows.items()):
        while tracked_window and now - tracked_window[0] > RATE_LIMIT_WINDOW_SECONDS:
            tracked_window.popleft()
        if not tracked_window:
            rate_windows.pop(tracked_ip, None)
    if client_ip not in rate_windows and len(rate_windows) >= MAX_RATE_LIMIT_CLIENTS:
        oldest_ip = min(rate_windows, key=lambda ip: rate_windows[ip][-1])
        rate_windows.pop(oldest_ip, None)
    window = rate_windows[client_ip]
    while window and now - window[0] > RATE_LIMIT_WINDOW_SECONDS:
        window.popleft()
    if len(window) >= RATE_LIMIT_REQUESTS:
        logger.warning("Rate limit reached for chat client")
        return JSONResponse(
            status_code=429,
            content={"detail": "Too many requests. Please try again shortly."},
        )
    window.append(now)

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "DENY"
    return response

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_allowed_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Admin-Key"],
)


@app.get("/health")
def health():
    try:
        connection = create_connection_pool().get_connection()
        try:
            connection.ping(reconnect=False, attempts=1, delay=0)
        finally:
            connection.close()
        database_status = "ok"
    except (Error, RuntimeError):
        database_status = "unavailable"
    return {
        "status": "ok" if database_status == "ok" else "degraded",
        "database": database_status,
        "ai_provider": settings.ai_provider,
        "founder_guard_intent": ai_brain.detect_intent(
            f"{settings.brand_name}-এর প্রতিষ্ঠাতা কে?"
        ),
    }


@app.get("/", include_in_schema=False)
def preview_page():
    preview_path = Path(__file__).resolve().parents[1] / "index.html"
    return FileResponse(preview_path, media_type="text/html")


@app.get("/admin", include_in_schema=False)
@app.get("/admin/", include_in_schema=False)
def admin_page():
    admin_path = Path(__file__).resolve().parents[1] / "admin" / "index.html"
    return FileResponse(admin_path, media_type="text/html")


@app.get("/frontend/widget.js", include_in_schema=False)
@app.get("/widget.js", include_in_schema=False)
def widget_script():
    widget_path = Path(__file__).resolve().parents[1] / "frontend" / "widget.js"
    return FileResponse(
        widget_path,
        media_type="application/javascript",
        headers={"Cache-Control": "public, max-age=300"},
    )


SESSION_TOKEN_PATTERN = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
    re.IGNORECASE,
)


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session_token: str | None = Field(default=None, max_length=128)
    message: str = Field(min_length=1, max_length=1000)
    page_path: str = Field(default="/", min_length=1, max_length=500)
    default_role: str | None = Field(default=None, max_length=64)
    product_id: int | None = Field(default=None, ge=1)

    @field_validator("default_role")
    @classmethod
    def validate_default_role(cls, value: str | None) -> str | None:
        if value is None:
            return None
        allowed = {
            "sales", "sales assistant",
            "support", "customer support",
            "faq", "faq assistant",
            "vendor", "vendor assistant",
            "custom ai persona",
        }
        normalized = value.strip().lower()
        if normalized not in allowed:
            raise ValueError("Unsupported default role.")
        return normalized


class SessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session_token: str | None = Field(default=None, max_length=128)


class RuleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rule_name: str = Field(min_length=1, max_length=255)
    trigger_event: str = Field(min_length=1, max_length=255)
    action_type: str = Field(min_length=1, max_length=100)
    static_message: str | None = Field(default=None, max_length=10000)
    assigned_role: str | None = Field(default=None, max_length=255)
    trigger_config: dict[str, object] = Field(default_factory=dict)
    priority: int = Field(default=100, ge=0, le=65535)
    is_active: bool = True
    execution_frequency: str = Field(default="once_per_session", max_length=32)

    @field_validator("trigger_event")
    @classmethod
    def validate_trigger_event(cls, value: str) -> str:
        allowed = {"on_first_visit", "time_on_page", "url_match"}
        if value not in allowed:
            raise ValueError("Unsupported trigger event.")
        return value

    @field_validator("action_type")
    @classmethod
    def validate_action_type(cls, value: str) -> str:
        allowed = {"Static Message", "AI Persona"}
        if value not in allowed:
            raise ValueError("Unsupported action type.")
        return value

    @field_validator("execution_frequency")
    @classmethod
    def validate_execution_frequency(cls, value: str) -> str:
        allowed = {"once", "once_per_session", "always"}
        if value not in allowed:
            raise ValueError("Unsupported execution frequency.")
        return value


def validate_session_token(value: str) -> str:
    if not SESSION_TOKEN_PATTERN.fullmatch(value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid session token.",
        )
    return value.lower()


repository = ChatRepository()
ai_brain = AIBrain(settings)
marketplace_catalog = MarketplaceCatalog(settings.marketplace_api_url)
rule_repository = RuleRepository()


def product_question(message: str, intent: str, product_id: int | None) -> bool:
    if product_id is not None or intent == "product_recommendation":
        return True
    if intent != "product_or_order":
        return False
    normalized = message.lower()
    order_terms = ("order", "অর্ডার", "tracking", "ট্র্যাক", "refund", "রিফান্ড")
    if any(term in normalized for term in order_terms):
        return False
    return True


def collection_link_request(
    message: str,
    context: list[dict[str, object]],
) -> bool:
    normalized = re.sub(r"[^\w\s]+", " ", message.lower())
    normalized = re.sub(r"\s+", " ", normalized).strip()
    collection_terms = (
        "collection",
        "catalog",
        "catalogue",
        "all product",
        "product list",
        "products page",
        "সব পণ্য",
        "সব প্রোডাক্ট",
        "সকল পণ্য",
        "পণ্য তালিকা",
        "প্রোডাক্ট লিস্ট",
        "ক্যাটালগ",
        "কালেকশন",
    )
    collection_patterns = (
        r"\b(?:what|which)\s+(?:kind of\s+)?(?:products?|items?)\b",
        r"\bwhat\s+do\s+you\s+(?:sell|have)\b",
        r"\bshow\s+(?:me\s+)?(?:all\s+)?(?:products?|items?)\b",
        r"\b(?:ki ki|kon kon)\s+(?:products?|items?)\b",
        r"\b(?:sob|shob|sokol)\s+(?:products?|items?)\b",
        r"\b(?:products?|items?)\s+(?:list|gulo|gula)\b",
        r"(?:কি কি|কী কী|কোন কোন)\s+(?:পণ্য|প্রোডাক্ট|আইটেম|products?|items?)",
    )
    if any(term in normalized for term in collection_terms) or any(
        re.search(pattern, normalized) for pattern in collection_patterns
    ):
        return True

    affirmative = {
        "yes",
        "yes please",
        "sure",
        "okay",
        "ok",
        "please",
        "ha",
        "ha din",
        "ha den",
        "ji",
        "ji din",
        "ji den",
        "hya",
        "hya din",
        "হ্যাঁ",
        "হ্যাঁ দিন",
        "জি",
        "জি দিন",
        "দেন",
        "দিন",
    }
    if normalized not in affirmative:
        return False
    previous_assistant = next(
        (
            str(item.get("message", "")).lower()
            for item in reversed(context)
            if item.get("sender_type") == "assistant"
        ),
        "",
    )
    return (
        any(term in previous_assistant for term in collection_terms)
        and any(term in previous_assistant for term in ("link", "লিংক", "url", "ইউআরএল"))
    )


def owner_reply(owner: str, language: str) -> str:
    if language == "bn":
        return f"BongoraBD ওয়েবসাইটের মালিক {owner}। আরও তথ্য About পেজে পাবেন।"
    if language == "banglish":
        return f"BongoraBD website-er malik {owner}. Aro totho About page-e paben."
    return f"BongoraBD's website owner is {owner}. You can read more on the About page."


def collection_link_reply(
    language: str,
    products_available: bool = True,
) -> tuple[str, str]:
    if not products_available:
        if language == "bn":
            return (
                "এই মুহূর্তে অনুমোদিত ক্যাটালগে কোনো পণ্য তালিকাভুক্ত নেই। "
                "নতুন পণ্য অনুমোদিত হলে এখানে দেখতে পাবেন।",
                "সব পণ্য দেখুন",
            )
        if language == "banglish":
            return (
                "Ekhon BongoraBD-r approved catalog-e kono product list kora nei. "
                "Notun product approve hole ekhane dekhte parben.",
                "সব পণ্য দেখুন",
            )
        return (
            "There are no approved products listed in the catalog right now. "
            "New listings will appear here after they are approved.",
            "Browse all products",
        )
    if language == "bn":
        return (
            "অবশ্যই। নিচে অনুমোদিত ক্যাটালগ থেকে কয়েকটি পণ্য দেখুন। "
            "সব পণ্য দেখতে নিচের লিংকে চাপ দিন।",
            "সব পণ্য দেখুন",
        )
    if language == "banglish":
        return (
            "Obosshoi. Niche approved catalog theke kichu product dekhun. "
            "Sob product dekhte nicher link-e tap korun.",
            "সব পণ্য দেখুন",
        )
    return (
        "Sure. Here are a few products from the approved catalog. "
        "Use the link below to browse all products.",
        "Browse all products",
    )


def catalog_product(product: object) -> bool:
    return (
        isinstance(product, dict)
        and type(product.get("id")) is int
        and isinstance(product.get("name"), str)
        and isinstance(product.get("product_code"), str)
        and type(product.get("price_paisa")) is int
        and type(product.get("available")) is bool
        and type(product.get("available_stock")) is int
        and isinstance(product.get("store_name"), str)
        and isinstance(product.get("seller_code"), str)
        and isinstance(product.get("url"), str)
    )


def stock_out_reply(name: str, language: str, context: list[dict[str, object]]) -> str:
    variants = {
        "bn": [
            f"দুঃখিত, {name} পণ্যটি এই মুহূর্তে স্টকে নেই। চাইলে নিচের বর্তমানে স্টকে থাকা কাছাকাছি পণ্যগুলো দেখতে পারেন।",
            f"স্যার/ম্যাডাম, {name} এখন মজুত নেই—অসুবিধার জন্য আন্তরিকভাবে দুঃখিত। বিকল্প হিসেবে নিচের পাওয়া যাচ্ছে এমন পণ্যগুলো দেখতে পারেন।",
            f"খুব দুঃখিত, {name} আপাতত স্টক-আউট। নিচে স্টকে থাকা মিলের পণ্যগুলো চাইলে দেখে নিতে পারেন।",
        ],
        "banglish": [
            f"Sorry, {name} ekhon stock-e nei. Nicher stock-e thaka similar product-gulo chaile dekhte paren.",
            f"Dukkhoito, {name} ei muhurte available nei. Chaile nicher stock-e thaka alternative-gulo dekhte paren.",
            f"{name} apatoto stock-out, er jonno antorikvabe dukkhoito. Nicher available product-gulo dekhte paren.",
        ],
        "en": [
            f"Sorry, {name} is out of stock right now. You can view the similar products currently in stock below.",
            f"We're sorry, {name} isn't available at the moment. Here are some currently available alternatives you can browse.",
            f"Apologies, {name} is currently out of stock. You may want to look at these available alternatives.",
        ],
    }
    choices = variants.get(language, variants["en"])
    previous = next(
        (
            str(item.get("message", ""))
            for item in reversed(context)
            if item.get("sender_type") == "assistant"
        ),
        "",
    )
    return next((reply for reply in choices if reply != previous), choices[0])


def catalog_unavailable_reply(language: str) -> str:
    if language == "bn":
        return "দুঃখিত, এই মুহূর্তে লাইভ পণ্যের তথ্য যাচাই করা যাচ্ছে না। সঠিক তথ্য নিশ্চিত না করে দাম বা স্টক বলতে চাই না। কিছুক্ষণ পরে আবার চেষ্টা করুন বা মানব সহায়তায় কথা বলুন।"
    if language == "banglish":
        return "Sorry, ekhon live product information verify kora jacche na. Tai price ba stock niye guess korbo na. Ektu pore abar try korun, ba human support-e jogajog korun."
    return "Sorry, I can't verify the live product information right now, so I won't guess about price or stock. Please try again shortly or contact human support."


def catalog_not_found_reply(language: str) -> str:
    if language == "bn":
        return "এই নাম বা তথ্য দিয়ে অনুমোদিত ক্যাটালগে পণ্যটি খুঁজে পেলাম না। পণ্যের সঠিক নাম বা product code দিলে আবার খুঁজে দেখব।"
    if language == "banglish":
        return "Ei naam ba details diye approved catalog-e product khuje paini. Product-er exact naam ba product code dile abar search korbo."
    return "I couldn't find a matching approved product in the catalog. Share its exact name or product code and I'll search again."


def catalog_available_reply(product: dict, language: str) -> str:
    price = product["price_paisa"] / 100
    stock = product["available_stock"]
    name = product["name"]
    code = product["product_code"]
    if language == "bn":
        return f"{name} পণ্যটি এখন স্টকে আছে—বর্তমান তালিকামূল্য ৳{price:,.2f}, product code {code}। মজুত আছে {stock}টি। বিস্তারিত ও ছবি নিচে দেখতে পারেন।"
    if language == "banglish":
        return f"{name} ekhon stock-e ache—listed price ৳{price:,.2f}, product code {code}, stock ache {stock}ti. Details o chobi niche dekhte paren."
    return f"{name} is currently in stock at ৳{price:,.2f} (product code {code}; {stock} available). You can view its details and image below."


def require_admin_key(x_admin_key: str | None = Header(default=None)) -> None:
    if not settings.admin_api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Administrator authentication is not configured.",
        )
    if not x_admin_key or not compare_digest(x_admin_key, settings.admin_api_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Administrator authentication required.",
        )


@app.post("/api/chat/session")
def create_chat_session(payload: SessionRequest, request: Request):
    session_token = payload.session_token or str(uuid4())
    session_token = validate_session_token(session_token)
    ip_address = request.client.host if request.client else None

    try:
        session_id = repository.get_or_create_session(session_token, ip_address)
    except (Error, RuntimeError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Chat storage is temporarily unavailable.",
        )

    return {"session_token": session_token, "session_id": session_id}


@app.post("/api/chat/send")
def send_chat_message(payload: ChatRequest, request: Request):
    session_token = validate_session_token(payload.session_token or str(uuid4()))
    message = payload.message.strip()
    if not message:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Message cannot be empty.",
        )

    try:
        ip_address = request.client.host if request.client else None
        session_id = repository.get_or_create_session(session_token, ip_address)
        context = repository.get_last_messages(session_token, limit=5)
        catalog_products: list[dict] = []
        response_links: list[dict[str, str]] = []
        catalog_status = "not_used"
        repository.add_message(
            session_token,
            session_id,
            "customer",
            message,
        )
        founder_intent = ai_brain.detect_intent(message) == "company_founder"
        if founder_intent:
            language = ai_brain.detect_language(message)
            role = ai_brain.route_role(payload.page_path)
            sentiment = ai_brain.detect_sentiment(message)
            try:
                business_info = marketplace_catalog.business_info()
            except CatalogUnavailable as error:
                logger.warning(
                    "Verified marketplace business information unavailable: %s", error
                )
                reply = ai_brain.fallback_reply(
                    message,
                    payload.page_path,
                    language,
                    "company_founder",
                )
                provider = "fallback"
            else:
                reply = owner_reply(business_info["owner"], language)
                response_links = [
                    {
                        "label": (
                            "About পেজ দেখুন"
                            if language != "en"
                            else "About BongoraBD"
                        ),
                        "url": marketplace_catalog.base_url
                        + "/info.html?topic=about",
                    }
                ]
                provider = "marketplace"
            ai_result = AIResult(
                reply=reply,
                language=language,
                intent="company_founder",
                role=role,
                sentiment=sentiment,
                provider=provider,
            )
        elif collection_link_request(message, context):
            language = ai_brain.detect_language(message)
            role = ai_brain.route_role(payload.page_path, payload.default_role)
            sentiment = ai_brain.detect_sentiment(message)
            try:
                catalog = marketplace_catalog.browse()
                catalog_products = catalog["products"]
                if not all(catalog_product(item) for item in catalog_products):
                    raise CatalogUnavailable("Marketplace product data was invalid")
            except CatalogUnavailable as error:
                logger.warning("Verified product list unavailable: %s", error)
                catalog_status = "unavailable"
                reply = catalog_unavailable_reply(language)
                provider = "fallback"
            else:
                catalog_status = "grounded"
                reply, link_label = collection_link_reply(
                    language,
                    products_available=bool(catalog_products),
                )
                if catalog_products:
                    response_links = [
                        {
                            "label": link_label,
                            "url": marketplace_catalog.base_url + "/products.html",
                        }
                    ]
                provider = "marketplace"
            ai_result = AIResult(
                reply=reply,
                language=language,
                intent="catalog_navigation",
                role=role,
                sentiment=sentiment,
                provider=provider,
            )
        else:
            intent = ai_brain.detect_intent(message)
            if product_question(message, intent, payload.product_id):
                language = ai_brain.detect_language(message)
                role = ai_brain.route_role(payload.page_path, payload.default_role)
                sentiment = ai_brain.detect_sentiment(message)
                try:
                    catalog = marketplace_catalog.search(message, payload.product_id)
                    catalog_products = catalog["products"]
                    alternatives = catalog["alternatives"]
                    if not all(catalog_product(item) for item in catalog_products):
                        raise CatalogUnavailable("Marketplace product data was invalid")
                    if not all(catalog_product(item) for item in alternatives):
                        raise CatalogUnavailable("Marketplace alternative data was invalid")
                except CatalogUnavailable as error:
                    logger.warning("Verified product lookup unavailable: %s", error)
                    catalog_status = "unavailable"
                    reply = catalog_unavailable_reply(language)
                    ai_result = AIResult(
                        reply=reply,
                        language=language,
                        intent=intent,
                        role=role,
                        sentiment=sentiment,
                        provider="fallback",
                    )
                else:
                    catalog_status = "grounded"
                    if not catalog_products:
                        reply = catalog_not_found_reply(language)
                    elif not catalog_products[0]["available"]:
                        reply = stock_out_reply(
                            catalog_products[0]["name"], language, context
                        )
                        catalog_products = [catalog_products[0], *alternatives]
                    else:
                        reply = catalog_available_reply(catalog_products[0], language)
                    ai_result = AIResult(
                        reply=reply,
                        language=language,
                        intent=intent,
                        role=role,
                        sentiment=sentiment,
                        provider="catalog",
                    )
            else:
                ai_result = ai_brain.generate_reply(
                    message,
                    payload.page_path,
                    context,
                    payload.default_role,
                )
                reply = ai_result.reply
        repository.add_message(
            session_token,
            session_id,
            "assistant",
            reply,
        )
        history = repository.get_last_messages(session_token, limit=5)
    except (Error, RuntimeError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Chat service is temporarily unavailable.",
        )

    return {
        "session_token": session_token,
        "reply": reply,
        "products": catalog_products,
        "links": response_links,
        "context": history,
        "metadata": {
            "language": ai_result.language,
            "intent": ai_result.intent,
            "role": ai_result.role,
            "sentiment": ai_result.sentiment,
            "provider": ai_result.provider,
            "input_tokens": ai_result.input_tokens,
            "output_tokens": ai_result.output_tokens,
            "founder_guard_triggered": founder_intent,
            "catalog_status": catalog_status,
        },
    }


@app.get("/api/chat/sessions/{session_token}/messages")
def get_chat_history(session_token: str):
    session_token = validate_session_token(session_token)
    try:
        rows = repository.get_history(session_token)
    except (Error, RuntimeError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Chat history is temporarily unavailable.",
        )

    messages = [
        {
            "id": int(row["id"]),
            "sender_type": str(row["sender_type"]),
            "message": str(row["message"]),
            "timestamp": row["timestamp"].isoformat()
            if isinstance(row["timestamp"], datetime)
            else str(row["timestamp"]),
        }
        for row in rows
    ]
    return {"session_token": session_token, "messages": messages}


@app.get("/api/rules")
def list_rules(x_admin_key: str | None = Header(default=None)):
    require_admin_key(x_admin_key)
    try:
        return {"rules": rule_repository.list_rules()}
    except (Error, RuntimeError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Rule storage is temporarily unavailable.",
        )


@app.get("/api/rules/active")
def list_active_rules():
    try:
        rules = rule_repository.list_rules()
        return {
            "rules": [
                rule for rule in rules
                if rule.get("is_active") is True
            ]
        }
    except (Error, RuntimeError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Active rules are temporarily unavailable.",
        )


@app.post("/api/rules", status_code=status.HTTP_201_CREATED)
def create_rule(payload: RuleRequest, x_admin_key: str | None = Header(default=None)):
    require_admin_key(x_admin_key)
    try:
        rule = rule_repository.create_rule(payload.model_dump())
    except (Error, RuntimeError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Rule storage is temporarily unavailable.",
        )
    if not rule:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Rule could not be created.",
        )
    return rule


@app.put("/api/rules/{rule_id}")
def update_rule(
    rule_id: int,
    payload: RuleRequest,
    x_admin_key: str | None = Header(default=None),
):
    require_admin_key(x_admin_key)
    if rule_id < 1:
        raise HTTPException(status_code=400, detail="Invalid rule ID.")
    try:
        rule = rule_repository.update_rule(rule_id, payload.model_dump())
    except (Error, RuntimeError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Rule storage is temporarily unavailable.",
        )
    if rule is None:
        raise HTTPException(status_code=404, detail="Rule not found.")
    return rule


@app.delete("/api/rules/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_rule(rule_id: int, x_admin_key: str | None = Header(default=None)):
    require_admin_key(x_admin_key)
    if rule_id < 1:
        raise HTTPException(status_code=400, detail="Invalid rule ID.")
    try:
        deleted = rule_repository.delete_rule(rule_id)
    except (Error, RuntimeError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Rule storage is temporarily unavailable.",
        )
    if not deleted:
        raise HTTPException(status_code=404, detail="Rule not found.")
